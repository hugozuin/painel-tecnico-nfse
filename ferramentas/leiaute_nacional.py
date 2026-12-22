"""Monta os leiautes 1.01 e 1.02 da NFS-e Nacional, cada um com as próprias tags,
posições e regras.

  XSD       nome, ordem, tipo, tamanho e ocorrência de cada tag
  Anexo I   descrição, notas e regras de negócio, com o código de rejeição
  Anexo VI  só o que ainda não entrou no XSD nem no Anexo I do leiaute mais novo
  Catálogo  situação dos itens da NT 009, mudanças de lugar e regras desligadas

Quando o XSD e uma planilha divergem, vale o XSD, e a diferença fica escrita na
própria tag e no relatório da geração. Os arquivos vêm do manifesto
fontes/nacional/fontes.json, pelo papel de cada um."""

import difflib
import re

from atualizar_fontes import arquivo_do_papel, ler_manifesto
from leitura_planilhas import abrir_planilha, ler_leiaute, ler_regras
from leitura_xsd import ler_xsd

RAIZ_DO_XML = "NFSe/infNFSe/"
PAPEIS_DOS_XSD = {"xsd-1.01": "1.01", "xsd-1.02": "1.02", "xsd-restrita": "1.02"}
PAPEIS_DAS_PLANILHAS = ("anexo-i-1.01", "anexo-i-1.02", "anexo-vi")
SEMELHANCA_MINIMA = 0.75
FOLGA_MINIMA = 0.05
SEMELHANCA_ENTRE_NOMES = 0.85
ENDERECO_INTERNO = re.compile(r"https?://[\w.-]+\.serpro\b\S*")


def chave(registro):
    return registro["caminho"] + registro["tag"]


def resumida(caminho):
    return caminho.removeprefix(RAIZ_DO_XML)


def corrido(conteudo):
    return re.sub(r"\W+", " ", conteudo.lower()).strip()


def titulo_da_descricao(descricao):
    primeira_parte = re.split(r"\n\s*\n(?![\"“])|\n(?=\s*0*[01]\s*[-–=)])", descricao.strip(), maxsplit=1)[0]
    frase = re.sub(r"\s+", " ", primeira_parte).strip()
    if ":" in frase:
        frase = frase.split(":", 1)[0]
    else:
        sentenca = re.match(r"(.+?\.)(\s|$)", frase)
        if sentenca:
            frase = sentenca.group(1)
    frase = frase.strip().rstrip(" .;")
    return frase if len(frase) <= 120 else frase[:117].rstrip() + "…"


def gerar_leiautes(pasta, catalogo):
    manifesto = ler_manifesto(pasta)
    esquemas = {papel: ler_xsd(arquivo_do_papel(manifesto, papel, pasta)) for papel in PAPEIS_DOS_XSD}
    trocados = [papel for papel, versao in PAPEIS_DOS_XSD.items() if esquemas[papel]["versao"] != versao]
    if trocados:
        raise ValueError(f"O manifesto aponta um XSD de outra versão em: {', '.join(trocados)}.")
    planilhas = {papel: abrir_planilha(arquivo_do_papel(manifesto, papel, pasta)) for papel in PAPEIS_DAS_PLANILHAS}
    leiautes, relatorio = {}, {}
    for versao in ("1.01", "1.02"):
        livro = planilhas[f"anexo-i-{versao}"]
        leiautes[versao], relatorio[versao] = montar(esquemas[f"xsd-{versao}"]["tags"], ler_leiaute(livro), ler_regras(livro))
    anterior, atual = leiautes["1.01"], leiautes["1.02"]
    tags_do_xsd = {papel: esquemas[papel]["tags"] for papel in ("xsd-1.02", "xsd-restrita")}
    origens, posicao_da_linha = acrescentar_tags_previstas(atual, tags_do_xsd, ler_leiaute(planilhas["anexo-vi"]))
    marcar_itens(atual, anterior, origens, catalogo["itens"], relatorio["1.02"])
    comparar_posicoes(anterior, atual, origens, catalogo["itens"], relatorio["1.01"])
    comparar_regras(anterior, atual)
    acrescentar_regras_previstas(atual, ler_regras(planilhas["anexo-vi"]), origens, posicao_da_linha, relatorio["1.02"])
    marcar_itens_das_regras(atual, catalogo["itens"], relatorio["1.02"])
    desligar_regras(leiautes, catalogo.get("regrasDesligadas", []))
    for versao, entradas in leiautes.items():
        relatorio[versao] = {"tags": len(entradas), "regras": sum(len(e["regras"]) for e in entradas), **relatorio[versao]}
    return leiautes, relatorio


