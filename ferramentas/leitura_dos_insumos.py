"""Lê os insumos internos do PlugNotas e do componente e guarda, em
leitura-dos-insumos.json, só o que a montagem do de-para usa: nomes de chave,
de campo e de dataset, números de linha, condições e tabelas de valores. Nenhum
trecho de código sai daqui.

Só quem tem os insumos roda esta parte. A montagem (plugnotas_nacional.py)
parte do arquivo gravado e roda com fontes públicas."""

import re

from leitura_componente import ler_componente
from leitura_da_lib import campos_lidos_pela_lib
from leitura_getrps import ler_getrps
from leitura_mapping import ler_mapping
from plugnotas_nacional import canonizador, sem_vez_no_leiaute
from sondar_lib import diagnosticar, sondar, sondar_com_rtc009

METODOS_DO_JAVASCRIPT = re.compile(r"\.(map|length|padStart|toString|trim)$")


def campos_fora_da_documentacao(pasta_da_lib, documentados):
    lidos = {campo for campo in campos_lidos_pela_lib(pasta_da_lib) if not METODOS_DO_JAVASCRIPT.search(campo)}
    conhecidos = lidos | set(documentados)
    return sorted(campo for campo in lidos - set(documentados)
                  if not any(outro.startswith((campo + ".", campo + "[")) for outro in conhecidos))


def ler_lib(pasta_da_lib, documentacao, extras):
    campos, fora_da_documentacao = {}, {}
    for leiaute in ("1.01", "1.02"):
        fora = sem_vez_no_leiaute(documentacao, leiaute)
        campos[leiaute] = {caminho: campo for caminho, campo in documentacao["campos"].items() if not fora(caminho)}
        fora_da_documentacao[leiaute] = [caminho for caminho in extras if not fora(caminho)]
    no_101 = sondar(pasta_da_lib, campos["1.01"], fora_da_documentacao["1.01"])
    esquema, no_102 = sondar_com_rtc009(pasta_da_lib, campos["1.02"], fora_da_documentacao["1.02"])
    return {"sondagem": {"1.01": no_101, "1.02": no_102}, "esquemaDaSondagem": {"1.02": esquema}}


def ler_insumos(fontes, documentacao, leiautes):
    extras = campos_fora_da_documentacao(fontes["lib"], documentacao["campos"])
    leitura = {
        **ler_lib(fontes["lib"], documentacao, extras),
        "getRps": list(ler_getrps(fontes["getRps"]).values()) if fontes.get("getRps") else [],
        "componente": {},
        "mapping": {},
    }
    relatorio = {"camposLidosForaDaDocumentacao": extras, "lib": diagnosticar(fontes["lib"], documentacao["campos"], extras), "componente": {}}
    if fontes.get("script") and fontes.get("mapeamento"):
        leitura["componente"]["1.01"], relatorio["componente"]["1.01"] = ler_componente(
            fontes["script"], fontes["mapeamento"], canonizador(leiautes["1.01"]))
    if fontes.get("mappingJson"):
        nomes_da_lib = {nome for chaves in leitura["sondagem"].values() for nome in chaves}
        leitura["mapping"], relatorio["mappingJson"] = ler_mapping(fontes["mappingJson"], nomes_da_lib, leiautes)
    return leitura, relatorio
