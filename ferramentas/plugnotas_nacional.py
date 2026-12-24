"""Monta o lado do PlugNotas do de-para: que campo do JSON preenche cada tag da
DPS no leiaute 1.01 (nota sem versaoEsquema ou com RTC007) e no 1.02 (nota com
RTC009).

Não abre insumo interno: parte do que já foi lido deles
(leitura-dos-insumos.json), da conferência de notas (conferencia-notas.json) e
da documentação pública da API.

  1.01  a ligação de cada chave da lib com a tag segue a conferência de notas,
        o Mapping.json, a documentação da API e, por último, os nomes do
        componente
  1.02  herda as ligações do 1.01, na posição nova da tag, sem os campos que a
        API recusa com RTC009, e recebe os campos que a documentação liga à
        tag. Quando a documentação troca um grupo por outro, vale a mesma
        informação dentro do grupo novo (ligação por substituição). A leitura
        que era só apoio de um campo recusado sai junto com ele

Cada leiaute usa as próprias notas. Valor curto ou zerado que coincide só liga
um campo à tag sem outra ligação ou cujas ligações as notas contradizem, e a tag
que o leiaute descreve como concatenação de campos não é comparada com um só. O
atributo que a documentação diz ser definido pela API fica com o campo que
decide, nos dois leiautes.

Sem uma leitura da lib que conheça o RTC009, o 1.02 usa o que ela faz com
RTC007, porque a documentação da API diz que o RTC009 inclui todas as regras
dele."""

import json
import re

from documentacao_api import ancestrais, nomes_no_xml
from inconsistencias import listar_inconsistencias, saidas_das_tabelas, sem_acentos
from leitura_componente import PREFIXO_NFSE
from sondar_lib import CAMPO_DO_ESQUEMA, ESQUEMA_RTC007

DPS = PREFIXO_NFSE + "DPS/infDPS/"
GRUPOS = ("G", "CG", "Raiz")
ANCORAS_DA_DOCUMENTACAO = {
    "": DPS, "prestador": DPS + "prest/", "tomador": DPS + "toma/", "intermediario": DPS + "interm/",
    "servico[].ibscbs": DPS + "IBSCBS/",
}
MARCA_DO_CAMPO_DE_FORA = {"1.01": "soComRtc009", "1.02": "recusadoComRtc009"}
TAG_COMPOSTA = "concatenação de campos"
ABREVIACOES = (("codigo", "cod"), ("descricao", "desc"), ("numero", "num"), ("inscricao", "insc"))
PALAVRAS_GENERICAS = {
    "tipo", "tipos", "codigo", "valor", "valores", "numero", "descricao", "grupo", "informacoes", "informacao",
    "dados", "para", "que", "dos", "das", "com", "sem", "pelo", "pela", "outros", "outras", "campo", "servico",
    "servicos", "prestado", "sobre", "nota", "nfse", "dps", "identificacao", "indicador",
}


def chave(entrada):
    return entrada["caminho"] + entrada["tag"]


def eh_grupo(entrada):
    return entrada["elemento"] in GRUPOS


def tags_da_dps(entradas):
    return [entrada for entrada in entradas if "/DPS/" in chave(entrada)]


def folhas_da_dps(entradas):
    return [entrada for entrada in tags_da_dps(entradas) if not eh_grupo(entrada)]


def canonizador(entradas):
    minusculas = {chave(entrada).lower(): chave(entrada) for entrada in entradas}
    return lambda caminho: minusculas.get(caminho.lower())


def nos_da_documentacao(documentacao):
    return {**documentacao["grupos"], **documentacao["campos"]}


def sem_vez_no_leiaute(documentacao, leiaute):
    marca = MARCA_DO_CAMPO_DE_FORA[leiaute]
    marcados = {caminho for caminho, no in nos_da_documentacao(documentacao).items() if marca in no or "definidoPelaApi" in no}
    return lambda campo: campo in marcados or any(ancestral in marcados for ancestral in ancestrais(campo))