def montar(tags, linhas, regras):
    pares, sobras = associar(tags, linhas)
    entradas = [entrada_da_tag(tag, pares.get(chave(tag))) for tag in tags]
    posicao_da_linha = {chave(linha).lower(): alvo for alvo, linha in pares.items()}
    aproximadas, sem_tag = distribuir_regras(regras, entradas, posicao_da_linha)
    return entradas, {
        "divergenciasEntreXsdEAnexoI": {resumida(chave(e)): e["divergencias"] for e in entradas if "divergencias" in e},
        "linhasDoAnexoIForaDoXsd": [resumida(chave(linha)) for linha in sobras],
        "regrasPorAproximacaoDeCaminho": aproximadas,
        "regrasSemTag": sem_tag,
    }


def associar(tags, linhas):
    livres = {chave(linha).lower(): linha for linha in linhas}
    pares = {}
    for tag in tags:
        linha = livres.pop(chave(tag).lower(), None)
        if linha:
            pares[chave(tag)] = linha
    sem_par = [tag for tag in tags if chave(tag) not in pares]
    for tag in sem_par:
        candidata = mais_parecida(chave(tag), [linha for linha in livres.values() if linha["tag"].lower() == tag["tag"].lower()])
        if candidata:
            pares[chave(tag)] = livres.pop(chave(candidata).lower())
    for tag, linha in trocadas_na_mesma_posicao(tags, linhas):
        if chave(tag) not in pares and chave(linha).lower() in livres and mesmo_formato(tag, linha):
            pares[chave(tag)] = livres.pop(chave(linha).lower())
    return pares, list(livres.values())


def mais_parecida(procurada, candidatas):
    notas = sorted(((difflib.SequenceMatcher(None, procurada.lower(), chave(c).lower()).ratio(), indice)
                    for indice, c in enumerate(candidatas)), reverse=True)
    if not notas or notas[0][0] < SEMELHANCA_MINIMA or (len(notas) > 1 and notas[0][0] - notas[1][0] < FOLGA_MINIMA):
        return None
    return candidatas[notas[0][1]]


def filhas_por_grupo(registros):
    grupos = {}
    for registro in registros:
        grupos.setdefault(registro["caminho"].lower(), []).append(registro)
    return grupos


def trocadas_na_mesma_posicao(tags, linhas):
    grupos_da_planilha = filhas_por_grupo(linhas)
    for caminho, do_xsd in filhas_por_grupo(tags).items():
        da_planilha = grupos_da_planilha.get(caminho, [])
        comparacao = difflib.SequenceMatcher(None, [t["tag"].lower() for t in do_xsd], [l["tag"].lower() for l in da_planilha], autojunk=False)
        for operacao, inicio, fim, inicio_na_planilha, fim_na_planilha in comparacao.get_opcodes():
            if operacao == "replace" and fim - inicio == fim_na_planilha - inicio_na_planilha == 1:
                yield do_xsd[inicio], da_planilha[inicio_na_planilha]


def mesmo_formato(tag, linha):
    return (tipo_da_tag(tag) == linha["tipo"] and linha["ocorrencia"] in ("", tag["ocorrencia"])
            and maximo_do_tamanho(tamanho_da_tag(tag)) == maximo_do_tamanho(linha["tamanho"]))


def elemento_da_tag(tag):
    if tag.get("atributo"):
        return "ID" if tag["tag"] == "Id" else "A"
    if not tag["caminho"]:
        return "Raiz"
    if tag["grupo"]:
        return "CG" if tag.get("escolha") else "G"
    return "CE" if tag.get("escolha") else "E"


def tipo_da_tag(tag):
    if tag["grupo"]:
        return ""
    if tag.get("valores"):
        return "N" if all(valor.isdigit() for valor in tag["valores"]) else "C"
    formato = "|".join(tag.get("formatos", []))
    if "-02-29" in formato:
        return "D"
    return "N" if formato and not re.search(r"[A-Za-zÀ-ÿ!]", re.sub(r"\\[ds]", "", formato)) and r"\s" not in formato else "C"


