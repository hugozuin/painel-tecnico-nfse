"""Monta as tabelas do IBS e da CBS (definicoes/ibscbs.json) só com fontes públicas.

  Anexo VII   indOp, com o que mudou desde a versão anterior
  Anexo C     códigos que a documentação de produção ainda lista
  Anexo I     aba que diz quais códigos entram e quais saem na troca da tabela
  Anexo VIII  correlação entre item da LC 116, NBS, atividade do Simples
              Nacional, indOp e cClassTrib
  SVRS        tabela oficial de CST e cClassTrib, com o indicador que diz
              quando gIBSCBS e cIndOp se aplicam

Os arquivos vêm do manifesto fontes/nacional/fontes.json, pelo papel de cada um,
e as colunas são achadas pelo título."""

import json
import re

from atualizar_fontes import arquivo_do_papel, ler_manifesto
from leitura_planilhas import aba_que_comeca_com, abrir_planilha, conteudo, grade_de_celulas, localizar_colunas, titulo_comparavel

ABA_DO_ANEXO_VII = "cIndOp"
ABA_DO_ANEXO_C = "IndOp"
ABA_DO_ANEXO_I = "CÓDIGO_INDICADOR_OPERAÇÃO"
COLUNAS_DO_INDOP = {
    "codigo": "Código indOp", "tipoOperacao": "Tipo de operação", "caracteristica": "Característica do fornecimento",
    "local": "Local do fornecimento a ser identificado no DFe", "dispositivoLegal": "Dispositivo Legal: LC 214/2025",
    "observacao": "Observação", "indNFe": "indNFe", "indNFSe": "indNFSe",
}
COLUNAS_NOVAS_DO_INDOP = {"indNFSeVia": "indNFSe Via", "localIncidencia": "NFSeLocIncidIBS"}
COLUNA_DO_CODIGO = {"codigo": "Código indOp"}
ABA_DA_CORRELACAO = "tabela geral"
ABA_DA_REGRA = "REGRA"
COLUNAS_DA_CORRELACAO = {
    "item": "Item LC 116", "nomeDoItem": "Descrição Item", "nbs": "NBS", "nomeDoNbs": "DESCRIÇÃO NBS",
    "atividade": "COD_ATIV_SN", "nomeDaAtividade": "DESCRIÇÃO ATIV_SN", "indOp": "INDOP", "local": "Local incidência IBS",
    "classificacao": "cClassTrib",
}
COLUNAS_DO_ANEXO_C = {campo: COLUNAS_DO_INDOP[campo] for campo in ("codigo", "tipoOperacao", "caracteristica", "local")}


