"""Lê as notas da conferência: o JSON de emissão e o XML da DPS, numa pasta ou
num zip lido na memória, sem extrair nem gravar nada.

O JSON pode vir da API ou copiado do Mongo (ObjectId, ISODate, nome de campo
sem aspas), e o XML pode ser o da DPS ou o da NFS-e, que traz a DPS dentro. O
par é o de mesmo nome ou, na falta dele, o JSON que tem mais valores do XML."""

import json
import re
import unicodedata
import xml.etree.ElementTree as ET
import zipfile
from decimal import Decimal, InvalidOperation
from pathlib import Path, PurePosixPath

PREFIXO_DO_ANEXO = "NFSe/infNFSe/"
EXTENSOES = (".json", ".xml", ".txt", ".js")
MINIMO_EM_COMUM = 0.4
TAMANHO_PARA_COMPARAR_SEM_SINAIS = 5
NUMEROS_DO_MONGO = ("number", "decimal", "double", "int32", "long", "$number")
PALAVRAS_DO_SHELL = {"true": True, "false": False}
FICHA_DO_SHELL = re.compile(
    r"/\*.*?\*/|(?P<texto>\"(?:\\.|[^\"\\])*\"|'(?:\\.|[^'\\])*')|(?P<numero>-?\d+(?:\.\d+)?)"
    r"|(?P<nome>[A-Za-z_$][\w$]*)|(?P<sinal>[{}\[\]():,+])", re.S)


def nome_local(etiqueta):
    return etiqueta.rsplit("}", 1)[-1]


def folhas_do_xml(raiz):
    folhas = {}

    def visitar(elemento, caminho):
        atual = f"{caminho}/{nome_local(elemento.tag)}" if caminho else nome_local(elemento.tag)
        for atributo, valor in elemento.attrib.items():
            folhas.setdefault(f"{PREFIXO_DO_ANEXO}{atual}/{nome_local(atributo)}", []).append(valor)
        filhos = [filho for filho in elemento if nome_local(filho.tag) != "Signature"]
        if not filhos and (elemento.text or "").strip():
            folhas.setdefault(PREFIXO_DO_ANEXO + atual, []).append(elemento.text.strip())
        for filho in filhos:
            visitar(filho, atual)

    visitar(raiz, "")
    return folhas


def folhas_do_json(valor, caminho="", folhas=None):
    folhas = {} if folhas is None else folhas
    if isinstance(valor, dict):
        for chave, filho in valor.items():
            folhas_do_json(filho, f"{caminho}.{chave}" if caminho else chave, folhas)
    elif isinstance(valor, list):
        for filho in valor:
            folhas_do_json(filho, caminho + "[]", folhas)
    elif valor is not None and valor != "":
        folhas.setdefault(caminho, []).append(valor)
    return folhas


def formas(valor):
    if isinstance(valor, bool):
        return {str(valor).lower()}
    conteudo = re.sub(r"\s+", " ", str(valor)).strip()
    resultado = {"t:" + conteudo.casefold()}
    digitos = re.sub(r"\D", "", conteudo)
    if len(digitos) >= 5 and len(conteudo) - len(digitos) <= 4:
        resultado.add("d:" + digitos)
    try:
        resultado.add("n:" + str(Decimal(conteudo.replace(",", ".")).quantize(Decimal("0.01"))))
    except InvalidOperation:
        pass
    data = re.match(r"(\d{4}-\d{2}-\d{2})", conteudo)
    if data:
        resultado.add("a:" + data.group(1))
    return resultado


def sem_sinais(valor):
    conteudo = unicodedata.normalize("NFD", str(valor))
    return re.sub(r"[\W_]", "", "".join(c for c in conteudo if unicodedata.category(c) != "Mn")).casefold()


def trivial(valor):
    conteudo = str(valor).strip()
    return isinstance(valor, bool) or len(conteudo) <= 2 or re.fullmatch(r"0+([.,]0+)?", conteudo) is not None


def numero(conteudo):
    try:
        lido = float(conteudo)
    except (TypeError, ValueError):
        return conteudo
    return int(lido) if lido.is_integer() else lido


def texto_do_shell(ficha):
    miolo = ficha[1:-1] if ficha[0] == '"' else ficha[1:-1].replace("\\'", "'").replace('"', '\\"')
    try:
        return json.loads(f'"{miolo}"', strict=False)
    except ValueError:
        return miolo


def documentos_do_shell(conteudo):
    fichas = [(achado.lastgroup, achado.group()) for achado in FICHA_DO_SHELL.finditer(conteudo) if achado.lastgroup]
    documentos, posicao = [], 0

    def proxima():
        nonlocal posicao
        posicao += 1
        return fichas[posicao - 1]

    def a_seguir():
        return fichas[posicao][1] if posicao < len(fichas) else ""

    def ler_lista(fim):
        itens = []
        while a_seguir() != fim:
            if a_seguir() == ",":
                proxima()
            else:
                itens.append(ler_valor())
        proxima()
        return itens

    def ler_objeto():
        objeto = {}
        while a_seguir() != "}":
            tipo, nome = proxima()
            if nome != ",":
                proxima()
                objeto[texto_do_shell(nome) if tipo == "texto" else nome] = ler_valor()
        proxima()
        return objeto

    def ler_valor():
        tipo, ficha = proxima()
        if ficha == "{":
            return ler_objeto()
        if ficha == "[":
            return ler_lista("]")
        if tipo == "numero":
            return numero(ficha)
        if tipo == "texto":
            partes = [texto_do_shell(ficha)]
            while a_seguir() == "+":
                proxima()
                partes.append(texto_do_shell(proxima()[1]))
            return "".join(partes)
        if ficha == "new":
            return ler_valor()
        if a_seguir() == "(":
            proxima()
            argumentos = ler_lista(")")
            valor = argumentos[0] if argumentos else None
            return numero(valor) if ficha.lower().startswith(NUMEROS_DO_MONGO) else valor
        return PALAVRAS_DO_SHELL.get(ficha)

    while posicao < len(fichas):
        documentos.append(ler_valor())
    return documentos