def tamanho_da_tag(tag):
    if tag["grupo"]:
        return ""
    if tag.get("tamanhoMaximo"):
        return faixa(tag.get("tamanhoMinimo", "0"), tag["tamanhoMaximo"])
    if tag.get("valores"):
        tamanhos = sorted(len(valor) for valor in tag["valores"])
        return faixa(tamanhos[0], tamanhos[-1])
    if len(tag.get("formatos", [])) != 1:
        return ""
    simples = re.fullmatch(r"\[[^\]]+\]\{(\d+)(?:,(\d+))?\}", tag["formatos"][0])
    if simples:
        return faixa(simples.group(1), simples.group(2) or simples.group(1))
    decimal = re.search(r"\[1-9\]\{1\}\[0-9\]\{0,(\d+)\}\(\\\.\[0-9\]\{2\}\)\?", tag["formatos"][0])
    return f"1-{int(decimal.group(1)) + 1}V2" if decimal else ""


def faixa(minimo, maximo):
    return str(maximo) if str(minimo) == str(maximo) else f"{minimo}-{maximo}"


def maximo_do_tamanho(tamanho):
    partes = re.fullmatch(r"(?:\d+-)?(\d+(?:V\d+)?)", tamanho or "")
    return partes.group(1) if partes else ""


def entrada_da_tag(tag, linha):
    descricao = linha["descricao"] if linha else tag["documentacao"]
    so_codigos = re.match(r"\s*\d{1,3}\s*[-–=)]", descricao)
    entrada = {
        "tag": tag["tag"], "caminho": tag["caminho"], "elemento": elemento_da_tag(tag),
        "tipo": linha["tipo"] if linha and not tag["grupo"] else tipo_da_tag(tag),
        "ocorrencia": tag["ocorrencia"], "tamanho": tamanho_da_tag(tag) or (linha["tamanho"] if linha and not tag["grupo"] else ""),
        "titulo": titulo_da_descricao(tag["documentacao"] if so_codigos else descricao) or tag["tag"],
        "descricao": descricao, "notas": linha["notas"] if linha else "", "regras": [],
    }
    if tag.get("valores"):
        entrada["valores"] = tag["valores"]
    diferencas = divergencias(tag, linha)
    if diferencas:
        entrada["divergencias"] = diferencas
    return entrada


def divergencias(tag, linha):
    if not tag["caminho"]:
        return []
    if linha is None:
        return ["O Anexo I não traz esta tag, e a descrição é a do XSD."]
    diferencas = []
    if chave(tag).lower() != chave(linha).lower():
        diferencas.append(f"No Anexo I, esta tag aparece em {resumida(chave(linha))}.")
    if linha["ocorrencia"] and linha["ocorrencia"] != tag["ocorrencia"] and not tag.get("escolha"):
        diferencas.append(f"A ocorrência é {tag['ocorrencia']} no XSD e {linha['ocorrencia']} no Anexo I.")
    maximo, maximo_na_planilha = maximo_do_tamanho(tamanho_da_tag(tag)), maximo_do_tamanho(linha["tamanho"])
    if maximo and maximo_na_planilha and maximo != maximo_na_planilha and ("V" in maximo) == ("V" in maximo_na_planilha):
        diferencas.append(f"O tamanho máximo é {maximo} no XSD e {maximo_na_planilha} no Anexo I.")
    if linha["tipo"] == "N" and tipo_da_tag(tag) == "C":
        diferencas.append("O XSD aceita letras, e o Anexo I define a tag como numérica.")
    return diferencas + divergencias_de_codigo(tag, linha)


def divergencias_de_codigo(tag, linha):
    aceitos = {valor.lstrip("0") or "0" for valor in tag.get("valores", [])}
    listados = {codigo.lstrip("0") or "0" for codigo in re.findall(r"(?m)^\s*(\d{1,3})\s*(?:[-–=)]|\.\s)", linha["descricao"])}
    if not aceitos or len(listados) < 2:
        return []
    diferencas = []
    if listados - aceitos:
        diferencas.append(f"O Anexo I lista {em_lista(listados - aceitos)}, que o XSD não aceita.")
    if aceitos - listados:
        diferencas.append(f"O XSD aceita {em_lista(aceitos - listados)}, que o Anexo I não lista.")
    return diferencas