def montar_os_leiautes(leiautes, documentacao, leitura, conferencia_do_leiaute):
    contextos, blocos = {}, {}
    for leiaute, entradas in leiautes.items():
        contextos[leiaute] = preparar(leiaute, entradas, documentacao, leitura, blocos.get("1.01"))
        blocos[leiaute] = montar_leiaute(contextos[leiaute], conferencia_do_leiaute(contextos[leiaute]))
    marcar_mudancas(blocos, leiautes["1.02"], documentacao)
    return blocos, {leiaute: cobertura(blocos[leiaute], contextos[leiaute]) for leiaute in blocos}


def preparar(leiaute, entradas, documentacao, leitura, anterior=None):
    fora = sem_vez_no_leiaute(documentacao, leiaute)
    sondada = leitura["sondagem"].get(leiaute)
    sondagem = sem_os_campos(sondada or ramo_do_rtc007(leitura["sondagem"]["1.01"]), fora)
    pela_documentacao = ligar_pela_documentacao(documentacao, entradas, fora)
    contexto = {
        "leiaute": leiaute, "entradas": entradas, "documentacao": documentacao, "sondagem": sondagem, "fora": fora,
        "componente": leitura["componente"].get(leiaute, {}), "propostas": {}, "getRpsPorTag": {}, "herdadas": {},
        "comTagPropria": set(), "anterior": anterior,
    }
    propor_pelo_mapping(contexto, leitura.get("mapping", {}).get(leiaute, {}))
    propor_pelos_nomes(contexto, leitura["getRps"])
    propor_pela_documentacao(contexto, pela_documentacao)
    if anterior:
        propor_as_herdadas(contexto)
    return contexto


def campos_lidos(leitura):
    das_chaves = [dados for sondagem in leitura["sondagem"].values() for dados in sondagem.values()]
    da_lib = {parte["json"] for dados in das_chaves for parte in dados["origens"] + dados["tabelas"]}
    return da_lib | {campo for dados in leitura["getRps"] for campo in dados["json"]}


def sem_os_campos(sondagem, fora):
    filtrada = {}
    for nome, dados in sondagem.items():
        registro = {**dados, "origens": [o for o in dados["origens"] if not fora(o["json"])],
                    "tabelas": [t for t in dados["tabelas"] if not fora(t["json"])],
                    "exigeNumero": [campo for campo in dados["exigeNumero"] if not fora(campo)]}
        if registro["origens"] or registro["tabelas"] or registro["exigeNumero"]:
            filtrada[nome] = registro
    return filtrada


def do_esquema(condicao, tipo):
    return condicao["campo"] == CAMPO_DO_ESQUEMA and condicao["tipo"] == tipo


def ramo_do_rtc007(sondagem):
    return {nome: {**dados, "origens": campos_com_rtc007(dados["origens"]), "tabelas": tabelas_com_rtc007(dados["tabelas"])}
            for nome, dados in sondagem.items()}


def campos_com_rtc007(campos):
    return [{**campo, "condicoes": [c for c in campo.get("condicoes", []) if not do_esquema(c, "quando")]}
            for campo in campos if not any(do_esquema(c, "exceto") for c in campo.get("condicoes", []))]


def tabelas_com_rtc007(tabelas):
    return [{nome: valor for nome, valor in tabela.items() if nome != "esquema"}
            for tabela in tabelas if tabela.get("esquema", ESQUEMA_RTC007) == ESQUEMA_RTC007]


def ligar_pela_documentacao(documentacao, entradas, fora):
    por_nome = {}
    for entrada in tags_da_dps(entradas):
        por_nome.setdefault(entrada["tag"], []).append(entrada)
    grupos, ligacoes = dict(ANCORAS_DA_DOCUMENTACAO), atributos_definidos_pela_api(documentacao, por_nome)
    for caminho, no in sorted(nos_da_documentacao(documentacao).items(), key=lambda par: par[0].count(".")):
        if fora(caminho):
            continue
        no_grupo = caminho in documentacao["grupos"]
        achadas = []
        for nome, dentro_de in nomes_no_xml(no["descricao"]):
            candidatas = [chave(entrada) for entrada in por_nome.get(nome, []) if eh_grupo(entrada) == no_grupo
                          and (not dentro_de or entrada["caminho"].endswith(f"/{dentro_de}/"))]
            achada = dentro_do_grupo_ligado(caminho, candidatas, grupos)
            if achada:
                achadas.append(achada)
                if no_grupo:
                    grupos[caminho] = achada + "/"
        if not no_grupo and len(set(achadas)) == 1:
            ligacoes.setdefault(achadas[0], []).append(caminho)
    return ligacoes


