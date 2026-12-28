"""Lê a especificação pública da API do PlugNotas (o api.json que o
docs.plugnotas.com.br carrega) e achata o esquema de emissão do Nacional em
caminhos do JSON, com tipo, tamanho, valores aceitos e padrão. Lê também, na
própria descrição, o nome do campo no XML e o que ela diz da NT 009: campo ou
valor ainda não aceito pelo Nacional, já liberado (com as datas), que só vale
com versaoEsquema RTC009 ou que a API recusa com RTC009, com o substituto; e o
atributo do XML que a API define, com o campo que decide. De cada grupo, traz
também os campos que o esquema exige. A data prevista de um release não vem
daqui, e sim do cronograma do Portal, em situacao-nt009.json.

A marca de um grupo vale para tudo o que está dentro dele."""

import json
import re

ESQUEMA_NACIONAL = "dadosNfseNacional"
PROFUNDIDADE_MAXIMA = 14
SEM_RTC009 = r"[Ss]em `(?:versaoEsquema=)?RTC009`"
MARCAS_DO_GRUPO = ("naoAceito", "liberado", "soComRtc009", "recusadoComRtc009")
MARCAS_DA_NT009 = (*MARCAS_DO_GRUPO, "valoresSoComRtc009")

NAO_ACEITO = re.compile(r"Ainda não aceito pelo ambiente nacional \(NT009 item ([\d.]+)(?:,\s*([^)]+))?\)")
TRECHO_COM_DATA = re.compile(r",?\s*[^,]*\d{2}/\d{2}/\d{4}.*")
EXCECAO_DO_NAO_ACEITO = re.compile(r"Hoje só `(\w+)`[^.\n]*é aceito")
LIBERADO = re.compile(r"✅[^\n]*?\bitem ([\d.]+)[^\n]*?aceito na homologação[^\n]*?desde (\d{2}/\d{2}/\d{4})(?: e na produção desde (\d{2}/\d{2}/\d{4}))?")
SO_COM_RTC009 = re.compile(SEM_RTC009 + r",? o (?:campo|grupo)(?: inteiro)? é ignorado")
VALOR_SO_COM_RTC009 = re.compile(r"O valor `(\w+)`[^\n]*só é aceito com `RTC009`")
RECUSADO_COM_RTC009 = re.compile(
    r"(?:Não é aceito com `RTC009`|o campo é \*\*rejeitado\*\*|a API rejeita o campo|O campo \*\*não é aceito\*\*)(.*?)(?=" + SEM_RTC009 + r"|\Z)", re.S)
DEFINIDO_PELA_API = re.compile(r"o atributo `(\w+)` do XML[^\n:]*? é definido pela API conforme [^\n:]*?`(\w+)`")
CONDICOES_DA_RECUSA = (("valor maior que zero", "maiorQueZero"), ("valor diferente de zero", "diferenteDeZero"))
NOME_NO_XML = re.compile(
    r"[Ee]nviad[oa]s?(?: no XML)? como (?:um |uma |o |o grupo )?`(?P<enviado>\w+)`(?: em `(?P<dentro>\w+)`)?"
    r"|`(?P<citado>\w+)` no XML|(?<![`\w])(?P<solto>[a-z]+[A-Z]\w*) no XML|vira (?:um|uma|o grupo) `(?P<vira>\w+)`")


def ler_documentacao(arquivo):
    especificacao = json.loads(arquivo.read_text(encoding="utf-8"))
    esquemas = especificacao["components"]["schemas"]

    def resolver(no):
        while "$ref" in no:
            alvo = especificacao
            for parte in no["$ref"].lstrip("#/").split("/"):
                alvo = alvo[parte.replace("~1", "/").replace("~0", "~")]
            no = alvo
        return no

    campos, grupos = {}, {}

    def visitar(no, caminho, profundidade, vistos, descricao=""):
        if profundidade > PROFUNDIDADE_MAXIMA:
            return
        descricao = descricao or no.get("description") or ""
        referencia = no.get("$ref")
        if referencia:
            if referencia in vistos:
                return
            vistos = vistos | {referencia}
        no = resolver(no)
        descricao = descricao or no.get("description") or ""
        for combinacao in ("allOf", "oneOf", "anyOf"):
            for parte in no.get(combinacao, []):
                visitar(parte, caminho, profundidade + 1, vistos)
        if no.get("type") == "array" or "items" in no:
            if caminho:
                grupos.setdefault(caminho, {"tipo": "array", "descricao": descricao})
            visitar(no.get("items", {}), caminho + "[]", profundidade + 1, vistos)
            return
        propriedades = no.get("properties")
        if propriedades:
            if caminho and not caminho.endswith("[]"):
                grupos.setdefault(caminho, {"tipo": "object", "descricao": descricao})
            exigidos = [f"{caminho}.{nome}" for nome in no.get("required", []) if nome in propriedades]
            if caminho and exigidos:
                grupos[caminho.removesuffix("[]")].setdefault("obrigatorios", exigidos)
            for nome, filho in propriedades.items():
                visitar(filho, f"{caminho}.{nome}" if caminho else nome, profundidade + 1, vistos)
            return
        if caminho and caminho not in campos:
            campos[caminho] = descrever_campo(no, descricao)

    visitar(esquemas[ESQUEMA_NACIONAL], "", 0, frozenset())
    marcar_nt009(campos, grupos)
    return {"versao": especificacao.get("info", {}).get("version", ""), "campos": campos, "grupos": grupos}