def em_lista(codigos):
    ordenados = sorted(codigos, key=int)
    return ordenados[0] if len(ordenados) == 1 else f"{', '.join(ordenados[:-1])} e {ordenados[-1]}"


def distribuir_regras(regras, entradas, posicao_da_linha):
    por_chave = {chave(e).lower(): e for e in entradas}
    aproximadas, sem_tag = {}, {}
    for regra in regras:
        origem = chave(regra)
        exata = por_chave.get(origem.lower())
        entrada = exata or por_chave.get(posicao_da_linha.get(origem.lower(), "").lower()) or tag_mais_proxima(regra, entradas)
        if entrada is None:
            sem_tag.setdefault(resumida(origem), []).append(regra["codigo"])
            continue
        registro = registro_da_regra(regra)
        if exata is None:
            registro["caminhoNaAbaDeRegras"] = origem
            aproximadas[resumida(origem)] = resumida(chave(entrada))
        entrada["regras"].append(registro)
    return aproximadas, sem_tag


def tag_mais_proxima(regra, entradas):
    de_mesmo_nome = [e for e in entradas if e["tag"].lower() == regra["tag"].lower()]
    no_mesmo_grupo = [e for e in de_mesmo_nome if e["caminho"].lower().startswith(regra["caminho"].lower())]
    mesma_tag = no_mesmo_grupo[0] if len(no_mesmo_grupo) == 1 else mais_parecida(chave(regra), de_mesmo_nome)
    if mesma_tag:
        return mesma_tag
    irmas = {e["tag"].lower(): e for e in entradas if e["caminho"].lower() == regra["caminho"].lower()}
    nomes = difflib.get_close_matches(regra["tag"].lower(), irmas, n=2, cutoff=SEMELHANCA_ENTRE_NOMES)
    return irmas[nomes[0]] if len(nomes) == 1 else None


def registro_da_regra(regra):
    registro = {campo: ENDERECO_INTERNO.sub("(endereço interno do Serpro)", regra[campo])
                for campo in ("codigo", "regra", "mensagem", "aplicacao", "efeito", "nivel", "observacao")}
    if regra["execucao"] != "sefin":
        registro["execucao"] = regra["execucao"]
    return registro


def acrescentar_tags_previstas(entradas, tags_do_xsd, linhas):
    origens = {chave(tag): "producao" for tag in tags_do_xsd["xsd-1.02"]}
    da_restrita = {chave(tag): entrada_da_tag(tag, None) for tag in tags_do_xsd["xsd-restrita"] if chave(tag) not in origens}
    inserir_na_ordem(entradas, [chave(tag) for tag in tags_do_xsd["xsd-restrita"]], da_restrita)
    origens.update(dict.fromkeys(da_restrita, "restrita"))
    pares, sobras = associar(tags_do_xsd["xsd-1.02"] + [t for t in tags_do_xsd["xsd-restrita"] if chave(t) in da_restrita], linhas)
    posicao_da_linha = {chave(linha).lower(): alvo for alvo, linha in pares.items()}
    do_anexo_vi = {chave(linha): entrada_da_linha(linha) for linha in sobras}
    inserir_na_ordem(entradas, [posicao_da_linha.get(chave(linha).lower(), chave(linha)) for linha in linhas], do_anexo_vi)
    origens.update(dict.fromkeys(do_anexo_vi, "indisponivel"))
    return origens, posicao_da_linha


def entrada_da_linha(linha):
    campos = {campo: linha[campo] for campo in ("tag", "caminho", "elemento", "tipo", "ocorrencia", "tamanho")}
    return {**campos, "titulo": titulo_da_descricao(linha["descricao"]) or linha["tag"],
            "descricao": linha["descricao"], "notas": linha["notas"], "regras": []}


def inserir_na_ordem(entradas, ordem, novas):
    anterior = ""
    for atual in ordem:
        if atual in novas:
            entradas.insert(posicao_depois_de(anterior, novas[atual], entradas), novas[atual])
        anterior = atual


def posicao_depois_de(anterior, nova, entradas):
    chaves = [chave(entrada) for entrada in entradas]
    if anterior not in chaves:
        return len(chaves)
    posicao = chaves.index(anterior) + 1
    if anterior.startswith(nova["caminho"]):
        irma = nova["caminho"] + anterior.removeprefix(nova["caminho"]).split("/")[0] + "/"
        while posicao < len(chaves) and chaves[posicao].startswith(irma):
            posicao += 1
    return posicao


