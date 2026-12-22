"""Confere o JSON gerado contra as planilhas, lendo-as por outro caminho de
código (mapa de mesclagens em vez de grade preenchida)."""
import hashlib
import json
import re
import sys
import zipfile
from pathlib import Path
import openpyxl

sys.stdout.reconfigure(encoding="utf-8")

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ / "ferramentas"))

from leitura_xsd import ler_xsd

BASE = RAIZ / "fontes" / "nacional"
falhas = 0

def conferir(titulo, condicao, extra=""):
    global falhas
    print(f"  {'ok  ' if condicao else 'FALHA'} {titulo} {'' if condicao else extra}")
    if not condicao:
        falhas += 1

def mapa_de_mesclagens(aba):
    ancora = {}
    for faixa in aba.merged_cells.ranges:
        for linha in range(faixa.min_row, faixa.max_row + 1):
            for coluna in range(faixa.min_col, faixa.max_col + 1):
                ancora[(linha, coluna)] = (faixa.min_row, faixa.min_col)
    return lambda linha, coluna: aba.cell(*ancora.get((linha, coluna), (linha, coluna))).value

def limpo(valor):
    return re.sub(r"\s+", " ", str(valor or "").replace("\xa0", " ")).strip()

print("\n== manifesto das fontes ==")
manifesto = json.loads((BASE / "fontes.json").read_text(encoding="utf-8"))
registros = manifesto["arquivos"]
na_pasta = {arquivo.name for arquivo in BASE.iterdir()} - {"fontes.json"}
no_manifesto = {registro["arquivo"] for registro in registros} | set(manifesto.get("emSubstituicao", []))
conferir("todo arquivo da pasta está no manifesto e todo arquivo do manifesto está na pasta", na_pasta == no_manifesto,
         str(sorted(na_pasta ^ no_manifesto)))
conferir("um arquivo por papel e um papel por arquivo", len({r["papel"] for r in registros}) == len({r["arquivo"] for r in registros}) == len(registros))
divergentes = [r["arquivo"] for r in registros if (BASE / r["arquivo"]).exists()
               and hashlib.sha256((BASE / r["arquivo"]).read_bytes()).hexdigest() != r["sha256"]]
conferir("SHA-256 de cada arquivo igual ao do manifesto", not divergentes, str(divergentes))
ORIGENS_OFICIAIS = ("https://www.gov.br/nfse/", "https://dfe-portal.svrs.rs.gov.br/")
conferir("todo arquivo vem de página oficial", all(r["url"].startswith(ORIGENS_OFICIAIS) for r in registros))
DATA = re.compile(r"20\d{2}-\d{2}-\d{2}")
conferir("todo arquivo com a data em que foi baixado e a de publicação, quando o Portal informa",
         all(DATA.fullmatch(r["baixadoEm"]) and (not r["publicadoEm"] or DATA.fullmatch(r["publicadoEm"])) for r in registros))
compactados = [r["arquivo"] for r in registros if r["arquivo"].endswith(".zip")]
fora_do_xsd = [nome for arquivo in compactados for nome in zipfile.ZipFile(BASE / arquivo).namelist() if not nome.endswith(("/", ".xsd"))]
conferir("arquivos compactados só com esquemas XSD", len(compactados) == 3 and not fora_do_xsd, str(fora_do_xsd))

print("\n== catálogo de situação e manifesto ==")
situacao = json.loads((RAIZ / "definicoes" / "situacao-nt009.json").read_text(encoding="utf-8"))
por_papel = {registro["papel"]: registro for registro in registros}
citados = {papel: fonte for papel, fonte in situacao["fontes"].items() if papel in por_papel}
conferir("o catálogo cita os XSD, o Anexo I, a nota técnica e os anexos VI e VII do manifesto",
         {"xsd-1.01", "xsd-1.02", "anexo-i-1.01", "anexo-i-1.02", "nota-tecnica", "anexo-vi", "anexo-vii"} <= set(citados), str(sorted(citados)))
desatualizados = [papel for papel, fonte in citados.items()
                  if fonte["url"] != por_papel[papel]["url"].removesuffix("/@@download/file") or fonte["atualizadaEm"] != por_papel[papel]["publicadoEm"]]