def atributos_definidos_pela_api(documentacao, por_nome):
    definicoes = [no["definidoPelaApi"] for no in documentacao["campos"].values() if "definidoPelaApi" in no]
    return {chave(entrada): [definicao["conforme"]] for definicao in definicoes
            for entrada in por_nome.get(definicao["atributo"], []) if entrada["elemento"] == "A"}


def dentro_do_grupo_ligado(caminho, candidatas, grupos):
    for ancestral in [caminho, *ancestrais(caminho), ""]:
        dentro = [candidata for candidata in candidatas if ancestral in grupos and candidata.startswith(grupos[ancestral])]
        if dentro:
            return dentro[0] if len(dentro) == 1 else None
    return None


def nome_para_ponte(nome):
    normalizado = nome.split(".")[-1].lower()
    for longa, curta in ABREVIACOES:
        normalizado = normalizado.replace(longa, curta)
    return normalizado


def propor(contexto, tag, candidato, motivo):
    contexto["propostas"].setdefault(tag, {}).setdefault(candidato, set()).add(motivo)


def propor_pelo_mapping(contexto, elos):
    for tag, nomes in elos.items():
        for nome in nomes:
            if nome in contexto["sondagem"]:
                propor(contexto, tag, f"lib:{nome}", "mapping")


def guardar_do_getrps(contexto, tag, dados):
    da_tag = contexto["getRpsPorTag"].setdefault(tag, [])
    if dados not in da_tag:
        da_tag.append(dados)


def propor_pelos_nomes(contexto, getrps):
    lib_por_nome, getrps_por_nome = {}, {}
    for nome in contexto["sondagem"]:
        lib_por_nome.setdefault(nome_para_ponte(nome), []).append(nome)
    for dados in getrps:
        campos = [campo for campo in dados["json"] if not contexto["fora"](campo)]
        if campos:
            getrps_por_nome.setdefault(nome_para_ponte(dados["chave"]), []).append({**dados, "json": campos})
    for tag, item in contexto["componente"].items():
        for nome in map(nome_para_ponte, item["tx2"] + item["datasets"]):
            for da_lib in lib_por_nome.get(nome, []):
                propor(contexto, tag, f"lib:{da_lib}", "componente")
        for nome in map(nome_para_ponte, item["tx2"]):
            for dados in getrps_por_nome.get(nome, []):
                guardar_do_getrps(contexto, tag, dados)
                for campo in dados["json"]:
                    propor(contexto, tag, f"json:{campo}", "getRps")


def propor_pela_documentacao(contexto, ligacoes):
    leitoras = {}
    for nome, dados in contexto["sondagem"].items():
        for origem in dados["origens"]:
            leitoras.setdefault(origem["json"], []).append(nome)
    for tag, campos in ligacoes.items():
        for campo in campos:
            propor(contexto, tag, f"json:{campo}", "documentacao")
            if "soComRtc009" in contexto["documentacao"]["campos"][campo] and len(leitoras.get(campo, [])) == 1:
                propor(contexto, tag, f"lib:{leitoras[campo][0]}", "documentacao")


def posicoes_no_anterior(entrada, anterior):
    outro = entrada.get("outroLeiaute", {})
    caminhos = [] if outro.get("doGrupo") else outro.get("caminhos", [chave(entrada)])
    return [caminho for caminho in caminhos if caminho in anterior]