def valores_da_descricao(descricao):
    valores = []
    for linha in descricao.splitlines():
        achado = re.match(r"^\s*[*-]\s*`?([0-9A-Za-z]{1,6})`?\s*[-–—]\s*\S", linha)
        if achado and achado.group(1) not in valores:
            valores.append(achado.group(1))
    return valores


def valores_aceitos(no, descricao):
    if no.get("enum"):
        return [str(valor) for valor in no["enum"]]
    valores = valores_da_descricao(descricao)
    return [valor for valor in valores if valor in ("true", "false")] if no.get("type") == "boolean" else valores


def descrever_campo(no, descricao):
    valores = valores_aceitos(no, descricao)
    campo = {"tipo": no.get("type") or ""}
    if no.get("maxLength") is not None:
        campo["tamanho"] = no["maxLength"]
    if valores:
        campo["valores"] = valores
    if no.get("default") is not None:
        campo["padrao"] = str(no["default"]).lower() if isinstance(no["default"], bool) else str(no["default"])
    campo["descricao"] = descricao
    return campo


def data_iso(data):
    return "-".join(reversed(data.split("/"))) if data else ""


def ancestrais(caminho):
    partes = caminho.split(".")
    for tamanho in range(len(partes) - 1, 0, -1):
        ancestral = ".".join(partes[:tamanho])
        yield ancestral
        if ancestral.endswith("[]"):
            yield ancestral[:-2]


def marcas_da_descricao(descricao):
    marcas = {}
    nao_aceito = NAO_ACEITO.search(descricao)
    if nao_aceito:
        excecao = EXCECAO_DO_NAO_ACEITO.search(descricao)
        marcas["naoAceito"] = {"item": nao_aceito.group(1), "detalhe": TRECHO_COM_DATA.sub("", nao_aceito.group(2) or ""),
                               **({"exceto": [excecao.group(1)]} if excecao else {})}
    liberado = LIBERADO.search(descricao)
    if liberado:
        marcas["liberado"] = {"item": liberado.group(1), "homologacao": data_iso(liberado.group(2)), "producao": data_iso(liberado.group(3))}
    if SO_COM_RTC009.search(descricao):
        marcas["soComRtc009"] = True
    valores = VALOR_SO_COM_RTC009.findall(descricao)
    if valores:
        marcas["valoresSoComRtc009"] = valores
    definido = DEFINIDO_PELA_API.search(descricao)
    if definido:
        marcas["definidoPelaApi"] = {"atributo": definido.group(1), "conforme": definido.group(2)}
    return marcas


def substitutos(caminho, trecho, nos):
    encontrados = []
    vizinhos = caminho.rpartition(".")[0]
    for nome in re.findall(r"`([^`]+)`", trecho):
        opcoes = [nome, f"{vizinhos}.{nome}" if vizinhos else nome]
        if encontrados:
            opcoes.append(f"{encontrados[-1].rpartition('.')[0]}.{nome}")
        achado = next((opcao for opcao in opcoes if nos.get(opcao, {}).get("soComRtc009")), None)
        if achado and achado not in encontrados:
            encontrados.append(achado)
    return encontrados


def marcar_nt009(campos, grupos):
    nos = {**grupos, **campos}
    for no in nos.values():
        no.update(marcas_da_descricao(no["descricao"]))
    for caminho, no in nos.items():
        recusa = RECUSADO_COM_RTC009.search(no["descricao"])
        if recusa:
            quando = next((condicao for texto, condicao in CONDICOES_DA_RECUSA if texto in recusa.group(0)), "")
            no["recusadoComRtc009"] = {"quando": quando, "substitutos": substitutos(caminho, recusa.group(1), nos)}
    for caminho, no in nos.items():
        for ancestral in ancestrais(caminho):
            for marca in MARCAS_DO_GRUPO:
                if marca in nos.get(ancestral, {}):
                    no.setdefault(marca, nos[ancestral][marca])


def nomes_no_xml(descricao):
    nomes = []
    for achado in NOME_NO_XML.finditer(descricao):
        nome = achado["enviado"] or achado["citado"] or achado["solto"] or achado["vira"]
        par = (nome, achado["dentro"] or "")
        if par not in nomes:
            nomes.append(par)
    return nomes
