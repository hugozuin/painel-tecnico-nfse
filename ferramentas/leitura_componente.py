"""Lê, sem executar, os dois arquivos do componente TecnoNFSe que servem de
apoio ao de-para: o script do Nacional (que campos do TX2 determinam cada campo
do dataset) e o mapeamento (em que caminho do XML cada campo do dataset sai).
São insumos internos: entram por parâmetro, e só nomes e números de linha
saem daqui."""

import re

PREFIXO_NFSE = "NFSe/infNFSe/"

SETTERS = {
    "SetarCampoValorTamanhoObrigatorio": (0, 1, True),
    "SetarCampoValorTamanho": (0, 1, True),
    "SetarCampoValorCurrency": (0, 1, False),
    "SetarCampoValor": (0, 1, True),
    "SetarCampoTamanhoMinimo": (1, None, False),
}


def ler_mapeamento(arquivo):
    campos = {}
    secao = ""
    for linha in arquivo.read_text(encoding="latin-1").splitlines():
        limpa = linha.strip()
        if limpa.startswith("["):
            secao = limpa.strip("[]")
            continue
        if secao != "DPS" or not limpa or limpa.startswith(";") or "=" not in limpa:
            continue
        chave, caminho = limpa.split("=", 1)
        partes = caminho.strip().replace("@", "").split("/")
        campos[chave.strip()] = PREFIXO_NFSE + "/".join(partes[:-1]) + "/" + partes[-1]
    return campos


def sem_comentarios(linha):
    resultado = []
    em_texto = False
    posicao = 0
    while posicao < len(linha):
        caractere = linha[posicao]
        if caractere == "'":
            em_texto = not em_texto
        elif not em_texto and linha.startswith("//", posicao):
            break
        resultado.append(caractere)
        posicao += 1
    return "".join(resultado)


def argumentos_da_chamada(conteudo, inicio):
    nivel = 0
    em_texto = False
    atual = []
    argumentos = []
    for posicao in range(inicio, len(conteudo)):
        caractere = conteudo[posicao]
        if caractere == "'":
            em_texto = not em_texto
        if not em_texto:
            if caractere == "(":
                nivel += 1
                if nivel == 1:
                    continue
            elif caractere == ")":
                nivel -= 1
                if nivel == 0:
                    argumentos.append("".join(atual).strip())
                    return argumentos
            elif caractere == "," and nivel == 1:
                argumentos.append("".join(atual).strip())
                atual = []
                continue
        atual.append(caractere)
    return argumentos


def campos_tx2(expressao):
    return re.findall(r"CampoTecno\w*\('(\w+)'\)", expressao)