def com_o_apoio_que_ainda_vale(bloco, fora):
    principais = [origem for origem in bloco["origens"]
                  if not all(fora(parte["json"]) for parte in origem["campos"] + origem.get("tabelas", []))]
    return principais + bloco.get("apoio", {}).get("origens", []) if principais else []


def propor_as_herdadas(contexto):
    for entrada in folhas_da_dps(contexto["entradas"]):
        tag = chave(entrada)
        for posicao in posicoes_no_anterior(entrada, contexto["anterior"]):
            for origem in com_o_apoio_que_ainda_vale(contexto["anterior"][posicao], contexto["fora"]):
                campos = [campo["json"] for campo in origem["campos"] if not contexto["fora"](campo["json"])]
                if origem["fonte"] == "lib":
                    candidatos = [f"lib:{origem['chave']}"]
                else:
                    candidatos = [f"json:{campo}" for campo in campos]
                if origem["fonte"] == "getRps" and campos:
                    guardar_do_getrps(contexto, tag, {"chave": origem["chave"], "linha": origem["linha"], "marcas": origem["marcas"], "json": campos})
                for candidato in candidatos:
                    propor(contexto, tag, candidato, "getRps" if origem["fonte"] == "getRps" else "herdada")
                    contexto["herdadas"].setdefault(tag, {}).setdefault(candidato, origem["ligacao"])


def montar_leiaute(contexto, conferencia):
    blocos, das_notas = {}, conferencia.get("tags", {})
    contexto["comTagPropria"] = confirmadas_por_valor_proprio(das_notas)
    for entrada in folhas_da_dps(contexto["entradas"]):
        blocos[chave(entrada)] = bloco_da_tag(entrada, contexto, registro_comparavel(entrada, das_notas))
    manter_copia_direta_so_com_tag_unica(blocos)
    return blocos


def registro_comparavel(entrada, das_notas):
    registro = das_notas.get(chave(entrada), {})
    return {**registro, "ligacoes": {}} if TAG_COMPOSTA in entrada["descricao"] else registro


def marcar_mudancas(blocos, entradas, documentacao):
    vizinhos = {}
    for entrada in folhas_da_dps(entradas):
        posicoes, bloco = posicoes_no_anterior(entrada, blocos["1.01"]), blocos["1.02"][chave(entrada)]
        for posicao in posicoes:
            vizinhos.setdefault(posicao, []).append(bloco)
        marcas = []
        if any(muda_com_rtc007(blocos["1.01"][posicao]) for posicao in posicoes):
            marcas.append("RTC007")
        if retrato(bloco) != set().union(*(retrato(blocos["1.01"][posicao], com_rtc007=True) for posicao in posicoes)):
            marcas.append("RTC009")
        guardar_marcas(bloco, marcas, documentacao)
    fora = sem_vez_no_leiaute(documentacao, "1.02")
    for posicao, bloco in blocos["1.01"].items():
        marcas = ["RTC007"] if muda_com_rtc007(bloco) else []
        if any(map(fora, bloco["json"])) or any("RTC009" in outro.get("mudaCom", []) for outro in vizinhos.get(posicao, [])):
            marcas.append("RTC009")
        guardar_marcas(bloco, marcas, documentacao)


def guardar_marcas(bloco, marcas, documentacao):
    if any("valoresSoComRtc009" in documentacao["campos"].get(campo, {}) for campo in bloco["json"]) and "RTC009" not in marcas:
        marcas = [*marcas, "RTC009"]
    if marcas:
        bloco["mudaCom"] = marcas


def muda_com_rtc007(bloco):
    return any(c["campo"] == CAMPO_DO_ESQUEMA for origem in bloco["origens"] for campo in origem["campos"] for c in campo.get("condicoes", [])) \
        or any("esquema" in tabela for origem in bloco["origens"] for tabela in origem.get("tabelas", []))


def retrato(bloco, com_rtc007=False):
    linhas = set()
    for origem in bloco["origens"]:
        campos, tabelas = origem["campos"], origem.get("tabelas", [])
        if com_rtc007:
            campos, tabelas = campos_com_rtc007(campos), tabelas_com_rtc007(tabelas)
        linhas |= {(campo["json"], campo.get("modo", "")) for campo in campos}
        linhas |= {(tabela["json"], json.dumps(tabela["valores"], sort_keys=True)) for tabela in tabelas}
    return linhas


