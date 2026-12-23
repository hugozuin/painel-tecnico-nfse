"""Gera os arquivos de definição do de-para e da relação IBS/CBS.

Todo o conteúdo sai de documentos e das fontes do PlugNotas, sem texto
escrito à mão:

  XSD, Anexo I  leiautes 1.01 e 1.02 em produção, com as regras de negócio
                (leiaute_nacional.py, a partir de fontes/nacional/fontes.json)
  Anexo VI      o que ainda não entrou no XSD nem no Anexo I
  Anexo VII     tabela de indicadores de operação (indOp), com o que mudou e
                onde cada código aparece (tabelas_ibscbs.py)
  Anexo VIII    correlação entre item da LC 116, NBS, atividade do Simples
                Nacional, indOp e cClassTrib (tabelas_ibscbs.py)
  api.json      documentação pública da API do PlugNotas: campos do JSON e o
                que cada um diz da NT 009 (documentacao_api.py)
  lib props     buildTx2/padrao-NACIONAL: o que cada chave faz com o JSON
  getRps.js     fonte secundária, para tags que as props não cobrem
  Mapping.json  elo entre a chave da lib e a tag do XML (leitura_mapping.py)
  Mapping.txt   apoio: campo do dataset do componente para o caminho no XML
  LoadEnvio     apoio: campo do TX2 para o campo do dataset
  notas         pares de JSON e XML do Nacional, para conferir as ligações

O lado do PlugNotas (plugnotas_nacional.py) sai em dois passos. O primeiro lê
os insumos internos e guarda nomes, linhas e tabelas de valores em
ferramentas/leitura-dos-insumos.json; só quem tem os insumos roda. O segundo
junta essa leitura, a última conferência de notas e a documentação da API, e
roda com fontes públicas.

Os anexos são públicos e ficam em fontes/nacional. Lib, getRps, Mapping.json,
script, mapeamento e notas são internos: entram só por parâmetro e não vão para o
repositório. O JSON gerado guarda nomes de campo, números de linha e
tabelas de valores, nunca trechos de código nem dados das notas.

Uso:
  python ferramentas/gerar_definicoes.py --anexos fontes/nacional --api <api.json>

  com os insumos, acrescente:
      --lib <pasta props> --rps <getRps.js> --script <LoadEnvio.txt> \\
      --mapeamento <Mapping.txt> --mapping-json <Mapping.json> \\
      --notas <pasta ou zip>

Sem --api, saem só os leiautes e as tabelas, e o plugnotas-nacional.json fica
como na última geração. Sem --lib, vale a última leitura dos insumos, também
para conferir as notas. Sem --notas, vale a última conferência
(ferramentas/conferencia-notas.json); com --notas, só muda a do leiaute que
tiver nota.
Requer Python 3.10+, openpyxl e, com --lib, Node.
"""

import argparse
import json
from datetime import datetime, timezone
from pathlib import Path

from conferir_notas import conferir, ler_pares, separar_por_leiaute
from documentacao_api import MARCAS_DA_NT009, ler_documentacao
from leiaute_nacional import gerar_leiautes
from leitura_dos_insumos import ler_insumos
from plugnotas_nacional import campos_lidos, canonizador, montar_os_leiautes
from sondar_lib import ESQUEMA_RTC009
from tabelas_ibscbs import gerar_tabelas

LEITURA_DOS_INSUMOS = Path(__file__).with_name("leitura-dos-insumos.json")
RELATORIO_DA_CONFERENCIA = Path(__file__).with_name("conferencia-notas.json")
RELATORIO_DA_GERACAO = Path(__file__).with_name("relatorio-geracao.json")
ORIGEM_DOS_INSUMOS = {
    "lib": "buildTx2/padrao-NACIONAL/props", "getRps": "buildTx2/getRps.js",
    "script": "Scripts/Nacional/LoadEnvio.txt", "mapeamento": "Arquivos/Esquemas/Nacional/v1.01/Mapping.txt",
    "mappingJson": "Mapping.json",
}


def ler_json(arquivo, padrao=None):
    return json.loads(arquivo.read_text(encoding="utf-8")) if arquivo.exists() else (padrao or {})


def gravar_json(arquivo, dados, recuo=None):
    anterior = ler_json(arquivo)
    if {**anterior, "geradoEm": ""} == {**dados, "geradoEm": ""}:
        dados = anterior
    separadores = None if recuo else (",", ":")
    arquivo.write_text(json.dumps(dados, ensure_ascii=False, indent=recuo, separators=separadores) + "\n", encoding="utf-8")


def gravar_leiautes(argumentos, agora):
    leiautes, relatorio = gerar_leiautes(argumentos.anexos, ler_json(argumentos.situacao))
    for leiaute, entradas in leiautes.items():
        fontes = [f"xsd-{leiaute}", f"anexo-i-{leiaute}"] + (["anexo-vi"] if leiaute == "1.02" else [])
        gravar_json(argumentos.saida / f"nacional-{leiaute.replace('.', '')}.json",
                    {"versao": 1, "leiaute": leiaute, "geradoEm": agora, "fontes": fontes, "entradas": entradas})
        print(f"leiaute {leiaute}: {relatorio[leiaute]['tags']} tags, {relatorio[leiaute]['regras']} regras de negócio")
    return leiautes, relatorio


def gravar_leitura_dos_insumos(argumentos, documentacao, leiautes, agora):
    insumos = {nome: getattr(argumentos, nome) for nome in ORIGEM_DOS_INSUMOS}
    leitura, relatorio = ler_insumos(insumos, documentacao, leiautes)
    fontes = {nome: origem for nome, origem in ORIGEM_DOS_INSUMOS.items() if insumos[nome]}
    gravar_json(LEITURA_DOS_INSUMOS, {"versao": 1, "geradoEm": agora, "fontes": fontes, **leitura}, recuo=1)
    return relatorio