def ler_script(arquivo):
    linhas = [sem_comentarios(linha) for linha in arquivo.read_text(encoding="latin-1").splitlines()]
    conteudo = "\n".join(linhas)
    sem_textos = re.sub(r"'[^']*'", lambda achado: " " * len(achado.group(0)), conteudo)
    inicio_linha = [0]
    for linha in linhas:
        inicio_linha.append(inicio_linha[-1] + len(linha) + 1)

    def numero_da_linha(posicao):
        baixo, alto = 0, len(inicio_linha) - 1
        while baixo < alto:
            meio = (baixo + alto + 1) // 2
            if inicio_linha[meio] <= posicao:
                baixo = meio
            else:
                alto = meio - 1
        return baixo + 1

    marcas = []
    pilha = []
    fim_do_bloco = {}
    for achado in re.finditer(r"\b(begin|case|try|end)\b", sem_textos, flags=re.IGNORECASE):
        palavra = achado.group(1).lower()
        if palavra == "end":
            if pilha:
                fim_do_bloco[pilha.pop()[1]] = achado.end()
        else:
            pilha.append((palavra, achado.start()))
        marcas.append((achado.start(), tuple(pilha)))

    def pilha_em(posicao):
        baixo, alto, resposta = 0, len(marcas) - 1, ()
        while baixo <= alto:
            meio = (baixo + alto) // 2
            if marcas[meio][0] < posicao:
                resposta = marcas[meio][1]
                baixo = meio + 1
            else:
                alto = meio - 1
        return resposta

    def alcanca(posicao_atribuicao, posicao_uso):
        origem = pilha_em(posicao_atribuicao)
        destino = pilha_em(posicao_uso)
        comum = 0
        while comum < min(len(origem), len(destino)) and origem[comum] == destino[comum]:
            comum += 1
        if comum == len(origem) or comum >= len(destino):
            return True
        if comum > 0 and origem[comum - 1][0] == "case":
            return False
        bloco_origem, bloco_destino = origem[comum], destino[comum]
        if bloco_origem[0] == "begin" and bloco_destino[0] == "begin":
            fim = fim_do_bloco.get(bloco_origem[1])
            if fim is not None and re.fullmatch(r"\s*;?\s*else\s*", sem_textos[fim:bloco_destino[1]]):
                return False
        return True

    def envolve(posicao_atribuicao, posicao_uso):
        origem = pilha_em(posicao_atribuicao)
        return pilha_em(posicao_uso)[:len(origem)] == origem

    def guarda(posicao):
        numero = numero_da_linha(posicao)
        antes = sem_textos[inicio_linha[numero - 1]:posicao]
        anterior = ""
        for indice in range(numero - 2, max(numero - 6, -1), -1):
            if linhas[indice].strip():
                anterior = linhas[indice]
                break
        mesma_linha = re.search(r"\bif\b(.*)\bthen\b", antes)
        if mesma_linha:
            return mesma_linha.group(1)
        if re.search(r"\belse\b", antes) or re.match(r"\s*[\d', ]+:(?!=)", antes):
            return ""
        linha_anterior = re.search(r"\bif\b(.*)\bthen\s*$", anterior)
        if linha_anterior:
            return linha_anterior.group(1)
        if re.search(r"\belse\s*$", anterior) or re.match(r"\s*[\d', ]+:\s*$", anterior):
            return ""
        return None

    atribuicoes = [
        (achado.start(), achado.group(1), achado.end())
        for achado in re.finditer(r"\b(\w+)\s*:=\s*(?:(?!\belse\b|\bend\b)[^;])*", sem_textos, flags=re.IGNORECASE)
    ]

    def campos_do_trecho(trecho, posicao):
        campos = campos_tx2(trecho)
        for variavel in re.findall(r"CampoTecno\w*\(\s*(_\w+)\s*\)", trecho):
            anteriores = [item for item in atribuicoes if item[1] == variavel and item[0] < posicao]
            if anteriores:
                literal = re.search(r":=\s*'(\w+)'", conteudo[anteriores[-1][0]:anteriores[-1][2]])
                if literal:
                    campos.append(literal.group(1))
        return campos

    def origem_da_variavel(variavel, antes_de, profundidade=0):
        alcancam = [
            item for item in atribuicoes
            if item[1] == variavel and item[0] < antes_de and alcanca(item[0], antes_de)
        ]
        dominante = None
        for indice in range(len(alcancam) - 1, -1, -1):
            atual = alcancam[indice]
            if not envolve(atual[0], antes_de):
                continue
            if guarda(atual[0]) is None:
                dominante = indice
                break
            if indice > 0:
                anterior = alcancam[indice - 1]
                entre = sem_textos[anterior[2]:atual[0]]
                if (re.fullmatch(r"\s*;?\s*else\s*", entre) and envolve(anterior[0], antes_de)
                        and guarda(anterior[0])):
                    dominante = indice - 1
                    break
        escolhidas = alcancam[dominante:] if dominante is not None else alcancam

        campos = []
        for inicio, _, fim in escolhidas:
            trecho = conteudo[inicio:fim]
            campos.extend(campos_do_trecho(trecho, inicio))
            condicao = guarda(inicio)
            if condicao:
                campos.extend(campos_tx2(condicao))
            if condicao is not None or profundidade >= 3:
                continue
            citadas = set(re.findall(r"\b(_\w+|v[A-Z]\w*)\b", trecho.split(":=", 1)[-1]))
            for outra in sorted(citadas - {variavel}):
                if re.search(rf"CampoTecno\w*\(\s*{re.escape(outra)}\s*\)", trecho):
                    continue
                campos.extend(origem_da_variavel(outra, inicio, profundidade + 1))
        return list(dict.fromkeys(campos))

    def cabecalho_envolvente(posicao):
        numero = numero_da_linha(posicao)
        recuo = len(linhas[numero - 1]) - len(linhas[numero - 1].lstrip())
        for anterior in range(numero - 1, max(numero - 40, 0), -1):
            linha = linhas[anterior - 1]
            if not linha.strip():
                continue
            recuo_anterior = len(linha) - len(linha.lstrip())
            if recuo_anterior >= recuo:
                continue
            trecho = "\n".join(linhas[anterior - 1:numero - 1]) if re.match(r"\s*(else\s+)?(if|case)\b", linha) else linha
            achado = re.search(r"\b(if|case)\b(.*?)\b(then|of)\b", trecho, flags=re.DOTALL)
            if achado:
                return achado.group(2), inicio_linha[anterior - 1]
            if not re.match(r"\s*(begin|end|else|[\d, ]+:)", linha):
                return "", 0
            recuo = recuo_anterior
        return "", 0

    padrao_setter = re.compile(r"\b(" + "|".join(sorted(SETTERS, key=len, reverse=True)) + r")\s*\(")
    resultado = {}
    for achado in padrao_setter.finditer(conteudo):
        funcao = achado.group(1)
        argumentos = argumentos_da_chamada(conteudo, achado.end() - 1)
        posicao_campo, posicao_valor, copia_simples = SETTERS[funcao]
        if len(argumentos) <= posicao_campo:
            continue
        nome = re.match(r"'(\w+)'", argumentos[posicao_campo])
        if not nome:
            continue
        fontes = []
        valor = argumentos[posicao_valor] if posicao_valor is not None and len(argumentos) > posicao_valor else ""
        if funcao == "SetarCampoTamanhoMinimo":
            tx2 = re.match(r"'(\w+)'", argumentos[0])
            if tx2:
                fontes.append(("direto", tx2.group(1), False))
        else:
            puro = bool(re.fullmatch(r"CampoTecno\('\w+'\)", valor)) and copia_simples
            fontes.extend(("direto", campo, puro) for campo in campos_tx2(valor))
            for variavel in re.findall(r"\b(_\w+|v[A-Z]\w*)\b", valor):
                fontes.extend(("calculado", campo, False) for campo in origem_da_variavel(variavel, achado.start()))
            if not fontes:
                condicao, posicao_condicao = cabecalho_envolvente(achado.start())
                fontes.extend(("condicao", campo, False) for campo in campos_tx2(condicao))
                for variavel in re.findall(r"\b(_\w+|v[A-Z]\w*)\b", condicao):
                    fontes.extend(("condicao", campo, False) for campo in origem_da_variavel(variavel, posicao_condicao))

        registro = resultado.setdefault(nome.group(1), {"linhas": [], "fontes": {}})
        registro["linhas"].append(numero_da_linha(achado.start()))
        for uso, campo, puro in fontes:
            anterior = registro["fontes"].get(campo)
            if anterior is None:
                registro["fontes"][campo] = {"uso": uso, "copiaDireta": puro}
            else:
                anterior["copiaDireta"] = anterior["copiaDireta"] and puro
    return resultado


