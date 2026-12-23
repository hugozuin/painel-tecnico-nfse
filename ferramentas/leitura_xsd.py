"""Lê os esquemas XSD da NFS-e Nacional direto do zip publicado no Portal.

Devolve a versão do leiaute e as tags do XML na ordem do esquema, com os
atributos logo depois do grupo, como no XML. Cada tag traz o caminho, a
ocorrência, a documentação e, quando não é grupo, o tipo com os valores
aceitos, os formatos e os limites de tamanho. Quando o zip tem mais de uma
versão, vale a mais nova."""

import re
import xml.etree.ElementTree as ET
import zipfile

XS = "{http://www.w3.org/2001/XMLSchema}"
ARQUIVOS_DA_NFSE = ("NFSe_v", "DPS_v", "tiposComplexos_v", "tiposSimples_v")
LIMITES = {
    "length": "tamanho", "minLength": "tamanhoMinimo", "maxLength": "tamanhoMaximo",
    "totalDigits": "digitos", "fractionDigits": "decimais", "minInclusive": "minimo", "maxInclusive": "maximo",
}


def ler_xsd(arquivo, raiz="NFSe"):
    with zipfile.ZipFile(arquivo) as pacote:
        versao, nomes = esquemas_da_versao_mais_nova(pacote.namelist())
        documentos = [ET.fromstring(pacote.read(nome)) for nome in nomes]
    declaracoes = declaracoes_globais(documentos)
    tags = []
    achatar(declaracoes["element"][raiz], "", False, declaracoes, (), tags)
    return {"versao": versao, "tags": tags}


def esquemas_da_versao_mais_nova(nomes):
    versoes = {}
    for nome in nomes:
        achado = re.fullmatch(r"(.*/)?NFSe_v(\d+(?:\.\d+)+)\.xsd", nome)
        if achado:
            versoes[tuple(int(parte) for parte in achado.group(2).split("."))] = (achado.group(2), achado.group(1) or "")
    if not versoes:
        raise ValueError("O zip não traz o esquema NFSe_v*.xsd.")
    versao, pasta = versoes[max(versoes)]
    return versao, [nome for nome in nomes
                    if nome.startswith(pasta) and nome[len(pasta):].startswith(ARQUIVOS_DA_NFSE) and nome.endswith(".xsd")]


def declaracoes_globais(documentos):
    declaracoes = {"element": {}, "complexType": {}, "simpleType": {}}
    for documento in documentos:
        for no in documento:
            especie = no.tag.removeprefix(XS)
            if especie in declaracoes:
                declaracoes[especie][no.get("name")] = no
    return declaracoes


def sem_prefixo(nome):
    return (nome or "").split(":")[-1]


def documentacao(no):
    texto = no.find(f"{XS}annotation/{XS}documentation")
    return re.sub(r"\s+", " ", "".join(texto.itertext())).strip() if texto is not None else ""


def ocorrencia(no):
    maximo = no.get("maxOccurs", "1")
    return f"{no.get('minOccurs', '1')}-{'N' if maximo == 'unbounded' else maximo}"


def achatar(no, pai, em_escolha, declaracoes, abertos, tags):
    nome = no.get("name") or sem_prefixo(no.get("ref"))
    tipo = sem_prefixo(no.get("type"))
    complexo = no.find(f"{XS}complexType")
    if complexo is None:
        complexo = declaracoes["complexType"].get(tipo)
    registro = {"caminho": pai, "tag": nome, "ocorrencia": ocorrencia(no), "documentacao": documentacao(no),
                "grupo": complexo is not None or bool(no.get("ref"))}
    if em_escolha:
        registro["escolha"] = True
    tags.append(registro)
    if complexo is None:
        if not registro["grupo"]:
            registro.update(restricoes(tipo, no.find(f"{XS}simpleType"), declaracoes["simpleType"]))
        return
    if tipo and tipo in abertos:
        return
    percorrer(complexo, f"{pai}{nome}/", False, declaracoes, abertos + (tipo,), tags)


def percorrer(no, pai, em_escolha, declaracoes, abertos, tags):
    for filho in sorted(no, key=lambda item: item.tag != f"{XS}attribute"):
        especie = filho.tag.removeprefix(XS)
        if especie == "element":
            achatar(filho, pai, em_escolha, declaracoes, abertos, tags)
        elif especie == "attribute":
            tags.append({
                "caminho": pai, "tag": filho.get("name"), "ocorrencia": "1-1" if filho.get("use") == "required" else "0-1",
                "documentacao": documentacao(filho), "grupo": False, "atributo": True,
                **restricoes(sem_prefixo(filho.get("type")), filho.find(f"{XS}simpleType"), declaracoes["simpleType"]),
            })
        elif especie in ("sequence", "all", "choice", "complexContent", "extension"):
            percorrer(filho, pai, em_escolha or especie == "choice", declaracoes, abertos, tags)


def restricoes(tipo, declaracao, simples, vistos=()):
    if declaracao is None:
        declaracao = simples.get(tipo)
    if declaracao is None or tipo in vistos:
        return {"base": tipo}
    restricao = declaracao.find(f"{XS}restriction")
    if restricao is None:
        return {"base": tipo}
    resultado = restricoes(sem_prefixo(restricao.get("base")), None, simples, vistos + ((tipo,) if tipo else ()))
    valores = [no.get("value") for no in restricao.findall(f"{XS}enumeration")]
    formatos = [no.get("value") for no in restricao.findall(f"{XS}pattern")]
    if valores:
        resultado["valores"] = valores
    if formatos:
        resultado["formatos"] = formatos
    for faceta, campo in LIMITES.items():
        limite = restricao.find(f"{XS}{faceta}")
        if limite is not None:
            resultado[campo] = limite.get("value")
    return resultado