def gerar_tabelas(pasta):
    manifesto = ler_manifesto(pasta)
    livros = {papel: abrir_planilha(arquivo_do_papel(manifesto, papel, pasta))
              for papel in ("anexo-vii", "anexo-vii-anterior", "anexo-c", "anexo-i-1.02", "anexo-viii")}
    indicadores, rotulos = ler_indop(livros["anexo-vii"], ABA_DO_ANEXO_VII, {**COLUNAS_DO_INDOP, **COLUNAS_NOVAS_DO_INDOP})
    anteriores, _ = ler_indop(livros["anexo-vii-anterior"], ABA_DO_ANEXO_VII, COLUNAS_DO_INDOP)
    comparar_indop(indicadores, anteriores)
    no_anexo_c, _ = ler_indop(livros["anexo-c"], ABA_DO_ANEXO_C, COLUNAS_DO_ANEXO_C)
    fora_da_tabela = {codigo: indicador for codigo, indicador in no_anexo_c.items() if codigo not in indicadores}
    no_anexo_i, data_da_troca = ler_troca_da_tabela(livros["anexo-i-1.02"])
    for codigo, indicador in {**indicadores, **fora_da_tabela}.items():
        indicador["noAnexoC"] = codigo in no_anexo_c
        if codigo in no_anexo_i:
            indicador["noAnexoI"] = no_anexo_i[codigo]
    correlacao, descricoes_diferentes = ler_correlacao(livros["anexo-viii"])
    situacoes, classificacoes = ler_classificacoes(arquivo_do_papel(manifesto, "cst-cclasstrib", pasta))
    citadas = {relacao[5] for relacao in correlacao["relacoes"] if relacao[5]}
    if citadas - set(classificacoes):
        raise ValueError(f"cClassTrib do anexo VIII fora da tabela oficial: {sorted(citadas - set(classificacoes))}.")
    tabelas = {
        "fontes": {"indOp": "anexo-vii", "indOpAnterior": "anexo-vii-anterior", "indOpDaProducao": "anexo-c", "trocaDoIndOp": "anexo-i-1.02",
                   "correlacao": "anexo-viii", "classificacoes": "cst-cclasstrib", "indicadorDoGrupo": "calculadora"},
        "rotulosIndOp": rotulos, "trocaDoIndOpEm": data_da_troca,
        "indOp": indicadores, "indOpForaDaTabela": fora_da_tabela,
        "cst": situacoes, "cClassTrib": classificacoes,
        **correlacao, "regraDosIndOp": ler_regra_dos_indop(livros["anexo-viii"]),
    }
    na_correlacao = {relacao[3] for relacao in correlacao["relacoes"] if relacao[3]}
    return tabelas, {
        "indOpRetirados": sorted(set(anteriores) - set(indicadores)),
        "indOpForaDoAnexoVII": sorted((set(no_anexo_i) | set(no_anexo_c)) - set(indicadores)),
        "indOpForaDoAnexoI": sorted(set(indicadores) - set(no_anexo_i)),
        "indOpDaCorrelacaoForaDoAnexoVII": sorted(na_correlacao - set(indicadores)),
        "indOpDaCorrelacaoSemMarcaDeNFSe": sorted(codigo for codigo in na_correlacao & set(indicadores) if not indicadores[codigo]["indNFSe"]),
        "descricoesDiferentesNaCorrelacao": descricoes_diferentes,
        "cClassTribDaCorrelacaoForaDaNFSe": sorted(codigo for codigo in citadas if not classificacoes[codigo]["nfse"]),
    }


def linhas_da_aba(livro, inicio_do_nome, colunas):
    aba = aba_que_comeca_com(livro, inicio_do_nome)
    grade = grade_de_celulas(aba)
    cabecalho, posicoes = localizar_colunas(grade, colunas, aba.title)
    linhas = [{campo: conteudo(linha[coluna].texto) for campo, coluna in posicoes.items()} for linha in grade[cabecalho + 1:]]
    return linhas, {campo: grade[cabecalho][coluna].texto for campo, coluna in posicoes.items()}


def codigo_do_indop(valor):
    numero = valor.split(".")[0]
    return numero.zfill(6) if numero.isdigit() else ""


def ler_indop(livro, inicio_do_nome, colunas):
    linhas, rotulos = linhas_da_aba(livro, inicio_do_nome, colunas)
    indicadores = {}
    for linha in linhas:
        codigo = codigo_do_indop(linha.pop("codigo"))
        if codigo:
            indicadores[codigo] = linha
    if not indicadores:
        raise ValueError(f"A aba que começa com '{inicio_do_nome}' não trouxe nenhum código de operação.")
    del rotulos["codigo"]
    return indicadores, rotulos


def comparar_indop(indicadores, anteriores):
    for codigo, indicador in indicadores.items():
        if codigo not in anteriores:
            indicador["novo"] = True
            continue
        mudaram = {campo: valor for campo, valor in anteriores[codigo].items() if titulo_comparavel(valor) != titulo_comparavel(indicador[campo])}
        if mudaram:
            indicador["antes"] = mudaram


def ler_troca_da_tabela(livro):
    aba = aba_que_comeca_com(livro, ABA_DO_ANEXO_I)
    grade = grade_de_celulas(aba)
    cabecalho, posicoes = localizar_colunas(grade, COLUNA_DO_CODIGO, aba.title)
    titulos = [celula.texto for celula in grade[cabecalho]]
    antes = next((coluna for coluna, titulo in enumerate(titulos) if re.search(r"\baté\b", titulo, re.IGNORECASE)), None)
    depois = next((coluna for coluna, titulo in enumerate(titulos) if re.search(r"\bpartir de\b", titulo, re.IGNORECASE)), None)
    if antes is None or depois is None:
        raise ValueError(f"O cabeçalho da aba '{aba.title}' mudou: não achei as colunas de antes e de depois da troca da tabela.")
    data = re.search(r"(\d{2})/(\d{2})/(\d{4})", titulos[depois])
    situacao_da_marca = {("V", "V"): "mantido", ("X", "V"): "entra", ("V", "X"): "sai"}
    situacoes = {}
    for linha in grade[cabecalho + 1:]:
        codigo = codigo_do_indop(linha[posicoes["codigo"]].texto)
        situacao = situacao_da_marca.get((linha[antes].texto.upper(), linha[depois].texto.upper()))
        if codigo and situacao:
            situacoes[codigo] = situacao
    return situacoes, "-".join(reversed(data.groups())) if data else ""