def cobertura(blocos, contexto):
    contagem = {"folhasDaDps": len(blocos)}
    for bloco in blocos.values():
        rotulos = [bloco["situacao"], *(f"mudaCom{esquema}" for esquema in bloco.get("mudaCom", []))]
        rotulos += [f"ligacaoPor{origem['ligacao'][0].upper()}{origem['ligacao'][1:]}" for origem in bloco["origens"][:1]]
        rotulos += ["comInconsistencia"] if "inconsistencias" in bloco else []
        for rotulo in rotulos:
            contagem[rotulo] = contagem.get(rotulo, 0) + 1
    usadas = {origem["chave"] for bloco in blocos.values() for origem in bloco["origens"] if origem["fonte"] == "lib"}
    return {**contagem, "chavesDaLibSemTag": sorted(set(contexto["sondagem"]) - usadas)}


def fichas(texto_bruto):
    partes = re.findall(r"[A-Z]+(?![a-z])|[A-Z]?[a-z]+", sem_acentos(texto_bruto))
    return {parte.lower() for parte in partes if len(parte) >= 3} - PALAVRAS_GENERICAS


def semelhanca(nome, entrada):
    alvo = fichas(entrada["tag"]) | fichas(entrada["titulo"])
    return sum(1 for ficha in fichas(nome) if any(ficha.startswith(outra) or outra.startswith(ficha) for outra in alvo))


def codigos_do_leiaute(entrada):
    codigos = entrada.get("valores") or re.findall(r"(?m)^\s*(\d{1,3})\s*[-–]\s*\S", entrada["descricao"])
    return {str(int(codigo)) for codigo in codigos if codigo.isdigit()}


def dentro_do_dominio(dados, codigos):
    saidas = saidas_das_tabelas(dados)
    if not codigos or not saidas:
        return True
    return all(saida.isdigit() and str(int(saida)) in codigos for saida in saidas)


def avaliacao(ligacoes, candidato):
    dados = ligacoes.get(candidato)
    return dados if dados and dados["ambos"] else None


def confirmada(dados):
    return dados is not None and dados["iguais"] == dados["ambos"]


def contradita(ligacoes, candidato):
    dados = avaliacao(ligacoes, candidato)
    return dados is not None and not confirmada(dados)


def confirmadas_por_valor_proprio(das_notas):
    return {candidato for registro in das_notas.values() for candidato in registro.get("ligacoes", {})
            if candidato.startswith("lib:") and confirmada(avaliacao(registro["ligacoes"], candidato)) and not registro["ligacoes"][candidato]["trivial"]}


def notas_da_avaliacao(dados):
    notas = {"comparadas": dados["ambos"], "iguais": dados["iguais"], "semTag": dados.get("semTag", 0)}
    if dados.get("semSinais"):
        notas["semSinais"] = dados["semSinais"]
    return notas


def dependencias(dados):
    return {o["json"] for o in dados["origens"]} | {t["json"] for t in dados["tabelas"]}


def nome_do_candidato(candidato):
    tipo, nome = candidato.split(":", 1)
    return nome if tipo == "lib" else ".".join(nome.split(".")[-2:])


def escolher_descobertas(candidatos, ligacoes, entrada, com_tag_propria=frozenset()):
    confirmados = [(c, ligacoes[c]) for c in candidatos if confirmada(avaliacao(ligacoes, c))]
    if not confirmados:
        return []
    pontos = {c: semelhanca(nome_do_candidato(c), entrada) for c, _ in confirmados}
    nao_triviais = [(c, d) for c, d in confirmados if not d["trivial"]]
    if nao_triviais:
        maximo = max(d["ambos"] for _, d in nao_triviais)
        melhores = [c for c, d in nao_triviais if d["ambos"] == maximo]
        if maximo >= 2:
            return melhores
        mais_parecido = max(pontos[c] for c in melhores)
        return [c for c in melhores if pontos[c] == mais_parecido and mais_parecido >= 1]
    pontuados = [(pontos[c], d["ambos"], c.startswith("lib:"), c) for c, d in confirmados
                 if pontos[c] >= 2 or (d["ambos"] >= 3 and pontos[c] >= 1)]
    escolhida = max(pontuados)[3] if pontuados else None
    return [escolhida] if escolhida and escolhida not in com_tag_propria else []