conferir("endereço e data das fontes do catálogo iguais aos do manifesto", not desatualizados, str(desatualizados))

print("\n== catálogo de situação e XSD ==")
esquemas = {papel: ler_xsd(BASE / por_papel[papel]["arquivo"]) for papel in ("xsd-1.01", "xsd-1.02", "xsd-restrita")}
caminhos = {papel: {(tag["caminho"] + tag["tag"]).lower() for tag in esquema["tags"]} for papel, esquema in esquemas.items()}
conferir("cada zip na versão do papel", [esquema["versao"] for esquema in esquemas.values()] == ["1.01", "1.02", "1.02"])
conferir("a ordem do XSD não repete caminho", all(len(caminhos[papel]) == len(esquema["tags"]) for papel, esquema in esquemas.items()))
aceitos = caminhos["xsd-1.02"] | caminhos["xsd-restrita"]
leiaute_do_anexo_vi = openpyxl.load_workbook(BASE / por_papel["anexo-vi"]["arquivo"], data_only=True)["LEIAUTE DPS_NFS-e - RT"]
valor_do_anexo_vi = mapa_de_mesclagens(leiaute_do_anexo_vi)
previstos = {(limpo(valor_do_anexo_vi(linha, 2)).replace(" ", "").rstrip("/") + "/" + limpo(valor_do_anexo_vi(linha, 3))).lower()
             for linha in range(2, leiaute_do_anexo_vi.max_row + 1)}
nomes_de_tag = {caminho.rsplit("/", 1)[-1] for caminho in aceitos}


def existe(tag, conjunto):
    return tag.rstrip("/").lower() in conjunto if "/" in tag else tag.lower() in nomes_de_tag


fora = [f"{item['id']}: {tag}" for item in situacao["itens"] for tag in item["tags"]
        if not existe(tag, previstos if item["situacao"] == "indisponivel" else aceitos)]
conferir("toda tag de item liberado existe no XSD, e a de item não liberado, no anexo VI", not fora, str(fora))
adiantadas = [f"{item['id']}: {tag}" for item in situacao["itens"] if item["situacao"] == "indisponivel" for tag in item["tags"] if existe(tag, aceitos)]
conferir("nenhuma tag de item não liberado está no XSD", not adiantadas, str(adiantadas))
mudancas = [(item["id"], mudanca) for item in situacao["itens"] for mudanca in item.get("mudancas", [])]
sem_origem = [f"{item}: {mudanca['de']}" for item, mudanca in mudancas if not existe(mudanca["de"], caminhos["xsd-1.01"])]
conferir("toda mudança sai de uma tag do XSD 1.01", not sem_origem, str(sem_origem))
sem_destino = [f"{item}: {mudanca['para']}" for item, mudanca in mudancas if mudanca["para"] and not existe(mudanca["para"], caminhos["xsd-1.02"])]
conferir("toda mudança chega a uma tag do XSD 1.02", not sem_destino, str(sem_destino))
ficaram = [f"{item}: {mudanca['de']}" for item, mudanca in mudancas if not mudanca["para"] and existe(mudanca["de"], caminhos["xsd-1.02"])]
conferir("tag que saiu do leiaute não está no XSD 1.02", not ficaram, str(ficaram))

print("\n== leiautes 1.01 e 1.02 ==")


def aba_do_livro(livro, inicio):
    return next(aba for aba in livro.worksheets if aba.title.startswith(inicio))


def coluna_do_titulo(aba, titulo):
    return next(celula.column for linha in aba.iter_rows(max_row=10) for celula in linha if limpo(celula.value).upper() == titulo)


def sem_traco(valor):
    return "" if limpo(valor) == "-" else limpo(valor)


def descricoes_da_planilha(livro):
    aba = aba_do_livro(livro, "LEIAUTE DPS_NFS-e")
    ler, coluna = mapa_de_mesclagens(aba), coluna_do_titulo(aba, "DESCRIÇÃO")
    return {limpo(ler(linha, 2)).replace(" ", "").rstrip("/").lower() + "/" + limpo(ler(linha, 3)).lower(): sem_traco(ler(linha, coluna))
            for linha in range(2, aba.max_row + 1) if limpo(ler(linha, 3))}