def conferidor(argumentos, publicaveis, agora, esquemas):
    conferencia = ler_json(RELATORIO_DA_CONFERENCIA, {"leiautes": {}})
    pares = {}
    if argumentos.notas:
        lidos, resumo = ler_pares(argumentos.notas)
        pares = separar_por_leiaute(lidos)
        print("notas:   " + ", ".join(f"{nome} {quantidade}" for nome, quantidade in resumo.items()))

    def conferir_leiaute(contexto):
        leiaute = contexto["leiaute"]
        if leiaute in pares:
            conferencia["leiautes"][leiaute] = {"geradoEm": agora, **conferir(
                pares.pop(leiaute), contexto["sondagem"], argumentos.lib,
                {tag: set(candidatos) for tag, candidatos in contexto["propostas"].items()}, publicaveis, canonizador(contexto["entradas"]),
                esquemas.get(leiaute))}
        return conferencia["leiautes"].get(leiaute, {})

    return conferencia, pares, conferir_leiaute


def gravar_lado_do_plugnotas(argumentos, leiautes, agora):
    documentacao = ler_documentacao(argumentos.api)
    relatorio = {}
    if argumentos.lib:
        relatorio["insumos"] = gravar_leitura_dos_insumos(argumentos, documentacao, leiautes, agora)
    leitura = ler_json(LEITURA_DOS_INSUMOS)
    esquemas = leitura.get("esquemaDaSondagem", {})
    conferencia, pares, conferir_leiaute = conferidor(argumentos, set(documentacao["campos"]) | campos_lidos(leitura), agora, esquemas)
    blocos, relatorio["plugnotas"] = montar_os_leiautes(leiautes, documentacao, leitura, conferir_leiaute)
    if argumentos.notas:
        gravar_json(RELATORIO_DA_CONFERENCIA, conferencia, recuo=1)
        for leiaute, sobras in pares.items():
            print(f"notas:   {len(sobras)} par(es) sem leiaute correspondente (versão da DPS: {leiaute or 'ausente'})")
    marcados = {caminho: {nome: no[nome] for nome in (*MARCAS_DA_NT009, "obrigatorios") if nome in no}
                for caminho, no in documentacao["grupos"].items() if any(marca in no for marca in MARCAS_DA_NT009)}
    gravar_json(argumentos.saida / "plugnotas-nacional.json", {
        "versao": 1,
        "geradoEm": agora,
        "fontes": {
            "api": f"api.json {documentacao['versao']}",
            **leitura["fontes"],
            "insumosLidosEm": leitura["geradoEm"][:10],
            "componenteLidoEm": leitura.get("componenteLidoEm", leitura["geradoEm"][:10]),
            "libSondadaComRtc009": esquemas.get("1.02") == ESQUEMA_RTC009,
            "conferencia": {leiaute: {"pares": dados["pares"], "data": dados["geradoEm"][:10], "verAplic": sorted(dados["verAplic"])}
                            for leiaute, dados in conferencia["leiautes"].items()},
        },
        "campos": {caminho: {nome: valor for nome, valor in campo.items() if nome != "descricao"} for caminho, campo in documentacao["campos"].items()},
        "grupos": marcados,
        "leiautes": blocos,
    })
    for leiaute, contagem in relatorio["plugnotas"].items():
        print(f"PlugNotas no {leiaute}: " + ", ".join(f"{nome} {valor}" for nome, valor in contagem.items() if isinstance(valor, int)))
    return relatorio


def gravar_ibscbs(argumentos, agora):
    tabelas, relatorio = gerar_tabelas(argumentos.anexos)
    gravar_json(argumentos.saida / "ibscbs.json", {"versao": 2, "geradoEm": agora, **tabelas})
    print(f"ibscbs:  {len(tabelas['indOp'])} indOp, {len(tabelas['itens'])} itens, {len(tabelas['nbs'])} NBS, "
          f"{len(tabelas['cClassTrib'])} cClassTrib, {len(tabelas['relacoes'])} relações")
    return relatorio


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--anexos", required=True, type=Path)
    parser.add_argument("--api", type=Path)
    parser.add_argument("--lib", type=Path)
    parser.add_argument("--rps", dest="getRps", type=Path)
    parser.add_argument("--script", type=Path)
    parser.add_argument("--mapeamento", type=Path)
    parser.add_argument("--mapping-json", dest="mappingJson", type=Path)
    parser.add_argument("--notas", type=Path)
    parser.add_argument("--situacao", default=Path("definicoes/situacao-nt009.json"), type=Path)
    parser.add_argument("--saida", default=Path("definicoes"), type=Path)
    argumentos = parser.parse_args()
    if (argumentos.lib or argumentos.notas) and not argumentos.api:
        parser.error("--lib e --notas precisam de --api: a sondagem e a conferência partem dos campos da documentação.")
    if not argumentos.lib and any((argumentos.getRps, argumentos.script, argumentos.mapeamento, argumentos.mappingJson)):
        parser.error("--rps, --script, --mapeamento e --mapping-json só valem junto de --lib.")
    agora = datetime.now(timezone.utc).isoformat(timespec="seconds")

    relatorio = ler_json(RELATORIO_DA_GERACAO)
    leiautes, relatorio["leiautes"] = gravar_leiautes(argumentos, agora)
    if argumentos.api:
        relatorio.update(gravar_lado_do_plugnotas(argumentos, leiautes, agora))
    relatorio["tabelasDoIbsCbs"] = gravar_ibscbs(argumentos, agora)
    RELATORIO_DA_GERACAO.write_text(json.dumps(relatorio, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("relatório salvo em ferramentas/relatorio-geracao.json")


if __name__ == "__main__":
    main()
