"""Confere e atualiza os documentos públicos de fontes/nacional pelo manifesto
fontes/nacional/fontes.json.

Sem opção, baixa cada documento do manifesto e compara o SHA-256 com o
registrado, sem gravar nada. Com --gravar, grava o que falta na pasta ou mudou
na origem e atualiza sha256 e baixadoEm no manifesto.

A tabela de CST e cClassTrib não tem arquivo para baixar: sai dos dados que a
página da SVRS traz, só com os campos usados pelo Painel.

Uso:
  python ferramentas/atualizar_fontes.py
  python ferramentas/atualizar_fontes.py --gravar
"""
import argparse
import hashlib
import json
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path

PASTA_DAS_FONTES = Path(__file__).resolve().parent.parent / "fontes" / "nacional"
NOME_DO_MANIFESTO = "fontes.json"
PAPEL_DA_TABELA_DA_SVRS = "cst-cclasstrib"
TEMPO_LIMITE_S = 90
DOWNLOADS_SIMULTANEOS = 4
MARCA_DOS_DADOS_DA_SVRS = "var dadosOriginais = "
CAMPOS_DO_CST = [
    "Cst", "NomeCst", "IndExigeTrib", "IndMonofasica", "IndReducaoAliq", "IndDiferimento", "IndReducaoBc",
    "IndTransferenciaCred", "IndCredPresIbsZfm", "IndAjusteCompet", "DthPublicacao", "DthIniVig", "DthFimVig"
]
CAMPOS_DA_CLASSIFICACAO = [
    "CodClassTrib", "NomeClassTrib", "NomeReduzido", "PercRedIbs", "PercRedCbs", "IndTribRegular", "IndPermiteCredPres",
    "IndEstornoCred", "IndNfse", "IndNfsvia", "DthPublicacao", "DthIniVig", "DthFimVig", "TexUrlLegislacao"
]


def ler_manifesto(pasta=PASTA_DAS_FONTES):
    return json.loads((Path(pasta) / NOME_DO_MANIFESTO).read_text(encoding="utf-8"))


def arquivo_do_papel(manifesto, papel, pasta=PASTA_DAS_FONTES):
    registros = [registro for registro in manifesto["arquivos"] if registro["papel"] == papel]
    if len(registros) != 1:
        raise ValueError(f"O manifesto {NOME_DO_MANIFESTO} deve ter um arquivo com o papel {papel} e tem {len(registros)}.")
    return Path(pasta) / registros[0]["arquivo"]


def resumo_sha256(conteudo):
    return hashlib.sha256(conteudo).hexdigest()


def extrair_tabela_da_svrs(pagina):
    inicio = pagina.find(MARCA_DOS_DADOS_DA_SVRS)
    if inicio < 0:
        raise ValueError("A página da SVRS não traz mais os dados em dadosOriginais. Confira o endereço e a estrutura da página.")
    dados, _ = json.JSONDecoder().raw_decode(pagina[inicio + len(MARCA_DOS_DADOS_DA_SVRS):])
    tabela = []
    for situacao in dados:
        registro = {campo: situacao[campo] for campo in CAMPOS_DO_CST}
        registro["ClassificacoesTributarias"] = [
            {campo: classificacao[campo] for campo in CAMPOS_DA_CLASSIFICACAO}
            for classificacao in situacao["ClassificacoesTributarias"]]
        tabela.append(registro)
    return tabela


def publicacao_da_tabela(tabela):
    datas = [registro["DthPublicacao"] for situacao in tabela for registro in [situacao, *situacao["ClassificacoesTributarias"]]]
    return max(data[:10] for data in datas if data)


def baixar(endereco):
    pedido = urllib.request.Request(endereco, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(pedido, timeout=TEMPO_LIMITE_S) as resposta:
        return resposta.read()


def conteudo_da_fonte(registro, baixar_endereco=baixar):
    try:
        bruto = baixar_endereco(registro["url"])
        if registro["papel"] != PAPEL_DA_TABELA_DA_SVRS:
            return bruto, registro["publicadoEm"], ""
        tabela = extrair_tabela_da_svrs(bruto.decode("utf-8"))
        return (json.dumps(tabela, ensure_ascii=False, indent=1) + "\n").encode("utf-8"), publicacao_da_tabela(tabela), ""
    except (OSError, ValueError, KeyError) as erro:
        return b"", "", f"falha: {type(erro).__name__} {erro}"


def comparar(resumo_na_origem, resumo_no_manifesto, destino):
    if not destino.exists():
        return "falta na pasta"
    if resumo_na_origem != resumo_sha256(destino.read_bytes()):
        return "mudou na origem"
    return "igual" if resumo_na_origem == resumo_no_manifesto else "sem registro no manifesto"


def atualizar(pasta, gravar, baixar_endereco=baixar, hoje=None):
    pasta = Path(pasta)
    manifesto = ler_manifesto(pasta)
    situacoes = {}
    with ThreadPoolExecutor(max_workers=DOWNLOADS_SIMULTANEOS) as executor:
        conteudos = list(executor.map(lambda registro: conteudo_da_fonte(registro, baixar_endereco), manifesto["arquivos"]))
    for registro, (conteudo, publicado_em, falha) in zip(manifesto["arquivos"], conteudos):
        destino = pasta / registro["arquivo"]
        resumo = resumo_sha256(conteudo)
        situacoes[registro["arquivo"]] = falha or comparar(resumo, registro.get("sha256"), destino)
        if gravar and not falha and situacoes[registro["arquivo"]] != "igual":
            destino.write_bytes(conteudo)
            registro.update(sha256=resumo, publicadoEm=publicado_em, baixadoEm=(hoje or date.today()).isoformat())
            situacoes[registro["arquivo"]] = "gravado"
    if gravar and "gravado" in situacoes.values():
        (pasta / NOME_DO_MANIFESTO).write_text(json.dumps(manifesto, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    return situacoes


def main():
    analisador = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    analisador.add_argument("--gravar", action="store_true", help="grava o que falta ou mudou e atualiza o manifesto")
    argumentos = analisador.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")
    situacoes = atualizar(PASTA_DAS_FONTES, argumentos.gravar)
    for arquivo, situacao in situacoes.items():
        print(f"{situacao:<26} {arquivo}")
    sys.exit(0 if all(situacao in ("igual", "gravado") for situacao in situacoes.values()) else 1)


if __name__ == "__main__":
    main()