def regras_da_planilha(livro):
    aba = aba_do_livro(livro, "RN DPS_NFS-e")
    ler, codigo, regra = mapa_de_mesclagens(aba), coluna_do_titulo(aba, "CÓD. ERRO"), coluna_do_titulo(aba, "REGRAS DE NEGÓCIO")
    primeira = next(celula.row for linha in aba.iter_rows(max_row=10) for celula in linha if limpo(celula.value).upper() == "CÓD. ERRO") + 1
    lidas = {(sem_traco(ler(linha, codigo)), sem_traco(ler(linha, regra))) for linha in range(primeira, aba.max_row + 1)}
    return {par for par in lidas if par[1]}


def palavras_em_ordem(trecho, completo):
    restantes = iter(re.findall(r"\w+", completo.lower()))
    return all(palavra in restantes for palavra in re.findall(r"\w+", trecho.lower()))


anexo_vi = openpyxl.load_workbook(BASE / por_papel["anexo-vi"]["arquivo"], data_only=True)
regras_do_anexo_vi = regras_da_planilha(anexo_vi)
leiautes = {}
for versao in ("1.01", "1.02"):
    leiaute = json.loads((RAIZ / "definicoes" / f"nacional-{versao.replace('.', '')}.json").read_text(encoding="utf-8"))
    entradas = leiautes[versao] = leiaute["entradas"]
    do_xsd = [(tag["caminho"] + tag["tag"], tag["ocorrencia"]) for tag in esquemas[f"xsd-{versao}"]["tags"]]
    publicadas = [(e["caminho"] + e["tag"], e["ocorrencia"]) for e in entradas if (e["caminho"] + e["tag"]).lower() in caminhos[f"xsd-{versao}"]]
    conferir(f"{versao}: tags, ordem e ocorrência do XSD", publicadas == do_xsd, f"{len(publicadas)} x {len(do_xsd)}")
    conferir(f"{versao}: fontes no catálogo de situação", set(leiaute["fontes"]) <= set(situacao["fontes"]), str(leiaute["fontes"]))
    anexo_i = openpyxl.load_workbook(BASE / por_papel[f"anexo-i-{versao}"]["arquivo"], data_only=True)
    descricoes = descricoes_da_planilha(anexo_i)
    outras = [e["caminho"] + e["tag"] for e in entradas
              if e["caminho"] and not palavras_em_ordem(e["descricao"], descricoes.get((e["caminho"] + e["tag"]).lower(), e["descricao"]))]
    iguais = [e for e in entradas if limpo(e["descricao"]) == descricoes.get((e["caminho"] + e["tag"]).lower())]
    conferir(f"{versao}: descrição da planilha em toda tag com o mesmo caminho, sem o que está tachado",
             not outras and len(iguais) > 0.95 * len(do_xsd), f"{len(iguais)} iguais; {outras[:5]}")
    da_planilha = regras_da_planilha(anexo_i)
    no_json = {(r["codigo"], limpo(r["regra"])) for e in entradas for r in e["regras"] if "situacao" not in r}
    conferir(f"{versao}: as mesmas regras do Anexo I, sem faltar nem sobrar", no_json == da_planilha,
             f"faltam {sorted(da_planilha - no_json)[:3]}, sobram {sorted(no_json - da_planilha)[:3]}")

fora_do_xsd = [e for e in leiautes["1.02"] if (e["caminho"] + e["tag"]).lower() not in aceitos]
conferir("tag fora dos XSD vem do anexo VI e está como ainda não disponível",
         fora_do_xsd and all((e["caminho"] + e["tag"]).lower() in previstos and e["situacao"] == "indisponivel" for e in fora_do_xsd))
codigos_do_anexo_i = {r["codigo"] for e in leiautes["1.02"] for r in e["regras"] if "situacao" not in r}
so_no_anexo_vi = [r for e in leiautes["1.02"] for r in e["regras"] if "situacao" in r]
inventadas = [r["codigo"] for r in so_no_anexo_vi
              if not any(r["codigo"] == codigo and palavras_em_ordem(r["regra"], regra) for codigo, regra in regras_do_anexo_vi)]
