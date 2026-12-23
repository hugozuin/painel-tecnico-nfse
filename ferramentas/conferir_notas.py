"""Confere o de-para com notas do Nacional emitidas pelo PlugNotas: pares de
JSON de emissão e XML, numa pasta ou num zip fora do repositório. Para cada tag
do XML, compara o valor com os campos do JSON e com a saída da lib para a mesma
nota. Sem a lib, repete o que a última leitura dela guardou
(leitura-dos-insumos.json). Cada nota é conferida no leiaute da versão da
própria DPS, 1.01 ou 1.02.

As notas são dados sensíveis: nada delas é gravado. O relatório guarda só
nomes de tag, nomes de campo documentados ou lidos pela lib, a versão da DPS,
o verAplic e contagens.

Uso isolado (o gerador também chama estas funções):
  python ferramentas/conferir_notas.py --notas <pasta ou zip> --api <api.json>
  python ferramentas/conferir_notas.py --notas <pasta ou zip> --api <api.json> --lib <pasta props>
"""

import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

from documentacao_api import ler_documentacao
from leitura_das_notas import PREFIXO_DO_ANEXO, folhas_do_json, formas, ler_pares, sem_sinais, trivial
from sondar_lib import ESQUEMA_RTC007, aplicar_leitura, aplicar_lib, sondar

LEITURA_DOS_INSUMOS = Path(__file__).with_name("leitura-dos-insumos.json")
VERSAO_DA_DPS = PREFIXO_DO_ANEXO + "DPS/versao"


def comparar(valores, valores_xml, formas_xml):
    if any(formas(valor) & formas_xml for valor in valores):
        return "igual"
    textos_xml = {sem_sinais(v) for v in valores_xml if len(str(v)) >= 5}
    if textos_xml and any(len(str(v)) >= 5 and sem_sinais(v) in textos_xml for v in valores if not isinstance(v, (bool, int, float))):
        return "igualSemSinais"
    return "diferente"


def separar_por_leiaute(pares):
    por_leiaute = {}
    for nota, xml in pares:
        por_leiaute.setdefault(xml.get(VERSAO_DA_DPS, [""])[0], []).append((nota, xml))
    return por_leiaute


def com_endereco_do_prestador(nota):
    prestador = nota.get("prestador")
    if not isinstance(prestador, dict) or isinstance(prestador.get("endereco"), dict):
        return nota
    return {**nota, "prestador": {**prestador, "endereco": {}}}


def dependencias_da_sondagem(sondagem):
    return {
        chave: {origem["json"] for origem in dados["origens"]} | {tabela["json"] for tabela in dados["tabelas"]}
        for chave, dados in sondagem.items()
    }


def no_esquema(nota, esquema):
    return {**nota, "versaoEsquema": esquema} if esquema else nota