def ler_componente(script, mapeamento, canonizar):
    campos_dataset = ler_mapeamento(mapeamento)
    setters = {nome.lower(): dados for nome, dados in ler_script(script).items()}
    por_tag, sem_tag, aproximados = {}, [], {}
    for dataset, caminho in campos_dataset.items():
        tag, aproximado = canonizar(caminho)
        if tag is None:
            sem_tag.append(dataset)
            continue
        registro = setters.get(dataset.lower(), {"linhas": [], "fontes": {}})
        item = por_tag.setdefault(tag, {"datasets": [], "tx2": [], "linhas": []})
        item["datasets"].append(dataset)
        item["linhas"] = sorted(set(item["linhas"]) | set(registro["linhas"]))
        item["tx2"].extend(campo for campo in registro["fontes"] if campo not in item["tx2"])
        if aproximado:
            item["caminhoNoComponente"] = caminho
            aproximados[caminho] = tag
    datasets_minusculos = {nome.lower() for nome in campos_dataset}
    return por_tag, {
        "mapeamentoSemTagNoLeiaute": sorted(sem_tag),
        "equivalenciasDaNt009": dict(sorted(aproximados.items())),
        "camposDatasetSemScript": sorted(n for n in campos_dataset if n.lower() not in setters),
        "nomesDoScriptForaDoMapping": sorted(n for n in setters if n not in datasets_minusculos),
    }