conferir("regra prevista vem do anexo VI e não repete código do Anexo I",
         so_no_anexo_vi and not inventadas and not codigos_do_anexo_i & {r["codigo"] for r in so_no_anexo_vi}, str(inventadas))
sem_regra = [f"{item['id']}: {codigo}" for item in situacao["itens"] for codigo in item.get("regras", []) if codigo not in codigos_do_anexo_i]
conferir("todo código citado no catálogo existe no Anexo I 1.02", not sem_regra, str(sem_regra))
for desligadas in situacao["regrasDesligadas"]:
    marcadas = {r["codigo"] for e in leiautes[desligadas["leiaute"]] for r in e["regras"] if r.get("desligadaEm") == desligadas["desde"]}
    conferir(f"regras desligadas do {desligadas['leiaute']} marcadas com a data", marcadas == set(desligadas["regras"]), str(sorted(marcadas)))

print("\n== lado do PlugNotas nos dois leiautes ==")
plugnotas = json.loads((RAIZ / "definicoes" / "plugnotas-nacional.json").read_text(encoding="utf-8"))
leitura = json.loads((RAIZ / "ferramentas" / "leitura-dos-insumos.json").read_text(encoding="utf-8"))
conferencia = json.loads((RAIZ / "ferramentas" / "conferencia-notas.json").read_text(encoding="utf-8"))["leiautes"]
documentados = plugnotas["campos"]
marcados = {marca: {campo for campo, info in {**plugnotas["grupos"], **documentados}.items() if marca in info}
            for marca in ("soComRtc009", "recusadoComRtc009")}


def dentro_de_marcado(campo, marca):
    return any(campo == marcado or campo.startswith((marcado + ".", marcado + "[")) for marcado in marcados[marca])


def todos_os_textos(conteudo):
    if isinstance(conteudo, dict):
        return [texto for par in conteudo.items() for parte in par for texto in todos_os_textos(parte)]
    if isinstance(conteudo, list):
        return [texto for item in conteudo for texto in todos_os_textos(item)]
    return [conteudo] if isinstance(conteudo, str) else []


lidos_dos_insumos = {parte["json"] for chaves in leitura["sondagem"].values() for dados in chaves.values() for parte in dados["origens"] + dados["tabelas"]}
lidos_dos_insumos |= {campo for dados in leitura["getRps"] for campo in dados["json"]}
for leiaute, marca_de_fora in (("1.01", "soComRtc009"), ("1.02", "recusadoComRtc009")):
    blocos = plugnotas["leiautes"][leiaute]
    folhas = {e["caminho"] + e["tag"] for e in leiautes[leiaute]
              if "/DPS/" in e["caminho"] + e["tag"] and e["elemento"] not in ("G", "CG")}
    conferir(f"{leiaute}: um bloco para cada folha da DPS", set(blocos) == folhas, str(sorted(set(blocos) ^ folhas)[:5]))
    campos = {campo for bloco in blocos.values() for campo in bloco["json"]}
    conferir(f"{leiaute}: todo campo está na documentação ou foi lido dos insumos", campos <= set(documentados) | lidos_dos_insumos,
             str(sorted(campos - set(documentados) - lidos_dos_insumos)[:5]))
    fora_de_vez = sorted(campo for campo in campos if dentro_de_marcado(campo, marca_de_fora))
    conferir(f"{leiaute}: nenhum campo com a marca {marca_de_fora}", not fora_de_vez, str(fora_de_vez[:5]))
    origens = [origem for bloco in blocos.values() for origem in bloco["origens"] + bloco.get("apoio", {}).get("origens", [])]
    conferir(f"{leiaute}: toda origem diz de onde veio a ligação",
             all(o["ligacao"] in ("conferencia", "documentacao", "componente", "nome", "substituicao") for o in origens))
    conferir(f"{leiaute}: origem da lib e do getRps com arquivo e linha",
             all(re.fullmatch(r"[\w./-]+\.js:\d+", o["linha"]) for o in origens if o["fonte"] != "json"))
    conferir(f"{leiaute}: ligação por nota só com valor igual em todas as notas comparadas",
             all(o["notas"]["comparadas"] == o["notas"]["iguais"] > 0 for o in origens if o["ligacao"] == "conferencia" and "notas" in o))
    conferir(f"{leiaute}: situação preenchida só com campo", all((bloco["situacao"] == "preenchida") == bool(bloco["origens"]) for bloco in blocos.values()))
    conferir(f"{leiaute}: inconsistência com texto e fontes",
             all(i["texto"] and i["fontes"] for bloco in blocos.values() for i in bloco.get("inconsistencias", [])))
    condicionados = {campo["json"] for origem in origens for campo in origem["campos"]
                     for condicao in campo.get("condicoes", []) if condicao["campo"] == "versaoEsquema"}
    conferir(f"{leiaute}: condição de versaoEsquema só no 1.01", leiaute == "1.01" or not condicionados, str(sorted(condicionados)[:5]))
