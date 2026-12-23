"""Compara as fontes de cada tag do de-para e escreve o que não bate: nota
conferida com valor diferente, campo lido fora da documentação, código ou
tamanho fora do leiaute e fontes que indicam campos diferentes."""

import re
import unicodedata

from sondar_lib import CAMPO_DO_ESQUEMA


def sem_acentos(texto_bruto):
    decomposto = unicodedata.normalize("NFD", texto_bruto)
    return "".join(c for c in decomposto if unicodedata.category(c) != "Mn")


def saidas_das_tabelas(dados):
    saidas = set()
    for tabela in dados["tabelas"]:
        for valor in tabela["valores"].values():
            for item in valor if isinstance(valor, list) else [valor]:
                if item != "":
                    saidas.add(str(item))
    return saidas


def texto_comparavel(conteudo):
    return re.sub(r"\s+", " ", re.sub(r"[^\w\s]", " ", sem_acentos(conteudo).lower())).strip()


def campo_documentado_para(entrada, campo, documentacao):
    titulo = texto_comparavel(entrada["titulo"])
    pai = campo.rsplit(".", 1)[0]
    candidatos = [
        caminho for caminho, info in documentacao["campos"].items()
        if caminho != campo and caminho.rsplit(".", 1)[0] == pai and titulo
        and texto_comparavel(info["descricao"].split("\n")[0]).startswith(titulo)
    ]
    return candidatos[0] if len(candidatos) == 1 else None


def descrever_origem(origem):
    if origem["fonte"] == "lib":
        return f"a chave {origem['chave']} da lib"
    campos = ", ".join(c["json"] for c in origem["campos"])
    return f"o campo {campos}" if origem["fonte"] == "json" else f"{campos} (getRps.js, {origem['chave']})"


def linhas_da_origem(origem):
    return [origem["linha"]] if origem.get("linha") else []


def listar_inconsistencias(entrada, origens, apoio, contexto, codigos):
    documentacao, sondagem, leiaute = contexto["documentacao"], contexto["sondagem"], contexto["leiaute"]
    versao = f"Documentação da API {documentacao['versao']}".strip()
    fonte_dos_codigos = f"XSD {leiaute}" if entrada.get("valores") else f"Anexo I {leiaute}"
    achados = []
    for origem in origens:
        notas = origem.get("notas")
        if notas and notas["comparadas"] and notas["iguais"] < notas["comparadas"]:
            achados.append({"tipo": "divergenciaNasNotas",
                            "texto": f"Em {notas['comparadas'] - notas['iguais']} de {notas['comparadas']} notas conferidas, "
                                     f"o valor da tag no XML não bateu com {descrever_origem(origem)}.",
                            "fontes": ["Conferência de notas"] + linhas_da_origem(origem)})
        for campo in origem["campos"]:
            if campo["json"] not in documentacao["campos"]:
                achados.append(fora_da_documentacao(entrada, origem, campo["json"], documentacao, versao))
        if origem["fonte"] == "lib" and codigos:
            sobram = sorted(s for s in saidas_das_tabelas(sondagem[origem["chave"]]) if not (s.isdigit() and str(int(s)) in codigos))
            if sobram:
                achados.append({"tipo": "foraDoLeiaute",
                                "texto": f"A lib pode gravar {', '.join(sobram)} nesta tag, e o leiaute {leiaute} não aceita esse código.",
                                "fontes": linhas_da_origem(origem) + [fonte_dos_codigos]})
        for campo in origem["campos"]:
            info = documentacao["campos"].get(campo["json"], {})
            sobram = [v for v in valores_aceitos_no_leiaute(info, leiaute) if v.isdigit() and str(int(v)) not in codigos]
            if codigos and sobram and origem["fonte"] != "lib":
                achados.append({"tipo": "documentacaoForaDoLeiaute",
                                "texto": f"A documentação da API aceita {', '.join(sobram)} em {campo['json']}, e o leiaute {leiaute} não lista esse código em {entrada['tag']}.",
                                "fontes": [versao, fonte_dos_codigos]})
            maximo = re.match(r"^(?:\d+-)?(\d+)$", entrada["tamanho"])
            if campo.get("modo") == "copia" and info.get("tamanho") and maximo and info["tamanho"] > int(maximo.group(1)):
                achados.append({"tipo": "tamanho",
                                "texto": f"A documentação da API aceita até {info['tamanho']} caracteres em {campo['json']}, e o leiaute {leiaute} limita {entrada['tag']} a {maximo.group(1)}.",
                                "fontes": [versao, f"XSD {leiaute}"]})
    return achados + fontes_que_divergem(origens, apoio)


def valores_aceitos_no_leiaute(info, leiaute):
    if leiaute == "1.01":
        return [valor for valor in info.get("valores", []) if valor not in info.get("valoresSoComRtc009", [])]
    return info.get("naoAceito", {}).get("exceto") or info.get("valores", [])


def fora_da_documentacao(entrada, origem, campo, documentacao, versao):
    achado = {"tipo": "foraDaDocumentacao",
              "texto": f"O campo {campo} é lido pelo PlugNotas, mas não consta na documentação da API.",
              "fontes": linhas_da_origem(origem) + [versao]}
    documentado = campo_documentado_para(entrada, campo, documentacao)
    if documentado:
        achado["texto"] += f" A documentação descreve {documentado} para esta informação."
        achado["campoDocumentado"] = documentado
        achado["campoLido"] = campo
    return achado


def fontes_que_divergem(origens, apoio):
    principais = {c["json"] for o in origens for c in o["campos"]} | {t["json"] for o in origens for t in o.get("tabelas", [])}
    achados = []
    for origem in apoio:
        outros = sorted({c["json"] for c in origem["campos"]})
        if principais and CAMPO_DO_ESQUEMA not in outros and not set(outros) & principais:
            quem = {"getRps": "o getRps.js", "json": "a documentação da API" if origem["ligacao"] == "documentacao" else "a conferência de notas"}[origem["fonte"]]
            achados.append({"tipo": "fontesDivergem",
                            "texto": f"A lib grava esta tag a partir de {', '.join(sorted(principais))}; {quem} indica {', '.join(outros)}.",
                            "fontes": [linha for o in origens for linha in linhas_da_origem(o)] + linhas_da_origem(origem)})
    return achados
