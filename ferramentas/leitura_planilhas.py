"""Lê as abas de leiaute e de regras do Anexo I e do Anexo VI pelo cabeçalho.

As colunas são achadas pelo título, não pela posição, que muda de uma versão
para outra. Título que some interrompe a leitura com o nome da aba e da
coluna. Texto tachado é o que o documento retirou: sai da célula, e a linha com
a tag ou a regra inteira tachada não entra."""

import re
import unicodedata
from typing import NamedTuple

import openpyxl
from openpyxl.cell.rich_text import CellRichText, TextBlock

LINHAS_DE_CABECALHO = 10
ABA_DO_LEIAUTE = "LEIAUTE DPS_NFS-e"
ABA_DAS_REGRAS = "RN DPS_NFS-e"
COLUNAS_DO_LEIAUTE = {
    "caminho": "CAMINHO NO XML", "tag": "CAMPO", "elemento": "ELE", "tipo": "TIPO", "ocorrencia": "OCOR.",
    "tamanho": "TAM.", "descricao": "DESCRIÇÃO", "notas": "NOTAS EXPLICATIVAS",
}
COLUNAS_DAS_REGRAS = {
    "caminho": "CAMINHO NO XML", "tag": "CAMPO", "regra": "REGRAS DE NEGÓCIO", "aplicacao": "APLIC.", "efeito": "EFEITO",
    "codigo": "CÓD. ERRO", "mensagem": "MSG. ERRO", "nivel": "NÍVEL DA REGRA", "observacao": "OBSERVAÇÕES DE NEGÓCIO",
}
TITULO_DA_SEFIN = "EMISSORES PUBLICOS NACIONAIS"
TITULO_DO_ADN = "ADN"


class Celula(NamedTuple):
    texto: str = ""
    riscada: bool = False


def texto(valor):
    if valor is None:
        return ""
    conteudo = str(valor).replace("\r\n", "\n").replace("\r", "\n").replace("\xa0", " ")
    return "\n".join(linha.rstrip() for linha in conteudo.split("\n")).strip()


def vazio(valor):
    return texto(valor) in ("", "-")


def conteudo(valor):
    return "" if vazio(valor) else texto(valor)


def titulo_comparavel(valor):
    sem_acento = unicodedata.normalize("NFD", texto(valor)).encode("ascii", "ignore").decode()
    return re.sub(r"[^A-Z0-9]+", " ", sem_acento.upper()).strip()


def caminho_normalizado(caminho):
    limpo = texto(caminho).replace(" ", "")
    if limpo and not limpo.endswith("/"):
        limpo += "/"
    return limpo


def abrir_planilha(arquivo):
    return openpyxl.load_workbook(arquivo, data_only=True, rich_text=True)


def aba_que_comeca_com(livro, prefixo):
    abas = [aba for aba in livro.worksheets if aba.title.strip().startswith(prefixo)]
    if len(abas) != 1:
        raise ValueError(f"Esperava uma aba com o nome começando por '{prefixo}' e achei {len(abas)}. Abas: {', '.join(livro.sheetnames)}.")
    return abas[0]


def ler_celula(celula):
    riscada_por_inteiro = bool(celula.font and celula.font.strike)
    partes = celula.value if isinstance(celula.value, CellRichText) else [celula.value]
    mantidas, retiradas = [], []
    for parte in partes:
        riscada = bool(parte.font and parte.font.strike) if isinstance(parte, TextBlock) else riscada_por_inteiro
        (retiradas if riscada else mantidas).append("" if parte is None else str(parte))
    mantido = texto("".join(mantidas))
    return Celula(mantido, not mantido and bool(texto("".join(retiradas))))


def grade_de_celulas(aba):
    grade = [[ler_celula(celula) for celula in linha] for linha in aba.iter_rows()]
    for faixa in aba.merged_cells.ranges:
        origem = grade[faixa.min_row - 1][faixa.min_col - 1]
        for linha in range(faixa.min_row - 1, min(faixa.max_row, len(grade))):
            for coluna in range(faixa.min_col - 1, min(faixa.max_col, len(grade[linha]))):
                grade[linha][coluna] = origem
    return grade