conferir("ligação que vem do 1.01 aparece só no 1.02",
         not any("herdadaDo" in origem for bloco in plugnotas["leiautes"]["1.01"].values() for origem in bloco["origens"]))
conferir("troca de campo só com campo recusado, e por campo aceito com RTC009",
         all(all(dentro_de_marcado(campo, "recusadoComRtc009") for campo in origem["trocaDe"]) and dentro_de_marcado(origem["campos"][0]["json"], "soComRtc009")
             for bloco in plugnotas["leiautes"]["1.02"].values() for origem in bloco["origens"] if origem["ligacao"] == "substituicao"))
itens_da_nota = {item["item"] for item in situacao["itens"]}
citados = {info[marca]["item"] for info in {**plugnotas["grupos"], **documentados}.values() for marca in ("naoAceito", "liberado") if marca in info}
conferir("itens da NT 009 citados na documentação da API estão no catálogo", citados and citados <= itens_da_nota, str(sorted(citados - itens_da_nota)))
conferir("fontes do de-para iguais às dos arquivos de que ele saiu",
         plugnotas["fontes"]["insumosLidosEm"] == leitura["geradoEm"][:10] and plugnotas["fontes"]["libSondadaComRtc009"] == ("1.02" in leitura["sondagem"])
         and {l: (f["pares"], f["data"]) for l, f in plugnotas["fontes"]["conferencia"].items()} == {l: (c["pares"], c["geradoEm"][:10]) for l, c in conferencia.items()})

TEXTO_DE_CODIGO = re.compile(r"=>|;|\{|\}|\(\)|\brequire\(|\bfunction\b|module\.exports|SetarCampo|CampoTecno|formatRounding\(")
suspeitos = [texto for texto in todos_os_textos(leitura) if len(texto) > 120 or TEXTO_DE_CODIGO.search(texto)]
suspeitos += [texto for bloco in (b for blocos in plugnotas["leiautes"].values() for b in blocos.values()) for texto in todos_os_textos(bloco["origens"])
              if len(texto) > 120 or TEXTO_DE_CODIGO.search(texto)]
conferir("leitura dos insumos e lado do PlugNotas sem trecho de código", not suspeitos, str(suspeitos[:3]))
FORMA_DA_LIGACAO = {"ambos": int, "iguais": int, "semSinais": int, "semTag": int, "trivial": bool}
fora_da_forma = [tag for c in conferencia.values() for tag, dados in c["tags"].items()
                 if set(dados) != {"presente", "ligacoes"} or any({nome: type(valor) for nome, valor in ligacao.items()} != FORMA_DA_LIGACAO
                                                                 for ligacao in dados["ligacoes"].values())]
conferir("conferência de notas só com nomes e contagens", not fora_da_forma
         and all(set(c) == {"geradoEm", "pares", "verAplic", "errosDaLib", "caminhosSemTag", "tags"} for c in conferencia.values()), str(fora_da_forma[:3]))

ibscbs = json.load(open(RAIZ / "definicoes" / "ibscbs.json", encoding="utf-8"))
de_para = json.load(open(RAIZ / "definicoes" / "de-para-nacional.json", encoding="utf-8"))