def descobrir_nas_notas(entrada, contexto, propostas, ligacoes, codigos):
    sondagem = contexto["sondagem"]
    confirmadas = [c for c in propostas if confirmada(avaliacao(ligacoes, c))]
    lidos_pela_lib = [dependencias(sondagem[c[4:]]) for c in confirmadas if c.startswith("lib:") and c[4:] in sondagem]
    campos_confirmados = {c[5:] for c in confirmadas if c.startswith("json:")}
    chaves = []
    for candidato in ligacoes:
        if candidato.startswith("lib:") and candidato[4:] in sondagem and confirmada(avaliacao(ligacoes, candidato)):
            lidos = dependencias(sondagem[candidato[4:]])
            mesma_leitura = lidos in lidos_pela_lib if lidos_pela_lib else lidos & campos_confirmados
            if mesma_leitura and dentro_do_dominio(sondagem[candidato[4:]], codigos):
                chaves.append(candidato[4:])
    if lidos_pela_lib or any(not ligacoes[c]["trivial"] for c in confirmadas):
        return chaves, []
    candidatos = [c for c in ligacoes if c not in propostas and (
        not contexto["fora"](c[5:]) if c.startswith("json:") else c[4:] in sondagem and dentro_do_dominio(sondagem[c[4:]], codigos))]
    escolhidos = escolher_descobertas(candidatos, ligacoes, entrada, contexto["comTagPropria"])
    if any(motivos != {"getRps"} and not contradita(ligacoes, proposta) for proposta, motivos in propostas.items()):
        escolhidos = [c for c in escolhidos if not ligacoes[c]["trivial"]]
    return chaves + [c[4:] for c in escolhidos if c.startswith("lib:")], [c[5:] for c in escolhidos if c.startswith("json:")]


def unica_chave_com_o_nome_da_tag(entrada, sondagem, codigos):
    por_nome = sorted(
        (semelhanca(nome, entrada), nome) for nome, dados in sondagem.items()
        if dados["tabelas"] and dentro_do_dominio(dados, codigos) and semelhanca(nome, entrada) >= 2)
    if por_nome and (len(por_nome) == 1 or por_nome[-1][0] > por_nome[-2][0]):
        return por_nome[-1][1]
    return None


def explica_todas_as_notas(dados, presente):
    return confirmada(dados) and not dados["trivial"] and dados["iguais"] == presente


def chaves_da_tag(entrada, contexto, propostas, registro_das_notas, codigos):
    ligacoes = registro_das_notas.get("ligacoes", {})
    herdadas = contexto["herdadas"].get(chave(entrada), {})
    da_lib = [c for c in propostas if c.startswith("lib:") and c[4:] in contexto["sondagem"]]
    com_elo = [c for c in da_lib if "mapping" in propostas[c]] or [c for c in da_lib if herdadas.get(c) == "mapping"]
    confirmadas = [c for c in da_lib if confirmada(avaliacao(ligacoes, c)) or herdadas.get(c) == "conferencia"]
    contradito = any(contradita(ligacoes, c) for c in com_elo)
    achadas, campos = [], []
    if not com_elo or contradito:
        achadas, campos = descobrir_nas_notas(entrada, contexto, propostas, ligacoes, codigos)
    if com_elo:
        propostas_da_lib = com_elo + confirmadas
    elif any(explica_todas_as_notas(avaliacao(ligacoes, c), registro_das_notas.get("presente", 0)) for c in confirmadas):
        propostas_da_lib = [c for c in da_lib if c in confirmadas or propostas[c] != {"componente"}]
    else:
        propostas_da_lib = da_lib
    return list(dict.fromkeys([c[4:] for c in propostas_da_lib] + achadas)), campos