def ler_correlacao(livro):
    linhas, _ = linhas_da_aba(livro, ABA_DA_CORRELACAO, COLUNAS_DA_CORRELACAO)
    itens, nbs, atividades = {}, {}, {}
    locais, relacoes, diferentes = [], [], []

    def registrar(nomes, codigo, nome, rotulo):
        if not codigo or not nome:
            return
        anterior = nomes.setdefault(codigo, nome)
        if anterior != nome:
            diferentes.append(f"{rotulo} {codigo}")
            nomes[codigo] = min(anterior, nome, key=len)

    for linha in linhas:
        if not linha["item"] and not linha["nbs"]:
            continue
        classificacao = linha["classificacao"].zfill(6) if linha["classificacao"].isdigit() else linha["classificacao"]
        registrar(itens, linha["item"], linha["nomeDoItem"], "Item")
        registrar(nbs, linha["nbs"], linha["nomeDoNbs"], "NBS")
        registrar(atividades, linha["atividade"], linha["nomeDaAtividade"], "COD_ATIV_SN")
        if linha["local"] and linha["local"] not in locais:
            locais.append(linha["local"])
        relacao = [linha["item"], linha["nbs"], linha["atividade"], codigo_do_indop(linha["indOp"]),
                   locais.index(linha["local"]) if linha["local"] else -1, classificacao]
        if relacao not in relacoes:
            relacoes.append(relacao)
    if not relacoes:
        raise ValueError(f"A aba '{ABA_DA_CORRELACAO}' não trouxe nenhuma relação.")
    return {"itens": itens, "nbs": nbs, "atividadesSN": atividades, "locais": locais, "relacoes": relacoes}, sorted(set(diferentes))


def ler_classificacoes(arquivo):
    situacoes, classificacoes = {}, {}
    for situacao in json.loads(arquivo.read_text(encoding="utf-8")):
        situacoes[situacao["Cst"]] = {"nome": situacao["NomeCst"], "exigeGrupo": situacao["IndExigeTrib"]}
        for registro in situacao["ClassificacoesTributarias"]:
            codigo = registro["CodClassTrib"]
            if not codigo.startswith(situacao["Cst"]):
                raise ValueError(f"O cClassTrib {codigo} não começa com o CST {situacao['Cst']}.")
            opcionais = {
                "resumo": registro["NomeReduzido"] if registro["NomeReduzido"] != registro["NomeClassTrib"] else "",
                "ate": (registro["DthFimVig"] or "")[:10], "reducaoIbs": registro["PercRedIbs"], "reducaoCbs": registro["PercRedCbs"],
            }
            classificacoes[codigo] = {"nome": registro["NomeClassTrib"], "nfse": registro["IndNfse"], "desde": registro["DthIniVig"][:10],
                                      **{campo: valor for campo, valor in opcionais.items() if valor}}
    return situacoes, classificacoes


def ler_regra_dos_indop(livro):
    linhas = [[celula.texto for celula in linha] for linha in grade_de_celulas(aba_que_comeca_com(livro, ABA_DA_REGRA))]
    primeira = next((posicao for posicao, linha in enumerate(linhas) if any(re.fullmatch(r"\d{6}", valor) for valor in linha)), None)
    if primeira is None:
        raise ValueError(f"A aba que começa com '{ABA_DA_REGRA}' não trouxe nenhum código de operação.")
    topo = [linha for linha in linhas[:primeira] if any(linha)]
    titulos = [linha for linha in topo if len(set(linha)) == 1]
    cabecalho = [linha for linha in topo if len(set(linha)) > 1]
    return {
        "titulo": titulos[0][0] if titulos else "",
        "colunas": [": ".join(dict.fromkeys(linha[coluna] for linha in cabecalho if linha[coluna])) for coluna in range(len(linhas[primeira]))],
        "linhas": [linha for linha in linhas[primeira:] if any(linha)],
    }