print("\n== anexo VIII, correlação ==")
livro_da_correlacao = openpyxl.load_workbook(BASE / por_papel["anexo-viii"]["arquivo"], data_only=True)
aba = aba_do_livro(livro_da_correlacao, "tabela geral")
ler = mapa_de_mesclagens(aba)
COLUNAS_DA_CORRELACAO = ["ITEM LC 116", "NBS", "COD_ATIV_SN", "INDOP", "LOCAL INCIDÊNCIA IBS", "CCLASSTRIB"]
item_, nbs_, atividade_, indop_, local_, classificacao_ = (coluna_do_titulo(aba, titulo) for titulo in COLUNAS_DA_CORRELACAO)


def com_seis_digitos(valor):
    numero = limpo(valor).split(".")[0]
    return numero.zfill(6) if numero.isdigit() else limpo(valor)


esperadas = {(limpo(ler(linha, item_)), limpo(ler(linha, nbs_)), limpo(ler(linha, atividade_)), com_seis_digitos(ler(linha, indop_)),
              limpo(ler(linha, local_)), com_seis_digitos(ler(linha, classificacao_)))
             for linha in range(2, aba.max_row + 1) if limpo(ler(linha, item_)) or limpo(ler(linha, nbs_))}
geradas = {(*r[:4], limpo(ibscbs["locais"][r[4]]) if r[4] >= 0 else "", r[5]) for r in ibscbs["relacoes"]}
conferir("mesmo conjunto de relações", esperadas == geradas, f"faltam {len(esperadas - geradas)}, sobram {len(geradas - esperadas)}")
conferir("nenhuma relação repetida", len(geradas) == len(ibscbs["relacoes"]), f"{len(geradas)} x {len(ibscbs['relacoes'])}")
amostra = {r[5] for r in esperadas if r[0] == "01.01" and r[1] == "1.1502.90.00"}
conferir("NBS mesclado recebe as três classificações", amostra == {"000001", "200043", "200044"}, str(amostra))
for tabela, codigo_, nome_ in (("itens", item_, "DESCRIÇÃO ITEM"), ("nbs", nbs_, "DESCRIÇÃO NBS"), ("atividadesSN", atividade_, "DESCRIÇÃO ATIV_SN")):
    nomes, coluna = {}, coluna_do_titulo(aba, nome_)
    for linha in range(2, aba.max_row + 1):
        codigo = limpo(ler(linha, codigo_))
        if codigo and limpo(ler(linha, coluna)):
            nomes.setdefault(codigo, set()).add(limpo(ler(linha, coluna)))
    conferir(f"{tabela}: todos os códigos, com nome que está na planilha", set(nomes) == set(ibscbs[tabela])
             and all(limpo(nome) in nomes[codigo] for codigo, nome in ibscbs[tabela].items()))
codigos_da_regra = {limpo(valor) for linha in aba_do_livro(livro_da_correlacao, "REGRA").iter_rows(values_only=True) for valor in linha
                    if re.fullmatch(r"\d{6}", limpo(valor))}
conferir("regra das operações não onerosas com os mesmos códigos",
         codigos_da_regra == {valor for linha in ibscbs["regraDosIndOp"]["linhas"] for valor in linha if re.fullmatch(r"\d{6}", valor)})
conferir("aviso do Portal sobre o anexo VIII no catálogo", "trabalho inicial" in situacao["fontes"]["anexo-viii"]["aviso"])

print("\n== CST e cClassTrib ==")
tabela_oficial = json.loads((BASE / por_papel["cst-cclasstrib"]["arquivo"]).read_text(encoding="utf-8"))
conferir("mesmos CST, com o nome e o indicador de tributação da tabela oficial",
         {cst: (registro["nome"], registro["exigeGrupo"]) for cst, registro in ibscbs["cst"].items()}
         == {registro["Cst"]: (registro["NomeCst"], registro["IndExigeTrib"]) for registro in tabela_oficial})
oficiais = {registro["CodClassTrib"]: registro for cst in tabela_oficial for registro in cst["ClassificacoesTributarias"]}
diferentes = [codigo for codigo in set(oficiais) | set(ibscbs["cClassTrib"]) if codigo not in oficiais or codigo not in ibscbs["cClassTrib"] or [
    ibscbs["cClassTrib"][codigo][campo] for campo in ("nome", "nfse", "desde")] + [
    ibscbs["cClassTrib"][codigo].get(campo) or 0 for campo in ("ate", "reducaoIbs", "reducaoCbs")] != [
    oficiais[codigo]["NomeClassTrib"], oficiais[codigo]["IndNfse"], oficiais[codigo]["DthIniVig"][:10],
    (oficiais[codigo]["DthFimVig"] or "")[:10] or 0, oficiais[codigo]["PercRedIbs"], oficiais[codigo]["PercRedCbs"]]]