def bloco_da_tag(entrada, contexto, registro_das_notas):
    tag, sondagem, documentacao = chave(entrada), contexto["sondagem"], contexto["documentacao"]
    propostas = contexto["propostas"].get(tag, {})
    herdadas = contexto["herdadas"].get(tag, {})
    ligacoes = registro_das_notas.get("ligacoes", {})
    codigos = codigos_do_leiaute(entrada)

    def completar(origem, candidato, padrao):
        motivos = propostas.get(candidato, set())
        direta = next((motivo for motivo in ("mapping", "documentacao") if motivo in motivos), None)
        if confirmada(avaliacao(ligacoes, candidato)):
            direta = "conferencia"
        origem["ligacao"] = direta or herdadas.get(candidato) or ("componente" if motivos else padrao)
        if not direta and candidato in herdadas:
            origem["herdadaDo"] = "1.01"
        dados = ligacoes.get(candidato)
        if dados and (dados["ambos"] or dados.get("semTag")):
            origem["notas"] = notas_da_avaliacao(dados)
        return origem

    def origem_da_lib(nome, padrao):
        dados = sondagem[nome]
        origem = {"fonte": "lib", "chave": nome, "linha": dados["linha"], "campos": dados["origens"], "tabelas": dados["tabelas"], "ligacao": ""}
        if dados["exigeNumero"]:
            origem["exigeNumero"] = dados["exigeNumero"]
        return completar(origem, f"lib:{nome}", padrao)

    def origem_do_json(campos, fonte, extra=None, padrao="componente"):
        avaliados = [(ligacoes.get(f"json:{c}") or {}, c) for c in campos if c != CAMPO_DO_ESQUEMA or len(campos) == 1]
        melhor = max(avaliados, key=lambda par: tuple(par[0].get(contagem, 0) for contagem in ("ambos", "iguais", "semTag")))[1]
        if fonte == "getRps":
            campos = [c for c in campos if c in documentacao["campos"]] or campos
        origem = {"fonte": fonte, **(extra or {}), "campos": [{"json": c} for c in campos], "ligacao": ""}
        return completar(origem, f"json:{melhor}", padrao)

    chaves, campos_das_notas = chaves_da_tag(entrada, contexto, propostas, registro_das_notas, codigos)
    origens = [origem_da_lib(nome, "conferencia") for nome in chaves]
    if not origens and codigos and not contexto["anterior"]:
        pelo_nome = unica_chave_com_o_nome_da_tag(entrada, sondagem, codigos)
        origens = [origem_da_lib(pelo_nome, "nome")] if pelo_nome else []

    def campos_propostos(motivo):
        return [c[5:] for c in propostas if c.startswith("json:") and motivo in propostas[c]]

    secundarias = [origem_do_json(dados["json"], "getRps", {campo: dados[campo] for campo in ("chave", "linha", "marcas")})
                   for dados in contexto["getRpsPorTag"].get(tag, [])]
    pela_documentacao = campos_propostos("documentacao")
    secundarias += [origem_do_json([campo], "json", padrao="documentacao") for campo in pela_documentacao]
    secundarias += [origem_do_json([campo], "json") for campo in campos_propostos("herdada") if campo not in pela_documentacao]
    secundarias += [origem_do_json([campo], "json", padrao="conferencia") for campo in campos_das_notas]
    apoio = []
    if origens:
        cobertos = set().union(*(dependencias(sondagem[o["chave"]]) for o in origens))
        apoio = [o for o in secundarias if not {c["json"] for c in o["campos"]} <= cobertos]
    else:
        origens = secundarias or trocadas_por_substituicao(entrada, contexto)
    return fechar_bloco(entrada, contexto, origens, apoio, registro_das_notas, codigos)


