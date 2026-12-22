"""Descobre, sem executar, que campos do JSON as props do Nacional
(buildTx2/padrao-NACIONAL) leem, inclusive os que não estão na documentação da
API. Serve para a sondagem (sondar_lib.py) preencher também esses campos."""

import re

RAIZES_DA_LIB = {
    "prestador": "prestador",
    "tomador": "tomador",
    "intermediario": "intermediario",
    "deducao": "deducao[]",
    "ibscbs": "servico[].ibscbs",
    "servico": "servico[]",
}


def ler_parametros_do_servico(pasta_lib):
    arquivo = pasta_lib / "servico" / "getServicoProps.js"
    parametros = {}
    if not arquivo.exists():
        return parametros
    for funcao, argumento in re.findall(r"\b(get\w+Props)\(\s*([\w.?]+)", arquivo.read_text(encoding="utf-8")):
        partes = argumento.replace("?", "").split(".")
        if partes[0] == "servico":
            parametros[funcao] = "servico[]" + ("." + ".".join(partes[1:]) if len(partes) > 1 else "")
    return parametros


def pares_maiusculos(conteudo):
    pares = []
    for achado in re.finditer(r"(?:^|[{,\s])([A-Z][A-Za-z0-9_]*)\s*:", conteudo):
        posicao = achado.end()
        nivel = 0
        em_texto = None
        expressao = []
        while posicao < len(conteudo):
            caractere = conteudo[posicao]
            if em_texto:
                if caractere == em_texto and conteudo[posicao - 1] != "\\":
                    em_texto = None
            elif caractere in "'\"`":
                em_texto = caractere
            elif caractere in "([{":
                nivel += 1
            elif caractere in ")]}":
                if nivel == 0:
                    break
                nivel -= 1
            elif caractere == "," and nivel == 0:
                break
            expressao.append(caractere)
            posicao += 1
        limpa = re.sub(r"\s+", " ", re.sub(r"//[^\n]*", "", "".join(expressao))).strip()
        if limpa:
            pares.append((achado.group(1), limpa))
    return pares


def caminhos_da_expressao(expressao, variaveis):
    encontrados = []
    for achado in re.finditer(r"\b([a-zA-Z_]\w*)((?:\??\.[A-Za-z_]\w*)+)", expressao):
        base = variaveis.get(achado.group(1))
        if not base:
            continue
        sufixo = achado.group(2).replace("?.", ".")
        encontrados.extend(caminho + sufixo for caminho in base)
    solto = re.fullmatch(r"\s*([a-zA-Z_]\w*)\s*", expressao)
    if solto and solto.group(1) in variaveis:
        encontrados.extend(variaveis[solto.group(1)])
    return list(dict.fromkeys(encontrados))


def campos_lidos_pela_lib(pasta_lib):
    parametros_servico = ler_parametros_do_servico(pasta_lib)
    resultado = {}

    for arquivo in sorted(pasta_lib.rglob("*.js")):
        if arquivo.name == "index.js":
            continue
        conteudo = arquivo.read_text(encoding="utf-8")
        conteudo = re.sub(r"/\*.*?\*/", "", conteudo, flags=re.DOTALL)
        conteudo = re.sub(r"(^|[^:])//[^\n]*", r"\1", conteudo)
        funcao = arquivo.stem
        assinatura = re.search(rf"const\s+{funcao}\s*=\s*\(?\s*([a-zA-Z_]\w*)", conteudo)
        variaveis = {}
        if assinatura:
            parametro = assinatura.group(1)
            if funcao in parametros_servico:
                variaveis[parametro] = [parametros_servico[funcao]]
            elif parametro in RAIZES_DA_LIB:
                variaveis[parametro] = [RAIZES_DA_LIB[parametro]]

        for _ in range(3):
            for nomes, expressao in re.findall(r"const\s*\{([^}]+)\}\s*=\s*([^\n]+)", conteudo):
                bases = caminhos_da_expressao(expressao.split("||")[0], variaveis)
                for nome in [parte.strip() for parte in nomes.split(",") if parte.strip()]:
                    if bases:
                        variaveis[nome] = [base + "." + nome for base in bases]
            for nome, expressao in re.findall(r"const\s+([a-zA-Z_]\w*)\s*=\s*([^\n]+)", conteudo):
                if nome in variaveis or "=>" in expressao:
                    continue
                if "?" in expressao and ":" in expressao:
                    bases = []
                    for alternativa in re.split(r"\?|:", expressao)[1:]:
                        bases.extend(caminhos_da_expressao(alternativa.strip(), variaveis))
                else:
                    bases = caminhos_da_expressao(expressao, variaveis)
                if bases:
                    variaveis[nome] = bases
            for base, iterador in re.findall(r"([a-zA-Z_][\w?.]*)\s*\??\.\s*map\(\s*\(?\s*(\w+)", conteudo):
                partes = base.replace("?", "").rstrip(".").split(".")
                origem = variaveis.get(partes[0])
                if origem:
                    variaveis[iterador] = [
                        caminho + ("." + ".".join(partes[1:]) if len(partes) > 1 else "") + "[]"
                        for caminho in origem
                    ]

        for campo, expressao in pares_maiusculos(conteudo):
            resultado.setdefault(campo, set()).update(caminhos_da_expressao(expressao, variaveis))
    return {caminho for caminhos in resultado.values() for caminho in caminhos}