conferir("mesmos cClassTrib, com nome, marca de NFS-e, vigência e reduções", not diferentes, ", ".join(sorted(diferentes)[:5]))
conferir("cClassTrib do anexo VIII todos na tabela oficial", {r[5] for r in esperadas if r[5]} <= set(oficiais))
conferir("CST que a NT 009 cita sem gIBSCBS no item 2.16 não exigem o grupo", not any(ibscbs["cst"][cst]["exigeGrupo"] for cst in ("400", "410", "820")))

print("\n== anexo VII, indOp ==")


def linhas_por_codigo(papel, inicio_da_aba):
    aba = aba_do_livro(openpyxl.load_workbook(BASE / por_papel[papel]["arquivo"], data_only=True), inicio_da_aba)
    ler, coluna = mapa_de_mesclagens(aba), coluna_do_titulo(aba, "CÓDIGO INDOP")
    linhas = {}
    for linha in range(1, aba.max_row + 1):
        codigo = limpo(ler(linha, coluna)).split(".")[0]
        if codigo.isdigit():
            linhas[codigo.zfill(6)] = [limpo(ler(linha, posicao)) for posicao in range(1, aba.max_column + 1)]
    return linhas


na_tabela, na_anterior = linhas_por_codigo("anexo-vii", "cIndOp"), linhas_por_codigo("anexo-vii-anterior", "cIndOp")
no_anexo_c, na_troca = linhas_por_codigo("anexo-c", "IndOp"), linhas_por_codigo("anexo-i-1.02", "CÓDIGO_INDICADOR")
publicados, fora_da_tabela = ibscbs["indOp"], ibscbs["indOpForaDaTabela"]
CAMPOS_DO_INDOP = ["tipoOperacao", "caracteristica", "local", "dispositivoLegal", "observacao", "indNFe", "indNFSe", "indNFSeVia", "localIncidencia"]
conferir("os mesmos códigos do anexo VII", set(na_tabela) == set(publicados), str(sorted(set(na_tabela) ^ set(publicados))))
outros = [codigo for codigo, linha in na_tabela.items() if [limpo(publicados[codigo][campo]) for campo in CAMPOS_DO_INDOP] != ["" if v == "-" else v for v in linha[1:]]]
conferir("todas as colunas iguais às da planilha", not outros, str(outros))
conferir("código novo é o que não está na versão anterior", {c for c, i in publicados.items() if i.get("novo")} == set(na_tabela) - set(na_anterior))
mudaram = {codigo for codigo in set(na_tabela) & set(na_anterior)
           if [v.lower() for v in na_tabela[codigo][1:8]] != [v.lower() for v in na_anterior[codigo][1:8]]}
conferir("código que mudou é o que tem célula diferente", mudaram == {c for c, i in publicados.items() if i.get("antes")},
         str(sorted(mudaram ^ {c for c, i in publicados.items() if i.get("antes")})))
conferir("presença no Anexo C", {c for c, i in {**publicados, **fora_da_tabela}.items() if i["noAnexoC"]} == set(no_anexo_c))
marcas = {("V", "V"): "mantido", ("X", "V"): "entra", ("V", "X"): "sai"}
conferir("marcas de antes e de depois da troca, do Anexo I",
         {c: marcas[tuple(v for v in linha if v in ("V", "X"))[:2]] for c, linha in na_troca.items()}
         == {c: i["noAnexoI"] for c, i in {**publicados, **fora_da_tabela}.items() if "noAnexoI" in i})
conferir("código fora da tabela não está no anexo VII", fora_da_tabela and not set(fora_da_tabela) & set(na_tabela))
conferir("fontes das tabelas no catálogo de situação", set(ibscbs["fontes"].values()) <= set(situacao["fontes"]))