def conferir(pares, sondagem, pasta_props=None, propostas=None, publicaveis=None, canonizar=None, esquema=None):
    dependencias = dependencias_da_sondagem(sondagem)
    canonizar = canonizar or (lambda caminho: caminho)
    propostas = {tag: set(lista) for tag, lista in (propostas or {}).items()}
    notas_para_a_lib = [no_esquema(com_endereco_do_prestador(nota), esquema) for nota, _ in pares]
    saidas = aplicar_lib(pasta_props, notas_para_a_lib) if pasta_props else aplicar_leitura(sondagem, notas_para_a_lib)
    relatorio = {"pares": len(pares), "libExecutada": bool(pasta_props), "verAplic": {}, "errosDaLib": {}, "caminhosSemTag": [], "tags": {}}
    candidatos = {}
    sem_tag = set()

    def anotar(tag, candidato, situacao, eh_trivial=False):
        registro = candidatos.setdefault(tag, {}).setdefault(
            candidato, {"ambos": 0, "iguais": 0, "semSinais": 0, "semTag": 0, "trivial": True})
        if situacao == "semTag":
            registro["semTag"] += 1
            return
        registro["ambos"] += 1
        registro["iguais"] += int(situacao in ("igual", "igualSemSinais"))
        registro["semSinais"] += int(situacao == "igualSemSinais")
        registro["trivial"] = registro["trivial"] and eh_trivial

    for (nota, xml_bruto), saida in zip(pares, saidas):
        xml = {}
        for caminho, valores in xml_bruto.items():
            tag = canonizar(caminho)
            if tag is None:
                sem_tag.add(caminho)
            xml.setdefault(tag or caminho, []).extend(valores)
        for valor in xml_bruto.get(f"{PREFIXO_DO_ANEXO}DPS/infDPS/verAplic", []):
            relatorio["verAplic"][valor] = relatorio["verAplic"].get(valor, 0) + 1
        json_da_nota = folhas_do_json(nota)
        valores_da_lib = {chave: [valor for valor in valores if valor not in ("", None)] for chave, valores in saida["valores"].items()}
        for erro in saida["erros"]:
            relatorio["errosDaLib"][erro] = relatorio["errosDaLib"].get(erro, 0) + 1

        def presente(candidato):
            tipo, nome = candidato.split(":", 1)
            if tipo == "json":
                return nome in json_da_nota
            return bool(valores_da_lib.get(nome)) and bool(dependencias.get(nome, set()) & set(json_da_nota))

        for tag, valores_xml in xml.items():
            relatorio["tags"].setdefault(tag, {"presente": 0})["presente"] += 1
            formas_xml = set().union(*(formas(valor) for valor in valores_xml))
            eh_trivial = all(trivial(valor) for valor in valores_xml)
            fontes = [(f"json:{caminho}", valores) for caminho, valores in json_da_nota.items()
                      if publicaveis is None or caminho in publicaveis]
            fontes += [(f"lib:{chave}", valores) for chave, valores in valores_da_lib.items() if presente(f"lib:{chave}")]
            for candidato, valores in fontes:
                resultado = comparar(valores, valores_xml, formas_xml)
                if resultado != "diferente" or candidato in propostas.get(tag, ()):
                    anotar(tag, candidato, resultado, eh_trivial)
        for tag, lista in propostas.items():
            if tag not in xml:
                for candidato in lista:
                    if presente(candidato):
                        relatorio["tags"].setdefault(tag, {"presente": 0})
                        anotar(tag, candidato, "semTag")

    for tag, registro in relatorio["tags"].items():
        registro["ligacoes"] = dict(sorted(
            (candidato, dados) for candidato, dados in candidatos.get(tag, {}).items()
            if candidato in propostas.get(tag, ()) or (dados["ambos"] and dados["iguais"] == dados["ambos"])
        ))
    relatorio["tags"] = dict(sorted(relatorio["tags"].items()))
    relatorio["caminhosSemTag"] = sorted(sem_tag)
    return relatorio


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--notas", required=True, type=Path)
    parser.add_argument("--api", required=True, type=Path)
    parser.add_argument("--lib", type=Path)
    parser.add_argument("--saida", type=Path)
    argumentos = parser.parse_args()
    documentacao = ler_documentacao(argumentos.api)
    leitura = json.loads(LEITURA_DOS_INSUMOS.read_text(encoding="utf-8"))
    sondagem = sondar(argumentos.lib, documentacao["campos"]) if argumentos.lib else leitura["sondagem"]["1.01"]
    publicaveis = set(documentacao["campos"]) | {campo for campos in dependencias_da_sondagem(sondagem).values() for campo in campos}
    agora = datetime.now(timezone.utc).isoformat(timespec="seconds")
    pares, resumo = ler_pares(argumentos.notas)
    relatorio = {"arquivos": resumo, "leiautes": {
        leiaute: {"geradoEm": agora, **conferir(do_leiaute, sondagem, argumentos.lib, publicaveis=publicaveis,
                                                esquema=ESQUEMA_RTC007 if leiaute == "1.02" else None)}
        for leiaute, do_leiaute in separar_por_leiaute(pares).items()}}
    texto = json.dumps(relatorio, ensure_ascii=False, indent=1) + "\n"
    if argumentos.saida:
        argumentos.saida.write_text(texto, encoding="utf-8")
    else:
        sys.stdout.write(texto)


if __name__ == "__main__":
    main()