def localizar_colunas(grade, titulos, nome_da_aba):
    procurados = {titulo_comparavel(titulo): campo for campo, titulo in titulos.items()}
    melhor = {}
    for indice, linha in enumerate(grade[:LINHAS_DE_CABECALHO]):
        achadas = {}
        for coluna, celula in enumerate(linha):
            campo = procurados.get(titulo_comparavel(celula.texto))
            if campo:
                achadas.setdefault(campo, coluna)
        if len(achadas) == len(titulos):
            return indice, achadas
        melhor = max(melhor, achadas, key=len)
    ausentes = ", ".join(f"'{titulo}'" for campo, titulo in titulos.items() if campo not in melhor)
    raise ValueError(f"O cabeçalho da aba '{nome_da_aba}' mudou: não achei {ausentes}.")


def ler_leiaute(livro):
    aba = aba_que_comeca_com(livro, ABA_DO_LEIAUTE)
    grade = grade_de_celulas(aba)
    cabecalho, colunas = localizar_colunas(grade, COLUNAS_DO_LEIAUTE, aba.title)
    linhas = []
    for linha in grade[cabecalho + 1:]:
        campos = {campo: conteudo(linha[coluna].texto) for campo, coluna in colunas.items()}
        if campos["tag"]:
            linhas.append({**campos, "caminho": caminho_normalizado(campos["caminho"])})
    return linhas


def ler_regras(livro):
    aba = aba_que_comeca_com(livro, ABA_DAS_REGRAS)
    grade = grade_de_celulas(aba)
    cabecalho, colunas = localizar_colunas(grade, COLUNAS_DAS_REGRAS, aba.title)
    execucoes = colunas_de_execucao(aba, grade, colunas)
    regras = []
    caminho_atual = tag_atual = ""
    for linha in grade[cabecalho + 1:]:
        caminho, tag = linha[colunas["caminho"]], linha[colunas["tag"]]
        if caminho.texto or tag.texto or tag.riscada:
            caminho_atual, tag_atual = caminho_normalizado(caminho.texto), conteudo(tag.texto)
        campos = {campo: conteudo(linha[coluna].texto) for campo, coluna in colunas.items()}
        if not campos["regra"] or not tag_atual:
            continue
        registro = {**campos, "caminho": caminho_atual, "tag": tag_atual, "execucao": execucao_da_regra(linha, execucoes)}
        if registro not in regras:
            regras.append(registro)
    return regras


def colunas_de_execucao(aba, grade, colunas):
    ocultas = {numero for dimensao in aba.column_dimensions.values() if dimensao.hidden
               for numero in range(dimensao.min, dimensao.max + 1)}
    por_ambiente = {"sefin": [], "adn": []}
    for coluna in range(colunas["nivel"] + 1, colunas["observacao"]):
        titulo = titulo_comparavel(grade[0][coluna].texto)
        ambiente = "sefin" if titulo.startswith(TITULO_DA_SEFIN) else "adn" if titulo.startswith(TITULO_DO_ADN) else ""
        if ambiente and coluna + 1 not in ocultas:
            por_ambiente[ambiente].append(coluna)
    if not all(por_ambiente.values()):
        raise ValueError(f"O cabeçalho da aba '{aba.title}' mudou: não achei as colunas de execução da Sefin e do ADN.")
    return por_ambiente


def execucao_da_regra(linha, execucoes):
    marcas = {ambiente: {linha[coluna].texto.upper() for coluna in colunas} for ambiente, colunas in execucoes.items()}
    if "V" in marcas["sefin"]:
        return "sefin"
    if "V" in marcas["adn"]:
        return "adn"
    return "nenhuma" if "X" in marcas["sefin"] | marcas["adn"] else "semMarca"