print("\n== anexo VI, leiaute e regras ==")
livro = openpyxl.load_workbook(BASE / "anexovi-leiautesrn_rtc_ibscbs-v1-04-00-2013-nt009.xlsx")
aba = livro["LEIAUTE DPS_NFS-e - RT"]
ler = mapa_de_mesclagens(aba)
por_chave = {e["caminho"] + e["tag"]: e for e in de_para["entradas"]}
linhas_com_campo = 0
divergentes = []
for linha in range(2, aba.max_row + 1):
    campo = limpo(ler(linha, 3))
    if not campo or campo == "-":
        continue
    linhas_com_campo += 1
    chave = limpo(ler(linha, 2)).replace(" ", "")
    chave = (chave if chave.endswith("/") else chave + "/") + campo
    entrada = por_chave.get(chave)
    descricao = limpo(ler(linha, 8))
    if entrada is None or limpo(entrada["descricao"]) != ("" if descricao == "-" else descricao):
        divergentes.append(chave)
conferir("todas as tags do leiaute presentes com a descrição da planilha", not divergentes, str(divergentes[:5]))
conferir("mesma quantidade de tags", linhas_com_campo == len(de_para["entradas"]), f"{linhas_com_campo} x {len(de_para['entradas'])}")

aba = livro["RN DPS_NFS-e"]
ler = mapa_de_mesclagens(aba)
regras_planilha = set()
caminho = campo = ""
for linha in range(4, aba.max_row + 1):
    if limpo(ler(linha, 2)) not in ("", "-") or limpo(ler(linha, 3)) not in ("", "-"):
        caminho, campo = limpo(ler(linha, 2)).replace(" ", ""), limpo(ler(linha, 3))
    texto = limpo(ler(linha, 4))
    if texto in ("", "-") or not campo:
        continue
    codigo = limpo(ler(linha, 8))
    regras_planilha.add((codigo if codigo != "-" else "", texto))
regras_json = {(r["codigo"], limpo(r["regra"])) for e in de_para["entradas"] for r in e["regras"]}
conferir("todas as regras da planilha estão no de-para", regras_planilha <= regras_json,
         f"faltam {len(regras_planilha - regras_json)}")
conferir("nenhuma regra inventada", regras_json <= regras_planilha, f"sobram {len(regras_json - regras_planilha)}")

print("\n== anexo VI 1.03 e NT 009, leiaute anterior ==")
livro = openpyxl.load_workbook(BASE / "anexovi-leiautesrn_rtc_ibscbs-v1-03-00-2013-nt007.xlsx")
aba = next(livro[nome] for nome in livro.sheetnames if nome.startswith("LEIAUTE DPS_NFS-e"))
ler = mapa_de_mesclagens(aba)
caminhos_anteriores = set()
for linha in range(2, aba.max_row + 1):
    campo = limpo(ler(linha, 3))
    if campo and campo != "-":
        chave = limpo(ler(linha, 2)).replace(" ", "")
        caminhos_anteriores.add((chave if chave.endswith("/") else chave + "/") + campo)
anteriores = [item for e in de_para["entradas"] for item in e.get("leiauteAnterior", [])]
conferir("tags com caminho no leiaute anterior", len(anteriores) > 0, str(len(anteriores)))
conferir("todo caminho anterior existe no anexo VI 1.03", all(item["caminho"] in caminhos_anteriores for item in anteriores),
         str([item["caminho"] for item in anteriores if item["caminho"] not in caminhos_anteriores][:5]))
conferir("toda equivalência cita um item da NT 009", all(re.fullmatch(r"NT 009, item 2\.\d{1,2}", item["fonte"]) for item in anteriores))
conferir("NT 009 presente nas fontes", (BASE / "nt-009-se-cgnfse-v1-0-1.pdf").exists())

texto_json = (RAIZ / "definicoes" / "de-para-nacional.json").read_text(encoding="utf-8")
conferir("sem trecho de código no de-para publicado",
         not any(marca in texto_json for marca in ("CampoTecno(", "SetarCampo", "=>", "formatRounding(", "require(", "module.exports")))

print("\nConferência contra as planilhas passou." if falhas == 0 else f"\n{falhas} conferência(s) falharam.")
sys.exit(1 if falhas else 0)
