"""Lê o Mapping.json do Nacional, que liga cada chave da lib à tag do XML. É
insumo interno: entra por parâmetro, e só saem nomes de chave, tags do leiaute,
a forma do arquivo e contagens.

A estrutura do arquivo não é conhecida aqui. A leitura percorre o JSON e aceita
três formas, inclusive misturadas:

  árvore do XML com a chave da lib na folha
  chave da lib com o caminho do XML no valor
  registro com a chave e o caminho (ou grupo e tag) em campos separados

Caminho só vale quando aponta uma única tag do leiaute. O que não forma par vai
para o relatório, com a forma do arquivo, para ajustar a leitura."""

import json
import re
from itertools import permutations

from plugnotas_nacional import chave, eh_grupo, tags_da_dps

SEPARADOR = re.compile(r"[/\\.>|]+")
ENFEITE = re.compile(r"\[[^\]]*\]|[@{}$\s]")
TEXTOS_POR_REGISTRO = 8
NIVEIS_DA_FORMA = 4


def partes(texto):
    limpas = (ENFEITE.sub("", parte).rpartition(":")[2].lower() for parte in SEPARADOR.split(texto))
    return tuple(parte for parte in limpas if parte)


def forma(no, nivel=0):
    if isinstance(no, dict):
        exemplos = list(no.items())[:3] if nivel < NIVEIS_DA_FORMA else []
        return {"objeto": len(no), "exemplos": {nome: forma(filho, nivel + 1) for nome, filho in exemplos}}
    if isinstance(no, list):
        return {"lista": len(no), "primeiro": forma(no[0], nivel + 1) if no and nivel < NIVEIS_DA_FORMA else ""}
    if isinstance(no, str):
        return "texto com barra" if "/" in no else "texto com ponto" if "." in no else "texto"
    return "vazio" if no is None else "booleano" if isinstance(no, bool) else "número"


def blocos_de_texto(no, trilha=()):
    if isinstance(no, dict):
        textos = [(trilha + partes(nome), partes(filho)) for nome, filho in no.items() if isinstance(filho, str)]
        filhos = [(trilha + partes(nome), filho) for nome, filho in no.items() if not isinstance(filho, str)]
    elif isinstance(no, list):
        textos = [(trilha, partes(filho)) for filho in no if isinstance(filho, str)]
        filhos = [(trilha, filho) for filho in no if not isinstance(filho, str)]
    else:
        return
    if textos:
        yield trilha, textos
    for trilha_do_filho, filho in filhos:
        yield from blocos_de_texto(filho, trilha_do_filho)


class Leiaute:
    def __init__(self, entradas):
        self.nomes, self.finais = set(), {}
        for entrada in tags_da_dps(entradas):
            caminho = partes(chave(entrada))
            self.nomes.update(caminho)
            if not eh_grupo(entrada):
                for inicio in range(len(caminho)):
                    self.finais.setdefault(caminho[inicio:], set()).add(chave(entrada))

    def tag_do_caminho(self, caminho):
        conhecidas = [posicao for posicao, parte in enumerate(caminho) if parte in self.nomes]
        trecho = caminho[conhecidas[0]:conhecidas[-1] + 1] if conhecidas else ()
        for inicio in range(max(len(trecho) - 1, min(len(trecho), 1))):
            achadas = self.finais.get(trecho[inicio:], ())
            if len(achadas) == 1:
                return next(iter(achadas)), len(trecho) - inicio
        return None, 0


class ChavesDaLib:
    def __init__(self, nomes):
        self.por_final = {}
        for nome in nomes:
            self.por_final.setdefault(partes(nome)[-1], set()).add(nome)

    def citada_em(self, caminho, vizinhos):
        for parte in reversed(caminho):
            nomes = self.por_final.get(parte, set())
            if len(nomes) > 1:
                nomes = {nome for nome in nomes if set(partes(nome)[:-1]) & vizinhos}
            if len(nomes) == 1:
                return next(iter(nomes))
        return None


def par_do_registro(lados, chaves, leiaute):
    vizinhos = {parte for lado in lados for parte in lado}
    achados = []
    for posicao, lado in enumerate(lados):
        nome = chaves.citada_em(lado, vizinhos)
        outros = lados[:posicao] + lados[posicao + 1:]
        for caminho in [*outros, *(primeiro + segundo for primeiro, segundo in permutations(outros, 2))] if nome else []:
            tag, tamanho = leiaute.tag_do_caminho(caminho)
            if tag:
                achados.append((tamanho, tag, nome))
    maior = max(achados, default=(0,))[0]
    melhores = {(tag, nome) for tamanho, tag, nome in achados if tamanho == maior}
    return next(iter(melhores)) if len(melhores) == 1 else None


def pares_do_bloco(trilha, textos, chaves, leiaute):
    pares = [par for par in (par_do_registro([caminho, texto], chaves, leiaute) for caminho, texto in textos) if par]
    if pares or not 1 < len(textos) <= TEXTOS_POR_REGISTRO:
        return pares
    do_registro = par_do_registro([trilha, *(texto for _, texto in textos)], chaves, leiaute)
    return [do_registro] if do_registro else []


def ler_mapping(arquivo, nomes_da_lib, leiautes):
    documento = json.loads(arquivo.read_text(encoding="utf-8-sig"))
    blocos, chaves = list(blocos_de_texto(documento)), ChavesDaLib(nomes_da_lib)
    citadas = {nome for trilha, textos in blocos for par in textos for lado in par
               for nome in [chaves.citada_em(lado, set(trilha).union(*par))] if nome}
    elos = {}
    relatorio = {"forma": forma(documento), "textos": sum(len(textos) for _, textos in blocos),
                 "chavesDaLibForaDoArquivo": sorted(set(nomes_da_lib) - citadas), "leiautes": {}}
    for versao, entradas in leiautes.items():
        leiaute, por_tag = Leiaute(entradas), {}
        for trilha, textos in blocos:
            for tag, nome in pares_do_bloco(trilha, textos, chaves, leiaute):
                por_tag.setdefault(tag, set()).add(nome)
        elos[versao] = {tag: sorted(nomes) for tag, nomes in sorted(por_tag.items())}
        ligadas = set().union(*por_tag.values())
        relatorio["leiautes"][versao] = {"tags": len(por_tag), "chaves": len(ligadas), "chavesSemTag": sorted(citadas - ligadas)}
    return elos, relatorio