def trocadas_por_substituicao(entrada, contexto):
    if not contexto["anterior"]:
        return []
    campos = nos_da_documentacao(contexto["documentacao"])
    trocas = {}
    for posicao in posicoes_no_anterior(entrada, contexto["anterior"]):
        for campo in contexto["anterior"][posicao]["json"]:
            for substituto in mesma_informacao_no_substituto(campo, campos):
                trocas.setdefault(substituto, set()).add(campo)
    if len(trocas) != 1:
        return []
    (substituto, trocados), = trocas.items()
    return [{"fonte": "json", "campos": [{"json": substituto}], "ligacao": "substituicao", "trocaDe": sorted(trocados)}]


def mesma_informacao_no_substituto(campo, nos):
    recusados = [no for no in (campo, *ancestrais(campo)) if "recusadoComRtc009" in nos.get(no, {})]
    if not recusados:
        return []
    recusa = nos[recusados[0]]["recusadoComRtc009"]
    grupo = [no for no in recusados if nos[no]["recusadoComRtc009"] == recusa][-1]
    partes = campo[len(grupo):].lstrip("[].").split(".") if campo != grupo else [campo.rpartition(".")[2]]
    achados = []
    for substituto in recusa["substitutos"]:
        for corte in range(len(partes)):
            final = "." + ".".join(partes[corte:])
            iguais = [caminho for caminho, no in nos.items() if caminho.startswith((substituto + ".", substituto + "["))
                      and caminho.endswith(final) and no["tipo"] not in ("array", "object")]
            if iguais:
                achados += iguais if len(iguais) == 1 else []
                break
    return achados


def fechar_bloco(entrada, contexto, origens, apoio, registro_das_notas, codigos):
    do_componente = contexto["componente"].get(chave(entrada))
    bloco = {
        "situacao": situacao(origens, registro_das_notas.get("presente", 0), do_componente),
        "json": sorted({c["json"] for o in origens for c in o["campos"]} | {t["json"] for o in origens for t in o.get("tabelas", [])}),
        "jsonCopiaDireta": sorted({c["json"] for o in origens if o["fonte"] == "lib" for c in o["campos"] if c.get("modo") == "copia"}),
        "origens": origens,
    }
    if apoio or do_componente:
        bloco["apoio"] = {"origens": apoio, **(do_componente or {})}
    if bloco["situacao"] == "camposPrefeitura":
        bloco["campoPrefeitura"] = do_componente["datasets"][0]
    if contexto["anterior"]:
        completar_com_o_anterior(entrada, bloco, contexto["anterior"])
    inconsistencias = listar_inconsistencias(entrada, origens, apoio, contexto, codigos)
    if inconsistencias:
        bloco["inconsistencias"] = inconsistencias
    return bloco


def completar_com_o_anterior(entrada, bloco, anterior):
    mesma = anterior.get(chave(entrada))
    if not mesma:
        return
    if bloco["situacao"] == "semOrigem" and mesma["situacao"] in ("semCampoJson", "camposPrefeitura"):
        bloco["situacao"] = mesma["situacao"]
        if "campoPrefeitura" in mesma:
            bloco["campoPrefeitura"] = mesma["campoPrefeitura"]
    nomes = {campo: mesma["apoio"][campo] for campo in ("datasets", "tx2", "linhas") if campo in mesma.get("apoio", {})}
    if nomes and "datasets" not in bloco.get("apoio", {}):
        bloco["apoio"] = {**bloco.get("apoio", {"origens": []}), **nomes, "leiaute": "1.01"}


def situacao(origens, presente_nas_notas, do_componente):
    if origens:
        return "preenchida"
    if presente_nas_notas or (do_componente and do_componente["linhas"] and not do_componente["tx2"]):
        return "semCampoJson"
    if do_componente and not do_componente["linhas"]:
        return "camposPrefeitura"
    return "semOrigem"


def manter_copia_direta_so_com_tag_unica(blocos):
    uso = {}
    for bloco in blocos.values():
        for campo in bloco["jsonCopiaDireta"]:
            uso[campo] = uso.get(campo, 0) + 1
    for bloco in blocos.values():
        bloco["jsonCopiaDireta"] = [campo for campo in bloco["jsonCopiaDireta"] if uso[campo] == 1]