def item_da_tag(caminho, itens):
    procurado = caminho.lower()
    melhor, peso_do_melhor = None, 0
    for item in itens:
        for alvo in (tag.lower() for tag in item["tags"]):
            if "/" not in alvo:
                peso = 1 if procurado.rsplit("/", 1)[-1] == alvo else 0
            elif alvo.endswith("/"):
                peso = len(alvo) if (procurado + "/").startswith(alvo) else 0
            else:
                peso = len(alvo) + 1 if procurado == alvo else 0
            if peso > peso_do_melhor:
                melhor, peso_do_melhor = item, peso
    return melhor


def marcar_itens(entradas, anterior, origens, itens, relatorio):
    no_anterior = {chave(e).lower() for e in anterior}
    adiantadas, ausentes, sem_item = [], [], []
    for entrada in entradas:
        caminho, item = chave(entrada), item_da_tag(chave(entrada), itens)
        pelo_xsd = origens[caminho]
        if item is None:
            if pelo_xsd != "producao" or caminho.lower() not in no_anterior:
                entrada["situacao"] = pelo_xsd
                sem_item.append(resumida(caminho))
            continue
        entrada["item"] = item["id"]
        entrada["situacao"] = pelo_xsd if item["situacao"] == "producao" else item["situacao"]
        if item["situacao"] == "producao" and pelo_xsd != "producao":
            ausentes.append(f"{item['id']}: {resumida(caminho)}")
        elif item["situacao"] != pelo_xsd and pelo_xsd == "producao":
            adiantadas.append(f"{item['id']}: {resumida(caminho)}")
    relatorio["tagsForaDoXsdDeProducao"] = {
        situacao: [resumida(caminho) for caminho, origem in origens.items() if origem == situacao] for situacao in ("restrita", "indisponivel")}
    relatorio["tagsNovasSemItemNoCatalogo"] = sem_item
    relatorio["itensEmProducaoComTagForaDoXsd"] = ausentes
    relatorio["itensNaoLiberadosComTagNoXsd"] = adiantadas


def comparar_posicoes(anterior, atual, origens, itens, relatorio):
    por_chave = {chave(e).lower(): e for e in atual if origens[chave(e)] != "indisponivel"}
    mudancas = sorted(((mudanca, item["id"]) for item in itens for mudanca in item.get("mudancas", [])),
                      key=lambda par: len(par[0]["de"]), reverse=True)
    vindas_de, sem_destino, pelo_grupo = {}, [], []
    for entrada in anterior:
        caminho = chave(entrada)
        mesma = por_chave.get(caminho.lower())
        if mesma:
            if mesma["ocorrencia"] != entrada["ocorrencia"]:
                entrada["outroLeiaute"] = {"ocorrencia": mesma["ocorrencia"]}
                mesma["outroLeiaute"] = {"ocorrencia": entrada["ocorrencia"]}
            continue
        entrada["outroLeiaute"] = destino = destino_da_tag(caminho, mudancas, por_chave)
        if not destino["caminhos"] and "item" not in destino:
            sem_destino.append(resumida(caminho))
        elif destino.get("doGrupo"):
            pelo_grupo.append(resumida(caminho))
        else:
            for alvo in destino["caminhos"]:
                vindas_de.setdefault(alvo.lower(), []).append((caminho, destino))
    no_anterior = {chave(e).lower() for e in anterior}
    for minuscula, entrada in por_chave.items():
        if minuscula not in no_anterior:
            entrada["outroLeiaute"] = origem_da_tag(minuscula, vindas_de.get(minuscula, []), mudancas)
    relatorio["tagsSemDestinoNo102"] = sem_destino
    relatorio["tagsComDestinoSoPeloGrupo"] = pelo_grupo


def destino_da_tag(caminho, mudancas, por_chave):
    for mudanca, item in mudancas:
        de, para = mudanca["de"], mudanca["para"]
        if caminho.lower() != de.lower() and not caminho.lower().startswith(de.lower() + "/"):
            continue
        extras = {campo: mudanca[campo] for campo in ("detalhe", "fonte") if campo in mudanca}
        if not para:
            return {"caminhos": [], "item": item, **extras}
        resto = caminho[len(de):]
        while (para + resto).lower() not in por_chave and resto:
            resto = resto.rpartition("/")[0]
        destino = {"caminhos": [chave(por_chave[(para + resto).lower()])], "item": item, **extras}
        return destino if resto == caminho[len(de):] else {**destino, "doGrupo": True}
    return {"caminhos": []}