def sem_embrulho_do_mongo(valor):
    if isinstance(valor, list):
        return [sem_embrulho_do_mongo(item) for item in valor]
    if not isinstance(valor, dict):
        return valor
    if len(valor) == 1:
        (nome, conteudo), = valor.items()
        if nome.startswith("$"):
            interno = sem_embrulho_do_mongo(conteudo)
            return numero(interno) if nome.lower().startswith(NUMEROS_DO_MONGO) else interno
    return {nome: sem_embrulho_do_mongo(conteudo) for nome, conteudo in valor.items()}


def notas_em(valor):
    if isinstance(valor, list):
        return [nota for item in valor for nota in notas_em(item)]
    if not isinstance(valor, dict):
        return []
    if "servico" in valor:
        return [{**valor, "servico": [valor["servico"]]} if isinstance(valor["servico"], dict) else valor]
    return [nota for item in valor.values() for nota in notas_em(item)]


def notas_do_texto(conteudo):
    try:
        documentos = json.loads(conteudo)
    except ValueError:
        documentos = documentos_do_shell(conteudo)
    return notas_em(sem_embrulho_do_mongo(documentos))


def dps_do_texto(conteudo):
    raiz = ET.fromstring(conteudo)
    dps = next((elemento for elemento in raiz.iter() if nome_local(elemento.tag) == "DPS"), None)
    return None if dps is None else folhas_do_xml(dps)


def arquivos_da(origem):
    origem = Path(origem)
    if origem.is_dir():
        for arquivo in sorted(origem.rglob("*")):
            if arquivo.is_file():
                yield arquivo.relative_to(origem).as_posix(), arquivo.read_bytes()
        return
    with zipfile.ZipFile(origem) as pacote:
        for item in pacote.infolist():
            if not item.is_dir():
                yield item.filename, pacote.read(item)


def decodificar(conteudo):
    if conteudo[:2] in (b"\xff\xfe", b"\xfe\xff"):
        return conteudo.decode("utf-16")
    try:
        return conteudo.decode("utf-8-sig")
    except UnicodeDecodeError:
        return conteudo.decode("cp1252", errors="replace")


def formas_e_sem_sinais(valor):
    simples = sem_sinais(valor)
    return formas(valor) | ({"s:" + simples} if len(simples) >= TAMANHO_PARA_COMPARAR_SEM_SINAIS else set())


def parte_em_comum(formas_da_nota, xml):
    valores = [valor for do_caminho in xml.values() for valor in do_caminho if not trivial(valor)]
    return sum(1 for valor in valores if formas_e_sem_sinais(valor) & formas_da_nota) / len(valores) if valores else 0


def formar_pares(notas, xmls):
    formas_das_notas = [{forma for valores in folhas_do_json(nota).values() for valor in valores for forma in formas_e_sem_sinais(valor)} for _, nota in notas]
    combinacoes = []
    for i, (nome_do_xml, xml) in enumerate(xmls):
        for j, (nome_da_nota, _) in enumerate(notas):
            mesmo_nome, em_comum = nome_da_nota == nome_do_xml, parte_em_comum(formas_das_notas[j], xml)
            if mesmo_nome or em_comum >= MINIMO_EM_COMUM:
                combinacoes.append((mesmo_nome, em_comum, i, j))
    pares, usados = {}, set()
    for _, _, i, j in sorted(combinacoes, key=lambda c: (not c[0], -c[1], c[2], c[3])):
        if i not in pares and j not in usados:
            pares[i] = (notas[j][1], xmls[i][1])
            usados.add(j)
    return [pares[i] for i in sorted(pares)]


def ler_pares(origem):
    notas, xmls = [], []
    resumo = {"arquivos": 0, "ignorados": 0, "ilegiveis": 0, "xmlSemDps": 0}
    for nome, conteudo in arquivos_da(origem):
        caminho = PurePosixPath(nome)
        resumo["arquivos"] += 1
        if caminho.suffix.lower() not in EXTENSOES:
            resumo["ignorados"] += 1
            continue
        chave, conteudo = str(caminho.with_suffix("")).lower(), decodificar(conteudo).strip()
        try:
            if conteudo.startswith("<"):
                xml = dps_do_texto(conteudo)
                resumo["xmlSemDps"] += int(xml is None)
                xmls += [(chave, xml)] if xml else []
            else:
                notas += [(chave, nota) for nota in notas_do_texto(conteudo)]
        except (ET.ParseError, IndexError, ValueError, RecursionError):
            resumo["ilegiveis"] += 1
    pares = formar_pares(notas, xmls)
    return pares, {**resumo, "notasEmJson": len(notas), "xmlComDps": len(xmls), "pares": len(pares)}
