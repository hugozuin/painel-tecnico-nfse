"""Monta as tabelas do IBS e da CBS (definicoes/ibscbs.json) só com fontes públicas.

  Anexo VII  indOp, com o que mudou desde a versão anterior
  Anexo C    códigos que a documentação de produção ainda lista
  Anexo I    aba que diz quais códigos entram e quais saem na troca da tabela

Os arquivos vêm do manifesto fontes/nacional/fontes.json, pelo papel de cada um,
e as colunas são achadas pelo título."""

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
COLUNAS_DO_ANEXO_C = {campo: COLUNAS_DO_INDOP[campo] for campo in ("codigo", "tipoOperacao", "caracteristica", "local")}


def gerar_tabelas(pasta):
    manifesto = ler_manifesto(pasta)
    livros = {papel: abrir_planilha(arquivo_do_papel(manifesto, papel, pasta))
              for papel in ("anexo-vii", "anexo-vii-anterior", "anexo-c", "anexo-i-1.02")}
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
    tabelas = {
        "fontes": {"indOp": "anexo-vii", "indOpAnterior": "anexo-vii-anterior", "indOpDaProducao": "anexo-c", "trocaDoIndOp": "anexo-i-1.02"},
        "rotulosIndOp": rotulos, "trocaDoIndOpEm": data_da_troca,
        "indOp": indicadores, "indOpForaDaTabela": fora_da_tabela,
    }
    return tabelas, {
        "indOpRetirados": sorted(set(anteriores) - set(indicadores)),
        "indOpForaDoAnexoVII": sorted((set(no_anexo_i) | set(no_anexo_c)) - set(indicadores)),
        "indOpForaDoAnexoI": sorted(set(indicadores) - set(no_anexo_i)),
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
