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
from plugnotas_nacional import canonizador
from sondar_lib import sondar

METODOS_DO_JAVASCRIPT = re.compile(r"\.(map|length|padStart|toString|trim)$")


def campos_fora_da_documentacao(pasta_da_lib, documentados):
    lidos = {campo for campo in campos_lidos_pela_lib(pasta_da_lib) if not METODOS_DO_JAVASCRIPT.search(campo)}
    conhecidos = lidos | set(documentados)
    return sorted(campo for campo in lidos - set(documentados)
                  if not any(outro.startswith((campo + ".", campo + "[")) for outro in conhecidos))


def ler_insumos(fontes, documentacao, leiautes):
    extras = campos_fora_da_documentacao(fontes["lib"], documentacao["campos"])
    leitura = {
        "sondagem": {"1.01": sondar(fontes["lib"], documentacao["campos"], extras)},
        "getRps": list(ler_getrps(fontes["getRps"]).values()) if fontes.get("getRps") else [],
        "componente": {},
    }
    relatorio = {"camposLidosForaDaDocumentacao": extras, "componente": {}}
    if fontes.get("script") and fontes.get("mapeamento"):
        leitura["componente"]["1.01"], relatorio["componente"]["1.01"] = ler_componente(
            fontes["script"], fontes["mapeamento"], canonizador(leiautes["1.01"]))
    return leitura, relatorio