def origem_da_tag(minuscula, vindas, mudancas):
    if vindas:
        caminhos, destinos = [caminho for caminho, _ in vindas], [destino for _, destino in vindas]
        return {"caminhos": caminhos, **{campo: valor for campo, valor in destinos[0].items() if campo in ("item", "fonte")}}
    grupos = [(mudanca, item) for mudanca, item in mudancas if mudanca["para"] and minuscula.startswith(mudanca["para"].lower() + "/")]
    if not grupos:
        return {"caminhos": []}
    maior = max(len(mudanca["para"]) for mudanca, _ in grupos)
    proximos = [(mudanca, item) for mudanca, item in grupos if len(mudanca["para"]) == maior]
    return {"caminhos": sorted(mudanca["de"] for mudanca, _ in proximos), "item": proximos[0][1], "doGrupo": True}


def comparar_regras(anterior, atual):
    textos_do_codigo, codigo_do_texto = {}, {}
    for entrada in anterior:
        for regra in entrada["regras"]:
            textos_do_codigo.setdefault(regra["codigo"], []).append(corrido(regra["regra"]))
            codigo_do_texto.setdefault(corrido(regra["regra"]), regra["codigo"])
    for entrada in atual:
        for regra in entrada["regras"]:
            conteudo = corrido(regra["regra"])
            if conteudo in textos_do_codigo.get(regra["codigo"], []):
                continue
            regra["novidade"] = "alterada" if regra["codigo"] in textos_do_codigo else "nova"
            if conteudo in codigo_do_texto:
                regra["codigoAnterior"] = codigo_do_texto[conteudo]


def acrescentar_regras_previstas(entradas, regras, origens, posicao_da_linha, relatorio):
    publicadas = {corrido(regra["regra"]) for entrada in entradas for regra in entrada["regras"]}
    codigos = {regra["codigo"] for entrada in entradas for regra in entrada["regras"]}
    previstas = {entrada["tag"]: entrada for entrada in entradas if origens[chave(entrada)] == "indisponivel"}
    ainda_fora = [regra for regra in regras if regra["codigo"] not in codigos and corrido(regra["regra"]) not in publicadas]
    antes = {chave(entrada): len(entrada["regras"]) for entrada in entradas}
    _, sem_tag = distribuir_regras(ainda_fora, entradas, posicao_da_linha)
    so_no_anexo_vi = {}
    for entrada in entradas:
        for regra in entrada["regras"][antes[chave(entrada)]:]:
            citada = next((previstas[nome] for nome in re.findall(r"\w+", f"{entrada['tag']} {regra['regra']}") if nome in previstas), None)
            regra["situacao"] = citada["situacao"] if citada else "naoConfirmado"
            if citada and citada.get("item"):
                regra["item"] = citada["item"]
            so_no_anexo_vi.setdefault(regra["situacao"], []).append(f"{regra['codigo']} em {resumida(chave(entrada))}")
    relatorio["regrasSoNoAnexoVI"] = so_no_anexo_vi
    relatorio["regrasDoAnexoVISemTag"] = sem_tag


def marcar_itens_das_regras(entradas, itens, relatorio):
    item_do_codigo = {codigo: item["id"] for item in itens for codigo in item.get("regras", [])}
    sem_item = []
    for entrada in entradas:
        for regra in entrada["regras"]:
            item = regra.pop("item", None) or entrada.get("item") or item_do_codigo.get(regra["codigo"])
            if item and item != entrada.get("item"):
                regra["item"] = item
            if not item and regra.get("novidade"):
                sem_item.append(f"{regra['codigo']} em {resumida(chave(entrada))}")
    relatorio["regrasNovasOuAlteradasSemItem"] = sem_item


def desligar_regras(leiautes, desligadas):
    for registro in desligadas:
        for entrada in leiautes[registro["leiaute"]]:
            for regra in entrada["regras"]:
                if regra["codigo"] in registro["regras"]:
                    regra["desligadaEm"] = registro["desde"]
