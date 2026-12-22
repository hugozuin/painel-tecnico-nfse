"""Testa as ferramentas do de-para com fixtures sintéticas de testes/fixtures/gerador,
escritas do zero para o teste (nenhum trecho de insumo interno). Requer Node."""
import json
import shutil
import sys
import tempfile
import zipfile
from datetime import date
from pathlib import Path

import openpyxl
from openpyxl.cell.rich_text import CellRichText, TextBlock
from openpyxl.cell.text import InlineFont
from openpyxl.styles import Font

RAIZ = Path(__file__).resolve().parent.parent
FIXTURES = RAIZ / "testes" / "fixtures" / "gerador"
sys.path.insert(0, str(RAIZ / "ferramentas"))
sys.stdout.reconfigure(encoding="utf-8")

import atualizar_fontes
import gerar_definicoes as gerador
import leiaute_nacional
import tabelas_ibscbs
from conferir_notas import comparar, conferir, dependencias_da_sondagem, formas, ler_pares
from documentacao_api import ler_documentacao, nomes_no_xml, valores_da_descricao
from leitura_componente import ler_componente, ler_script
from leitura_getrps import ler_getrps
from leitura_planilhas import abrir_planilha, ler_leiaute, ler_regras
from leitura_xsd import ler_xsd
from sondar_lib import sondar

falhas = 0


def conferir_caso(titulo, condicao, extra=""):
    global falhas
    print(f"  {'ok  ' if condicao else 'FALHA'} {titulo} {'' if condicao else extra}")
    if not condicao:
        falhas += 1


def origem(dados, campo):
    return next((o for o in dados["origens"] if o["json"] == campo), None)


def tabela(dados, campo):
    return next((t for t in dados["tabelas"] if t["json"] == campo), None)


print("\n== documentação da API ==")
documentacao = ler_documentacao(FIXTURES / "api.json")
campos = documentacao["campos"]
conferir_caso("versão da especificação", documentacao["versao"] == "9.9.9-teste")
conferir_caso("lista vira caminho com []", "servico[].retido.valor" in campos and "servico[].codigo" in campos)
conferir_caso("referência resolvida", "prestador.telefone.ddd" in campos)
conferir_caso("valores tirados da descrição", campos["prestador.regime"]["valores"] == ["1", "2"])
conferir_caso("valores do enum", campos["servico[].modo"]["valores"] == ["1", "2"])
conferir_caso("padrão booleano", campos["servico[].retido.ativo"]["padrao"] == "false")
conferir_caso("nome citado com no XML", nomes_no_xml(campos["servico[].codigo"]["descricao"]) == [("cTeste", "")])
conferir_caso("sem nome quando a descrição não fala do XML", nomes_no_xml("Código do `cTeste`.") == [])
conferir_caso("valores com traço longo", valores_da_descricao(" * `01` – Um\n * 2 - Dois") == ["01", "2"])
conferir_caso("grupos e listas à parte dos campos", documentacao["grupos"]["servico"]["tipo"] == "array"
              and documentacao["grupos"]["servico[].valor"]["tipo"] == "object" and "servico[].valor" not in campos)

print("\n== o que a documentação diz da NT 009 ==")
documentacao_nt009 = ler_documentacao(FIXTURES / "api-nt009.json")
marcados = {**documentacao_nt009["grupos"], **documentacao_nt009["campos"]}


def marcas_de(caminho):
    return {marca: valor for marca, valor in marcados[caminho].items()
            if marca in ("naoAceito", "liberado", "soComRtc009", "valoresSoComRtc009", "recusadoComRtc009")}


def conferir_marcas(titulo, caminho, esperadas):
    conferir_caso(titulo, marcas_de(caminho) == esperadas, str(marcas_de(caminho)))


PAGAMENTO_NAO_ACEITO = {"naoAceito": {"item": "2.8", "detalhe": "Release 9, prevista para 24/12/2026 nos dois ambientes"}, "soComRtc009": True}
TROCA_DA_REDUCAO = {"recusadoComRtc009": {"quando": "", "substitutos": [
    "servico[].ibscbs.ajuste", "servico[].ibscbs.percentualAjuste", "servico[].ibscbs.valorAjuste"]}}
conferir_marcas("grupo ainda não aceito, com o item e o detalhe", "servico[].ibscbs.pagamentos", PAGAMENTO_NAO_ACEITO)
conferir_marcas("campo dentro do grupo herda a marca", "servico[].ibscbs.pagamentos[].numero", PAGAMENTO_NAO_ACEITO)
conferir_marcas("valor que já é aceito num campo não aceito", "servico[].ibscbs.finalidade",
                {"naoAceito": {"item": "2.2", "detalhe": "sem data de implantação", "exceto": ["0"]}})
conferir_marcas("grupo inteiro ignorado sem RTC009", "servico[].ibscbs.moveis[].descricao", {"soComRtc009": True})
conferir_marcas("recusado com RTC009, com os três substitutos", "reducao", TROCA_DA_REDUCAO)
conferir_marcas("a recusa do grupo vale para o que está dentro dele", "reducao[].referencia.endereco.cep", TROCA_DA_REDUCAO)
conferir_marcas("recusado só acima de zero", "servico[].valor.reducoes",
                {"recusadoComRtc009": {"quando": "maiorQueZero", "substitutos": ["servico[].ibscbs.valorAjuste"]}})
conferir_marcas("recusado só com valor diferente de zero, com substituto vizinho", "servico[].exterior.valorMoeda",
                {"recusadoComRtc009": {"quando": "diferenteDeZero", "substitutos": ["servico[].exterior.valorFatura"]}})
conferir_marcas("substituto citado depois da recusa, não antes", "servico[].exterior.numeroAntigo",
                {"recusadoComRtc009": {"quando": "", "substitutos": ["servico[].exterior.numeroNovo"]}})
conferir_marcas("liberado, com as duas datas", "servico[].exterior.numeroNovo",
                {"liberado": {"item": "2.12", "homologacao": "2026-11-24", "producao": "2026-12-08"}, "soComRtc009": True})
conferir_marcas("liberado só na homologação", "servico[].exterior.valorFatura",
                {"liberado": {"item": "2.12", "homologacao": "2026-11-24", "producao": ""}, "soComRtc009": True})
conferir_marcas("valor que só vale com RTC009", "servico[].exterior.modo", {"valoresSoComRtc009": ["5"]})
conferir_marcas("texto de um grupo sobre outro campo não marca o grupo", "servico[].ibscbs.imovel", {})
conferir_marcas("descrição ao lado da referência do esquema", "servico[].ibscbs.imovel.endereco.cep",
                {"recusadoComRtc009": {"quando": "", "substitutos": ["servico[].ibscbs.imovel.municipio"]}})
conferir_caso("nome no XML com o grupo em que fica", nomes_no_xml(marcados["servico[].ibscbs.imovel.municipio"]["descricao"]) == [("cMun", "imovel")])
conferir_caso("lista que vira um grupo e um item", nomes_no_xml(marcados["servico[].ibscbs.pagamentos"]["descricao"]) == [("gPagTeste", ""), ("pagTeste", "")])
conferir_caso("enviado no XML como", nomes_no_xml(marcados["servico[].ibscbs.finalidade"]["descricao"]) == [("finTeste", "")])

print("\n== sondagem das props ==")
sondagem = sondar(FIXTURES / "props", campos)
documento = sondagem["DocumentoPrestador"]
conferir_caso("cópia direta", origem(documento, "prestador.cpfCnpj")["modo"] == "copia")
contato = sondagem["ContatoPrestador"]
conferir_caso("concatenação de DDD e número",
              {o["json"] for o in contato["origens"] if o["modo"] == "concatenacao"} == {"prestador.telefone.ddd", "prestador.telefone.numero"})
regime = tabela(sondagem["RegimePrestador"], "prestador.regime")
conferir_caso("tabela de conversão", regime and regime["valores"]["1"] == "3" and regime["valores"]["2"] == "2" and regime["valores"]["ausente"] == "0", str(regime))
conferir_caso("arredondamento", origem(sondagem["ValorServico"], "servico[].valor.servico")["modo"] == "arredondamento")
data = origem(sondagem["DataServico"], "servico[].data")
conferir_caso("data com formato e fuso", data["modo"] == "data" and data["formato"] == "YYYY-MM-DD" and data["fuso"] == "-3", str(data))
imposto = sondagem["ValorImposto"]
proprio = origem(imposto, "servico[].proprio.valor")
retido = origem(imposto, "servico[].retido.valor")
conferir_caso("origem só no RTC007", {"tipo": "quando", "campo": "versaoEsquema", "valores": ["RTC007"]} in proprio["condicoes"])
conferir_caso("origem fora do RTC007", {"tipo": "exceto", "campo": "versaoEsquema", "valores": ["RTC007"]} in retido["condicoes"])
aliquota = origem(sondagem["AliquotaImposto"], "servico[].retido.aliquota")
conferir_caso("condição de valor acima de zero",
              any(c["campo"] == "servico[].retido.valor" and c["tipo"] == "exceto" and "0" in c["valores"] for c in aliquota["condicoes"]), str(aliquota))
retido_tabela = tabela(sondagem["Retido"], "servico[].retido.ativo")
conferir_caso("booleano em tabela", retido_tabela["valores"] == {"ausente": "1", "true": "2", "false": "1"}, str(retido_tabela))
soma = sondagem["SomaRetida"]
conferir_caso("soma de campos no RTC007",
              {o["json"] for o in soma["origens"] if o["modo"] == "soma"} == {"servico[].retido.a", "servico[].retido.b"}, str(soma))
conferir_caso("exige número", sondagem["ModoServico"]["exigeNumero"] == ["servico[].modo"])
conferir_caso("linha da chave", sondagem["ValorServico"]["linha"].startswith("servico.js:"))

print("\n== conferência de notas ==")
pares = ler_pares(FIXTURES / "notas")
conferir_caso("par escolhe a nota mais parecida com o XML", len(pares) == 1 and pares[0][0]["prestador"]["cpfCnpj"] == "DOCUMENTO-FICTICIO")
relatorio = conferir(pares, FIXTURES / "props", dependencias_da_sondagem(sondagem),
                     {"NFSe/infNFSe/DPS/infDPS/prest/regTrib/regEspTrib": {"lib:RegimePrestador"}})
tags = relatorio["tags"]
fone = tags["NFSe/infNFSe/DPS/infDPS/prest/fone"]["ligacoes"]
conferir_caso("concatenação confirmada pela lib", fone.get("lib:ContatoPrestador", {}).get("iguais") == 1, str(fone))
conferir_caso("valor numérico igual com casas diferentes",
              tags["NFSe/infNFSe/DPS/infDPS/valores/vServPrest/vServ"]["ligacoes"]["json:servico[].valor.servico"]["iguais"] == 1)
regime_notas = tags["NFSe/infNFSe/DPS/infDPS/prest/regTrib/regEspTrib"]["ligacoes"]["lib:RegimePrestador"]
conferir_caso("código curto proposto é avaliado e marcado como trivial", regime_notas["iguais"] == 1 and regime_notas["trivial"], str(regime_notas))
descricao = tags["NFSe/infNFSe/DPS/infDPS/serv/cServ/xDescServ"]["ligacoes"]["json:servico[].discriminacao"]
conferir_caso("texto igual sem sinais", descricao["iguais"] == 1 and descricao["semSinais"] == 1, str(descricao))
conferir_caso("versão e verAplic do XML", relatorio["leiaute"] == {"versaoDps": {"1.01": 1}, "verAplic": {"TESTE_1": 1}})
texto_do_relatorio = json.dumps(relatorio, ensure_ascii=False)
conferir_caso("relatório sem valores das notas", not any(valor in texto_do_relatorio for valor in ("DOCUMENTO-FICTICIO", "4439990000", "Linha um", "150.5")))
conferir_caso("formas: CNPJ com máscara", "d:12345678000100" in formas("12.345.678/0001-00"))
conferir_caso("comparar texto com sinais", comparar(["Olá, mundo"], ["Ola mundo"], set()) == "igualSemSinais")

print("\n== getRps.js ==")
getrps = ler_getrps(FIXTURES / "getRps.js")
conferir_caso("valor padrão com campo", getrps["numero"]["json"] == ["rps.numero"])
conferir_caso("ramo por padrão ignorado", getrps["valor"]["json"] == ["servico[].valor.bruto"], str(getrps["valor"]))
conferir_caso("primeiro serviço", "primeiroServico" in getrps["valor"]["marcas"])
conferir_caso("soma dos serviços por variável local", getrps["retido"]["json"] == ["servico[].retido.quantia"] and "soma" in getrps["retido"]["marcas"], str(getrps["retido"]))
conferir_caso("item de lista", getrps["lista[].codigoitem"]["json"] == ["servico[].itens[].codigo"], str(getrps.get("lista[].codigoitem")))
conferir_caso("valor fixo sem campo fica de fora", "semorigem" not in getrps)

print("\n== script e mapeamento do componente (apoio) ==")
setters = ler_script(FIXTURES / "LoadEnvio.txt")
conferir_caso("case em várias linhas liga o campo do TX2", "TipoTeste" in setters["CSTTeste"]["fontes"], str(setters["CSTTeste"]))
entradas_falsas = [
    {"caminho": "NFSe/infNFSe/DPS/infDPS/trib/", "tag": "CST"},
    {"caminho": "NFSe/infNFSe/DPS/infDPS/prest/", "tag": "xNome"},
    {"caminho": "NFSe/infNFSe/DPS/infDPS/", "tag": "finNFSe"},
]
componente, relatorio_componente = ler_componente(FIXTURES / "LoadEnvio.txt", FIXTURES / "Mapping.txt", gerador.canonizador(entradas_falsas))
conferir_caso("nome do dataset sem diferenciar maiúsculas", componente["NFSe/infNFSe/DPS/infDPS/trib/CST"]["tx2"] == ["TipoTeste"])
conferir_caso("caminho do leiaute anterior pela NT 009",
              componente["NFSe/infNFSe/DPS/infDPS/finNFSe"].get("caminhoNoComponente") == "NFSe/infNFSe/DPS/infDPS/IBSCBS/finNFSe")

print("\n== equivalência da NT 009 ==")
minusculas = {c.lower(): c for c in [
    "NFSe/infNFSe/DPS/infDPS/finNFSe",
    "NFSe/infNFSe/DPS/infDPS/valores/vAjusteBC/documentos/docAjusteBC/fornec/CNPJ",
    "NFSe/infNFSe/DPS/infDPS/valores/vAjusteBC/documentos/docAjusteBC/tpAjusteBC",
]}
conferir_caso("finNFSe", gerador.equivalente_na_nt009("NFSe/infNFSe/DPS/infDPS/IBSCBS/finNFSe", minusculas)[1] == "2.2")
conferir_caso("fornecedor da dedução",
              gerador.equivalente_na_nt009("NFSe/infNFSe/DPS/infDPS/valores/vDedRed/documentos/docDedRed/fornec/CNPJ", minusculas)
              == ("NFSe/infNFSe/DPS/infDPS/valores/vAjusteBC/documentos/docAjusteBC/fornec/CNPJ", "2.3"))
conferir_caso("tipo do reembolso vira tipo de ajuste",
              gerador.equivalente_na_nt009("NFSe/infNFSe/DPS/infDPS/IBSCBS/valores/gReeRepRes/documentos/tpReeRepRes", minusculas)[0]
              == "NFSe/infNFSe/DPS/infDPS/valores/vAjusteBC/documentos/docAjusteBC/tpAjusteBC")
conferir_caso("sem equivalente quando o destino não existe",
              gerador.equivalente_na_nt009("NFSe/infNFSe/DPS/infDPS/IBSCBS/imovel/end/endExt/cEndPost", minusculas) == (None, None))

print("\n== decisão da ligação ==")
tipo_retencao = {"tag": "tpRetISSQN", "titulo": "Tipo de retencao do ISSQN", "descricao": "1 - Não Retido;\n2 - Retido pelo Tomador;\n3 - Retido pelo Intermediario;"}
ambiente = {"tag": "tpAmb", "titulo": "Identificação do tipo de ambiente", "descricao": "1 - Produção;\n2 - Homologação;"}
conferir_caso("semelhança pelo nome", gerador.semelhanca("TipoRetIss", tipo_retencao) >= 2)
conferir_caso("palavra genérica não conta", gerador.semelhanca("TipoRetIss", ambiente) == 0)
conferir_caso("códigos da descrição", gerador.codigos_do_leiaute(tipo_retencao) == {"1", "2", "3"})
dominio_ok = {"tabelas": [{"json": "a", "valores": {"true": "2", "false": "1"}}]}
dominio_fora = {"tabelas": [{"json": "a", "valores": {"1": "4", "2": "1"}}]}
conferir_caso("saídas dentro do domínio", gerador.dentro_do_dominio(dominio_ok, {"1", "2", "3"}))
conferir_caso("saída fora do domínio", not gerador.dentro_do_dominio(dominio_fora, {"1", "2", "3"}))
ligacoes = {
    "lib:TipoRetIss": {"ambos": 11, "iguais": 11, "trivial": True},
    "lib:TipoTributacaoIss": {"ambos": 9, "iguais": 9, "trivial": True},
    "json:servico[].quantidade": {"ambos": 6, "iguais": 6, "trivial": True},
}
conferir_caso("código curto escolhido pelo nome", gerador.escolher_descobertas(list(ligacoes), ligacoes, tipo_retencao, {}) == ["lib:TipoRetIss"])
conferir_caso("código curto sem semelhança não liga", gerador.escolher_descobertas(list(ligacoes), ligacoes, ambiente, {}) == [])
cidades = {
    "json:cidadePrestacao.codigo": {"ambos": 8, "iguais": 8, "trivial": False},
    "lib:CodigoCidadeTomador": {"ambos": 6, "iguais": 6, "trivial": False},
}
conferir_caso("valor longo fica com quem aparece em mais notas",
              gerador.escolher_descobertas(list(cidades), cidades, {"tag": "cLocPrestacao", "titulo": "Local da prestação"}, {}) == ["json:cidadePrestacao.codigo"])

copias = [{"plugnotas": {"jsonCopiaDireta": ["prestador.cpfCnpj", "servico[].codigo"]}}, {"plugnotas": {"jsonCopiaDireta": ["prestador.cpfCnpj"]}}]
gerador.manter_copia_direta_so_com_tag_unica(copias)
conferir_caso("cópia direta só quando o campo alimenta uma única tag",
              copias[0]["plugnotas"]["jsonCopiaDireta"] == ["servico[].codigo"] and copias[1]["plugnotas"]["jsonCopiaDireta"] == [])

entradas, relatorio_geracao, _ = gerador.gerar_de_para(RAIZ / "fontes" / "nacional", {})
conferir_caso("sem lib, só o lado do Nacional", all("plugnotas" not in e for e in entradas))
conferir_caso("leiaute anterior marcado pela NT 009",
              any(item["fonte"] == "NT 009, item 2.2" for e in entradas for item in e.get("leiauteAnterior", [])))

print("\n== leitura do XSD ==")
XSD_DA_RAIZ = """<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema"><xs:element name="NFSe" type="TCNota"/></xs:schema>"""
XSD_DOS_GRUPOS = """<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema" xmlns:ds="http://www.w3.org/2000/09/xmldsig#">
<xs:complexType name="TCNota"><xs:sequence>
  <xs:element name="cSituacao" type="TSSituacao"><xs:annotation><xs:documentation>Situação   da
    nota.</xs:documentation></xs:annotation></xs:element>
  <xs:choice><xs:element name="CNPJ" type="TSCNPJ"/><xs:sequence><xs:element name="CPF" type="TSCPF"/></xs:sequence></xs:choice>
  <xs:element name="item" minOccurs="0" maxOccurs="unbounded"><xs:complexType><xs:sequence>
    <xs:element name="valor" type="TSCurto" maxOccurs="99"/></xs:sequence><xs:attribute name="ordem" type="TSCPF"/></xs:complexType></xs:element>
  <xs:element name="nota" type="TCNota" minOccurs="0"/>
  <xs:element ref="ds:Signature"/></xs:sequence>
  <xs:attribute name="versao" type="TSCurto" use="required"/></xs:complexType></xs:schema>"""
XSD_DOS_TIPOS = """<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema">
<xs:simpleType name="TSTexto"><xs:restriction base="xs:string"><xs:minLength value="1"/><xs:maxLength value="60"/></xs:restriction></xs:simpleType>
<xs:simpleType name="TSCurto"><xs:restriction base="TSTexto"><xs:maxLength value="10"/></xs:restriction></xs:simpleType>
<xs:simpleType name="TSCPF"><xs:restriction base="xs:string"><xs:pattern value="[0-9]{11}"/></xs:restriction></xs:simpleType>
<xs:simpleType name="TSCNPJ"><xs:restriction base="xs:string"><xs:pattern value="[0-9A-Z]{14}"/></xs:restriction></xs:simpleType>
<xs:simpleType name="TSSituacao"><xs:restriction base="xs:string"><xs:enumeration value="0"/><xs:enumeration value="1"/></xs:restriction></xs:simpleType></xs:schema>"""
pasta_do_xsd = Path(tempfile.mkdtemp(prefix="teste-xsd-"))
try:
    with zipfile.ZipFile(pasta_do_xsd / "esquemas.zip", "w") as pacote:
        for versao in ("1.9", "1.10"):
            pacote.writestr(f"Schemas/{versao}/NFSe_v{versao}.xsd", XSD_DA_RAIZ if versao == "1.10" else "<invalido/>")
            pacote.writestr(f"Schemas/{versao}/tiposComplexos_v{versao}.xsd", XSD_DOS_GRUPOS)
            pacote.writestr(f"Schemas/{versao}/tiposSimples_v{versao}.xsd", XSD_DOS_TIPOS)
            pacote.writestr(f"Schemas/{versao}/tiposCnc_v{versao}.xsd", XSD_DOS_TIPOS.replace("[0-9]{11}", "outro cadastro"))
    with zipfile.ZipFile(pasta_do_xsd / "vazio.zip", "w") as pacote:
        pacote.writestr("CNC_v1.00.xsd", XSD_DA_RAIZ)
    esquema = ler_xsd(pasta_do_xsd / "esquemas.zip")
    tags_do_xsd = {tag["caminho"] + tag["tag"]: tag for tag in esquema["tags"]}
    conferir_caso("vale a versão mais nova do zip, comparada como número", esquema["versao"] == "1.10", esquema["versao"])
    conferir_caso("caminhos na ordem do esquema, atributos primeiro e sem repetir tipo que contém a si mesmo",
                  list(tags_do_xsd) == ["NFSe", "NFSe/versao", "NFSe/cSituacao", "NFSe/CNPJ", "NFSe/CPF", "NFSe/item", "NFSe/item/ordem",
                                        "NFSe/item/valor", "NFSe/nota", "NFSe/Signature"], str(list(tags_do_xsd)))
    conferir_caso("ocorrência, inclusive ilimitada e de atributo",
                  [tags_do_xsd[f"NFSe/{nome}"]["ocorrencia"] for nome in ("cSituacao", "item", "item/valor", "item/ordem", "versao")]
                  == ["1-1", "0-N", "1-99", "0-1", "1-1"])
    conferir_caso("escolha marca também a sequência de dentro dela",
                  [caminho for caminho, tag in tags_do_xsd.items() if tag.get("escolha")] == ["NFSe/CNPJ", "NFSe/CPF"])
    conferir_caso("documentação em uma linha só", tags_do_xsd["NFSe/cSituacao"]["documentacao"] == "Situação da nota.")
    conferir_caso("valores, formato e limite herdado do tipo de origem",
                  tags_do_xsd["NFSe/cSituacao"]["valores"] == ["0", "1"] and tags_do_xsd["NFSe/CNPJ"]["formatos"] == ["[0-9A-Z]{14}"]
                  and (tags_do_xsd["NFSe/versao"]["tamanhoMinimo"], tags_do_xsd["NFSe/versao"]["tamanhoMaximo"]) == ("1", "10"), str(tags_do_xsd["NFSe/versao"]))
    conferir_caso("grupo e assinatura sem tipo simples",
                  tags_do_xsd["NFSe/item"]["grupo"] and tags_do_xsd["NFSe/Signature"]["grupo"] and "base" not in tags_do_xsd["NFSe/Signature"])
    conferir_caso("esquema do CNC fica de fora", tags_do_xsd["NFSe/CPF"]["formatos"] == ["[0-9]{11}"])
    try:
        ler_xsd(pasta_do_xsd / "vazio.zip")
        conferir_caso("zip sem o esquema da NFS-e para com erro", False)
    except ValueError as erro:
        conferir_caso("zip sem o esquema da NFS-e para com erro", "NFSe_v" in str(erro))
finally:
    shutil.rmtree(pasta_do_xsd)

print("\n== leitura das planilhas pelo cabeçalho ==")
RISCADA = Font(strike=True)


def planilha_ficticia(arquivo, titulos_do_leiaute=("#", "CAMPO", "CAMINHO NO XML", "ELE", "TIPO", "OCOR.", "TAM.", "DESCRIÇÃO", "NOTAS\nEXPLICATIVAS")):
    livro = openpyxl.Workbook()
    leiaute = livro.active
    leiaute.title = "LEIAUTE DPS_NFS-e 9.99"
    leiaute.append(titulos_do_leiaute)
    leiaute.append((1, "cSituacao", "Nota / infNota", "E", "N", "1-1", "1", "Situação da nota:\n0 - Normal", "-"))
    leiaute.append((2, "vAntigo", "Nota/infNota/", "E", "N", "0-1", "1", "Campo retirado", "-"))
    leiaute["B3"].font = RISCADA
    leiaute.append((3, "xNome", "Nota/infNota/", "E", "C", "1-1", "150", CellRichText("Nome ", TextBlock(InlineFont(strike=True), "completo "), "da pessoa"), "-"))
    regras = livro.create_sheet("RN DPS_NFS-e 9.99")
    regras.append(("#", "CAMINHO NO XML", "CAMPO", "REGRAS DE NEGÓCIO PARA A NOTA", None, None, None, None, "NÍVEL DA REGRA",
                   "EMISSORES PÚBLICOS NACIONAIS", None, "ADN NFS-e", "OBSERVAÇÕES DE NEGÓCIO"))
    regras.append((None, None, None, "Níveis", None, None, None, None, None, "BLOCO ANTIGO", "PRESTADOR", "COMPARTILHADAS", None))
    regras.append((None, None, None, "REGRAS DE NEGÓCIO", "APLIC.", "EFEITO", "CÓD. ERRO", "MSG. ERRO"))
    regras.append((1, "Nota/infNota/", "cSituacao", "Deve ser zero.", "Obrig.", "Rej.", "E9001", "Situação inválida.", 1, "V", "V", "V", "-"))
    regras.append((None, None, None, "Só vale no compartilhamento.", "Obrig.", "Rej.", "E9002", "Recusada.", 2, "V", "X", "V", "Uma observação."))
    regras.append((2, "Nota/infNota/", "xNome", "Regra retirada.", "Obrig.", "Rej.", "E9003", "Sai.", 1, "V", "V", "V", "-"))
    regras["D6"].font = RISCADA
    regras.append((None, None, None, "Regra sem execução.", "Obrig.", "Rej.", "E9004", "Não executada.", 1, "V", "X", "X", "-"))
    regras.append((None, None, None, "Regra sem marca.", "Obrig.", "Rej.", "E9005", "Sem marca.", 1, "V", None, None, "-"))
    for faixa in ("B1:B3", "C1:C3", "D1:H1", "I1:I3", "J1:K1", "M1:M3", "B4:B5", "C4:C5", "B6:B8", "C6:C8"):
        regras.merge_cells(faixa)
    regras.column_dimensions["J"].hidden = True
    livro.save(arquivo)


pasta_da_planilha = Path(tempfile.mkdtemp(prefix="teste-planilha-"))
try:
    planilha_ficticia(pasta_da_planilha / "anexo.xlsx")
    livro_ficticio = abrir_planilha(pasta_da_planilha / "anexo.xlsx")
    linhas_do_leiaute = ler_leiaute(livro_ficticio)
    conferir_caso("colunas achadas pelo título, em outra ordem", linhas_do_leiaute[0] == {
        "caminho": "Nota/infNota/", "tag": "cSituacao", "elemento": "E", "tipo": "N", "ocorrencia": "1-1", "tamanho": "1",
        "descricao": "Situação da nota:\n0 - Normal", "notas": ""}, str(linhas_do_leiaute[0]))
    conferir_caso("tag tachada não entra, e trecho tachado sai da descrição",
                  [linha["tag"] for linha in linhas_do_leiaute] == ["cSituacao", "xNome"] and linhas_do_leiaute[1]["descricao"] == "Nome da pessoa",
                  str(linhas_do_leiaute))
    regras_lidas = ler_regras(livro_ficticio)
    conferir_caso("regra tachada não entra, e a célula mesclada vale para as linhas dela",
                  [(regra["codigo"], regra["caminho"] + regra["tag"]) for regra in regras_lidas]
                  == [("E9001", "Nota/infNota/cSituacao"), ("E9002", "Nota/infNota/cSituacao"), ("E9004", "Nota/infNota/xNome"), ("E9005", "Nota/infNota/xNome")],
                  str(regras_lidas))
    conferir_caso("execução lida só das colunas visíveis", [regra["execucao"] for regra in regras_lidas] == ["sefin", "adn", "nenhuma", "semMarca"],
                  str([regra["execucao"] for regra in regras_lidas]))
    conferir_caso("nível, mensagem e observação da regra",
                  (regras_lidas[1]["nivel"], regras_lidas[1]["mensagem"], regras_lidas[1]["observacao"]) == ("2", "Recusada.", "Uma observação."))
    planilha_ficticia(pasta_da_planilha / "outro-cabecalho.xlsx", ("#", "CAMPO", "CAMINHO NO XML", "ELE", "TIPO", "OCOR.", "TAMANHO", "DESCRIÇÃO", "NOTAS"))
    try:
        ler_leiaute(abrir_planilha(pasta_da_planilha / "outro-cabecalho.xlsx"))
        conferir_caso("cabeçalho que muda para com o nome da aba e das colunas", False)
    except ValueError as erro:
        conferir_caso("cabeçalho que muda para com o nome da aba e das colunas",
                      all(trecho in str(erro) for trecho in ("LEIAUTE DPS_NFS-e 9.99", "'TAM.'", "'NOTAS EXPLICATIVAS'")), str(erro))
    livro_ficticio.create_sheet("LEIAUTE DPS_NFS-e 9.98")
    try:
        ler_leiaute(livro_ficticio)
        conferir_caso("duas abas de leiaute param a leitura", False)
    except ValueError as erro:
        conferir_caso("duas abas de leiaute param a leitura", "achei 2" in str(erro), str(erro))
finally:
    shutil.rmtree(pasta_da_planilha)

print("\n== tabelas do IBS e da CBS ==")
CABECALHO_DO_INDOP = list(tabelas_ibscbs.COLUNAS_DO_INDOP.values())


def livro_com(nome_da_aba, linhas):
    livro = openpyxl.Workbook()
    livro.active.title = nome_da_aba
    for linha in linhas:
        livro.active.append(linha)
    return livro


def erro_de(chamada):
    try:
        chamada()
    except ValueError as erro:
        return str(erro)
    return ""


atuais, rotulos = tabelas_ibscbs.ler_indop(livro_com("cIndOp Teste", [
    ["Nota no topo"], CABECALHO_DO_INDOP[::-1], ["S", "", "Obs", "Art. 1", "Local novo", "Fruição", "Tipo A", 10101],
    ["", "", "", "", "Local", "Fruição", "Tipo B", "10102"], ["", "", "", "", "", "", "Título de grupo", "Grupo"],
]), "cIndOp", tabelas_ibscbs.COLUNAS_DO_INDOP)
conferir_caso("indOp lido pelo título, com seis dígitos e em qualquer ordem de coluna",
              list(atuais) == ["010101", "010102"] and atuais["010101"]["local"] == "Local novo" and atuais["010101"]["indNFSe"] == "S", str(atuais))
conferir_caso("rótulos saem da planilha", rotulos["dispositivoLegal"] == "Dispositivo Legal: LC 214/2025" and "codigo" not in rotulos)
conferir_caso("coluna que some do anexo VII para a geração", "Observação" in erro_de(lambda: tabelas_ibscbs.ler_indop(
    livro_com("cIndOp Teste", [[titulo for titulo in CABECALHO_DO_INDOP if titulo != "Observação"]]), "cIndOp", tabelas_ibscbs.COLUNAS_DO_INDOP)))
conferir_caso("anexo VII sem nenhum código para a geração", "nenhum código" in erro_de(
    lambda: tabelas_ibscbs.ler_indop(livro_com("cIndOp Teste", [CABECALHO_DO_INDOP]), "cIndOp", tabelas_ibscbs.COLUNAS_DO_INDOP)))
tabelas_ibscbs.comparar_indop(atuais, {"010101": {**atuais["010101"], "local": "Local antigo", "tipoOperacao": "TIPO  A"}})
conferir_caso("só a célula que mudou entra em antes, sem diferenciar maiúscula nem espaço", atuais["010101"].get("antes") == {"local": "Local antigo"}, str(atuais["010101"]))
conferir_caso("código sem versão anterior é novo", atuais["010102"].get("novo") is True and "novo" not in atuais["010101"])
TROCA = [["01/01/2026 até 31/12/2026", "à partir de 01/01/2027", "Código indOp"], ["V", "V", "010101"], ["X", "V", "010102"], ["V", "X", "010103"], ["", "", "Grupo"]]
conferir_caso("troca da tabela com a data de corte", tabelas_ibscbs.ler_troca_da_tabela(livro_com("CÓDIGO_INDICADOR_OPERAÇÃO_X", TROCA))
              == ({"010101": "mantido", "010102": "entra", "010103": "sai"}, "2027-01-01"))
TROCA_SEM_DATA = [["01/01/2026 até DD/MM/AAAA", "à partir de DD/MM/AAAA", "Código indOp"], *TROCA[1:]]
conferir_caso("data de corte em branco fica vazia", tabelas_ibscbs.ler_troca_da_tabela(livro_com("CÓDIGO_INDICADOR_OPERAÇÃO_X", TROCA_SEM_DATA))[1] == "")
conferir_caso("troca sem as colunas de vigência para a geração", "antes e de depois" in erro_de(
    lambda: tabelas_ibscbs.ler_troca_da_tabela(livro_com("CÓDIGO_INDICADOR_OPERAÇÃO_X", [["Antes", "Depois", "Código indOp"], *TROCA[1:]]))))

COLUNAS_DO_VIII = list(tabelas_ibscbs.COLUNAS_DA_CORRELACAO.values())
RELACAO = ["01.01", "Análise", "1.01", "Projeto (de florestas)", 9, "Fator R", 100301, "Domicílio", 1, "Integral"]
relacoes, diferentes = tabelas_ibscbs.ler_correlacao(livro_com("tabela geral", [
    COLUNAS_DO_VIII, RELACAO, RELACAO, [*RELACAO[:3], "Projeto", *RELACAO[4:8], "200043", "Reduzida"], ["", "", "1.02", "Sem item", "", "", "", "", "", ""],
    ["", "", "", "", "", "", "", "Rodapé", "", ""],
]))
conferir_caso("relação sem repetir, com códigos de seis dígitos e linha sem item",
              relacoes["relacoes"] == [["01.01", "1.01", "9", "100301", 0, "000001"], ["01.01", "1.01", "9", "100301", 0, "200043"], ["", "1.02", "", "", -1, ""]],
              str(relacoes["relacoes"]))
conferir_caso("nome geral vence o nome com complemento, e a diferença vai para o relatório", relacoes["nbs"]["1.01"] == "Projeto" and diferentes == ["NBS 1.01"])
conferir_caso("coluna que some do anexo VIII para a geração", "COD_ATIV_SN" in erro_de(lambda: tabelas_ibscbs.ler_correlacao(
    livro_com("tabela geral", [[titulo for titulo in COLUNAS_DO_VIII if titulo not in ("COD_ATIV_SN", "DESCRIÇÃO ATIV_SN")]]))))
conferir_caso("anexo VIII sem relação para a geração", "nenhuma relação" in erro_de(lambda: tabelas_ibscbs.ler_correlacao(livro_com("tabela geral", [COLUNAS_DO_VIII]))))


def classificacoes_de(cst, **valores):
    registro = {"CodClassTrib": "000009", "NomeClassTrib": "Nome completo", "NomeReduzido": "Nome", "PercRedIbs": 0.0, "PercRedCbs": 0.0, "IndNfse": True,
                "DthIniVig": "2026-01-01T00:00:00", "DthFimVig": None, **valores}
    with tempfile.NamedTemporaryFile("w", suffix=".json", encoding="utf-8") as arquivo:
        json.dump([{"Cst": cst, "NomeCst": "Fictício", "IndExigeTrib": False, "ClassificacoesTributarias": [registro]}], arquivo)
        arquivo.flush()
        return tabelas_ibscbs.ler_classificacoes(Path(arquivo.name))


conferir_caso("CST com o indicador e cClassTrib só com o que tem valor", classificacoes_de("000") == (
    {"000": {"nome": "Fictício", "exigeGrupo": False}}, {"000009": {"nome": "Nome completo", "nfse": True, "desde": "2026-01-01", "resumo": "Nome"}}))
conferir_caso("cClassTrib com fim de vigência e redução, sem repetir o nome no resumo", classificacoes_de(
    "000", NomeReduzido="Nome completo", PercRedIbs=60.0, DthFimVig="2026-02-01T00:00:00")[1]["000009"]
    == {"nome": "Nome completo", "nfse": True, "desde": "2026-01-01", "ate": "2026-02-01", "reducaoIbs": 60.0})
conferir_caso("cClassTrib de outro CST para a geração", "não começa com o CST 200" in erro_de(lambda: classificacoes_de("200")))
regra = tabelas_ibscbs.ler_regra_dos_indop(livro_com("REGRA NOVA", [
    ["Título", "Título", "Título"], ["ONEROSA", "EXTERIOR", "EXTERIOR"], ["ONEROSA", "NÃO", "SIM"], ["SIM", "100101", "100102"]]))
conferir_caso("regra dos indOp com título e colunas de duas linhas", regra == {
    "titulo": "Título", "colunas": ["ONEROSA", "EXTERIOR: NÃO", "EXTERIOR: SIM"], "linhas": [["SIM", "100101", "100102"]]}, str(regra))
conferir_caso("regra dos indOp sem código para a geração", "nenhum código" in erro_de(lambda: tabelas_ibscbs.ler_regra_dos_indop(livro_com("REGRA NOVA", [["Título"]]))))

print("\n== montagem dos leiautes ==")
RAIZ_FICTICIA = "NFSe/infNFSe/"


def tag_do_xsd(caminho, ocorrencia="1-1", **tipo):
    pai, _, nome = (RAIZ_FICTICIA + caminho).rpartition("/")
    return {"caminho": pai + "/", "tag": nome, "ocorrencia": ocorrencia, "documentacao": f"Documentação de {nome}.", "grupo": tipo.pop("grupo", not tipo), **tipo}


def linha_da_planilha(caminho, ocorrencia="1-1", tipo="C", tamanho="1-60", descricao="Descrição.", elemento="E"):
    pai, _, nome = (RAIZ_FICTICIA + caminho).rpartition("/")
    return {"caminho": pai + "/", "tag": nome, "elemento": elemento, "tipo": tipo, "ocorrencia": ocorrencia, "tamanho": tamanho,
            "descricao": descricao, "notas": ""}


def regra_da_planilha(caminho, codigo, texto_da_regra, execucao="sefin", observacao=""):
    pai, _, nome = (RAIZ_FICTICIA + caminho).rpartition("/")
    return {"caminho": pai + "/", "tag": nome, "codigo": codigo, "regra": texto_da_regra, "mensagem": "Mensagem.", "aplicacao": "Obrig.",
            "efeito": "Rej.", "nivel": "1", "observacao": observacao, "execucao": execucao}


TEXTO_60 = {"base": "string", "tamanhoMinimo": "1", "tamanhoMaximo": "60"}
UM_DIGITO = {"base": "string", "valores": ["0", "1"]}
xsd_novo = [
    tag_do_xsd("pessoa", grupo=True), tag_do_xsd("pessoa/xNome", "0-1", **{**TEXTO_60, "tamanhoMaximo": "300"}),
    tag_do_xsd("pessoa/end", grupo=True), tag_do_xsd("pessoa/end/xRua", **TEXTO_60), tag_do_xsd("pessoa/IM", "0-1", **TEXTO_60),
    tag_do_xsd("comercio", grupo=True), tag_do_xsd("comercio/mdModo", **UM_DIGITO), tag_do_xsd("comercio/xPais", **TEXTO_60),
    tag_do_xsd("finalidade", base="string", valores=["0"]),
    tag_do_xsd("ajuste", "0-1", grupo=True), tag_do_xsd("ajuste/documento", grupo=True), tag_do_xsd("ajuste/documento/vTotal", base="string", formatos=["0|[1-9]{1}[0-9]{0,14}(\\.[0-9]{2})?"]),
    tag_do_xsd("cChave", base="string", formatos=["[0-9A-Z]{14}"]),
]
planilha_nova = [
    linha_da_planilha("pessoa", tipo="", tamanho="", elemento="G"), linha_da_planilha("pessoa/xNome", tamanho="150", descricao="Nome da pessoa: completo."),
    linha_da_planilha("pessoa/end", tipo="", tamanho=""), linha_da_planilha("pessoa/xRua"),
    linha_da_planilha("comercio", tipo="", tamanho=""), linha_da_planilha("comercio/cOutroNome", tipo="N", tamanho="1", descricao="0 - Não\n1 - Sim"),
    linha_da_planilha("comercio/xPais"),
    linha_da_planilha("finalidade", tipo="N", tamanho="1", descricao="Finalidade da nota\n\n0 - Regular\n1 - Ajuste\n2 - Outra"),
    linha_da_planilha("ajuste", "0-1", tipo="", tamanho=""), linha_da_planilha("ajuste/documento", tipo="", tamanho=""),
    linha_da_planilha("ajuste/documento/vTotal", tipo="N", tamanho="1-15V2"), linha_da_planilha("cChave", tipo="N", tamanho="14"),
]
regras_novas = [
    regra_da_planilha("pessoa/xNome", "E9001", "O nome é obrigatório."), regra_da_planilha("pessoa/xRua", "E9002", "A rua é obrigatória."),
    regra_da_planilha("documento/vTotal", "E9003", "O total deve ser maior que zero.", "adn"),
    regra_da_planilha("finalidade", "E9004", "Texto novo da regra.", observacao="Veja https://api.interna.serpro/dados?x=1 antes."),
    regra_da_planilha("cChave", "E9006", "Mesmo texto com outro código."), regra_da_planilha("semTagNenhuma", "E9007", "Regra perdida."),
]
novo, relatorio_novo = leiaute_nacional.montar(xsd_novo, planilha_nova, regras_novas)
por_caminho = {(e["caminho"] + e["tag"]).removeprefix(RAIZ_FICTICIA): e for e in novo}
conferir_caso("o XSD dá o nome, a ordem, a ocorrência e o tamanho", [e["tag"] for e in novo] == [t["tag"] for t in xsd_novo]
              and (por_caminho["pessoa/xNome"]["ocorrencia"], por_caminho["pessoa/xNome"]["tamanho"]) == ("0-1", "1-300"), str(por_caminho["pessoa/xNome"]))
conferir_caso("o Anexo I dá o título, a descrição e o tipo", (por_caminho["pessoa/xNome"]["titulo"], por_caminho["cChave"]["tipo"]) == ("Nome da pessoa", "N"))
conferir_caso("título sem a lista de códigos, e pelo XSD quando a descrição é só a lista",
              (por_caminho["finalidade"]["titulo"], por_caminho["comercio/mdModo"]["titulo"]) == ("Finalidade da nota", "Documentação de mdModo"))
conferir_caso("diferenças entre o XSD e o Anexo I ficam na tag", {c: e.get("divergencias") for c, e in por_caminho.items() if e.get("divergencias")} == {
    "pessoa/xNome": ["A ocorrência é 0-1 no XSD e 1-1 no Anexo I.", "O tamanho máximo é 300 no XSD e 150 no Anexo I."],
    "pessoa/end/xRua": ["No Anexo I, esta tag aparece em pessoa/xRua."],
    "pessoa/IM": ["O Anexo I não traz esta tag, e a descrição é a do XSD."],
    "comercio/mdModo": ["No Anexo I, esta tag aparece em comercio/cOutroNome."],
    "finalidade": ["O Anexo I lista 1 e 2, que o XSD não aceita."],
    "cChave": ["O XSD aceita letras, e o Anexo I define a tag como numérica."],
}, str(relatorio_novo["divergenciasEntreXsdEAnexoI"]))
conferir_caso("regra acompanha a tag que mudou de caminho, com o caminho da planilha",
              por_caminho["pessoa/end/xRua"]["regras"][0].get("caminhoNaAbaDeRegras") == RAIZ_FICTICIA + "pessoa/xRua"
              and por_caminho["ajuste/documento/vTotal"]["regras"][0].get("caminhoNaAbaDeRegras") == RAIZ_FICTICIA + "documento/vTotal", str(relatorio_novo))
conferir_caso("regra sem tag vai para o relatório", relatorio_novo["regrasSemTag"] == {"semTagNenhuma": ["E9007"]})
conferir_caso("só a execução fora da Sefin é marcada", "execucao" not in por_caminho["pessoa/xNome"]["regras"][0]
              and por_caminho["ajuste/documento/vTotal"]["regras"][0]["execucao"] == "adn")
conferir_caso("endereço interno sai da observação", por_caminho["finalidade"]["regras"][0]["observacao"] == "Veja (endereço interno do Serpro) antes.")

xsd_antigo = [
    tag_do_xsd("pessoa", grupo=True), tag_do_xsd("pessoa/xNome", **TEXTO_60), tag_do_xsd("grupo", grupo=True), tag_do_xsd("grupo/finalidade", **UM_DIGITO),
    tag_do_xsd("deducao", grupo=True), tag_do_xsd("deducao/doc", grupo=True), tag_do_xsd("deducao/doc/vTotal", **TEXTO_60), tag_do_xsd("deducao/doc/xOutro", **TEXTO_60),
    tag_do_xsd("vMoeda", **TEXTO_60), tag_do_xsd("cSumiu", **TEXTO_60),
]
antigo, relatorio_antigo = leiaute_nacional.montar(xsd_antigo, [], [
    regra_da_planilha("pessoa/xNome", "E9001", "O nome é obrigatório!"), regra_da_planilha("grupo/finalidade", "E9004", "Texto antigo da regra."),
    regra_da_planilha("vMoeda", "E9005", "Mesmo texto com outro código.")])
itens_ficticios = [
    {"id": "nome", "situacao": "producao", "tags": ["xNome"]},
    {"id": "ajuste", "situacao": "producao", "tags": [RAIZ_FICTICIA + "ajuste/"], "mudancas": [
        {"de": RAIZ_FICTICIA + "deducao", "para": RAIZ_FICTICIA + "ajuste"},
        {"de": RAIZ_FICTICIA + "deducao/doc", "para": RAIZ_FICTICIA + "ajuste/documento", "fonte": "plugnotas"}]},
    {"id": "total", "situacao": "producao", "tags": [RAIZ_FICTICIA + "ajuste/documento/vTotal"], "regras": ["E9001", "E9004"]},
    {"id": "finalidade", "situacao": "indisponivel", "tags": [RAIZ_FICTICIA + "finalidade"], "mudancas": [
        {"de": RAIZ_FICTICIA + "grupo/finalidade", "para": RAIZ_FICTICIA + "finalidade"},
        {"de": RAIZ_FICTICIA + "vMoeda", "para": "", "detalhe": "Saiu do leiaute."}]},
    {"id": "previsto", "situacao": "indisponivel", "tags": [RAIZ_FICTICIA + "ajuste/documento/previsto/"]},
    {"id": "faltante", "situacao": "producao", "tags": [RAIZ_FICTICIA + "soNoAnexoVI"]},
]
planilha_prevista = planilha_nova[:9] + [
    linha_da_planilha("ajuste/documento", tipo="", tamanho=""), linha_da_planilha("ajuste/documento/previsto", "0-1", tipo="", tamanho="", elemento="G"),
    linha_da_planilha("ajuste/documento/previsto/vPrevisto", tamanho="1-15V2"), linha_da_planilha("ajuste/documento/vTotal", tipo="N", tamanho="1-15V2"),
    linha_da_planilha("soNoAnexoVI"), linha_da_planilha("cChave", tipo="N", tamanho="14")]
da_restrita = xsd_novo[:9] + [tag_do_xsd("soNaRestrita", **UM_DIGITO)] + xsd_novo[9:]
origens, posicao = leiaute_nacional.acrescentar_tags_previstas(novo, {"xsd-1.02": xsd_novo, "xsd-restrita": da_restrita}, planilha_prevista)
relatorio_da_situacao, relatorio_das_posicoes = {}, {}
leiaute_nacional.marcar_itens(novo, antigo, origens, itens_ficticios, relatorio_da_situacao)
leiaute_nacional.comparar_posicoes(antigo, novo, origens, itens_ficticios, relatorio_das_posicoes)
leiaute_nacional.comparar_regras(antigo, novo)
leiaute_nacional.acrescentar_regras_previstas(novo, [
    regra_da_planilha("pessoa/xNome", "E9001", "Texto antigo de regra já publicada."), regra_da_planilha("pessoa/IM", "EXXX", "A RUA é obrigatória"),
    regra_da_planilha("pessoa/IM", "EXXX", "Obrigatória quando vPrevisto for informado."), regra_da_planilha("pessoa/IM", "E9008", "Regra só do anexo VI."),
], origens, posicao, relatorio_da_situacao)
leiaute_nacional.marcar_itens_das_regras(novo, itens_ficticios, relatorio_da_situacao)
leiaute_nacional.desligar_regras({"1.01": antigo}, [{"leiaute": "1.01", "regras": ["E9005"], "desde": "2026-03-13", "fonte": "x"}])
por_caminho = {(e["caminho"] + e["tag"]).removeprefix(RAIZ_FICTICIA): e for e in novo}
no_antigo = {(e["caminho"] + e["tag"]).removeprefix(RAIZ_FICTICIA): e for e in antigo}
ordem = list(por_caminho)
conferir_caso("tag prevista entra no lugar que tem no anexo VI, e a da restrita, no que tem no XSD",
              ordem[8:15] == ["finalidade", "soNaRestrita", "ajuste", "ajuste/documento", "ajuste/documento/previsto", "ajuste/documento/previsto/vPrevisto", "ajuste/documento/vTotal"]
              and ordem[15:] == ["soNoAnexoVI", "cChave"], str(ordem))
conferir_caso("situação pela presença no XSD, com o catálogo por cima quando o item não foi liberado",
              {c: (e.get("situacao"), e.get("item")) for c, e in por_caminho.items() if e.get("situacao")} == {
                  "pessoa/xNome": ("producao", "nome"), "pessoa/end": ("producao", None), "pessoa/end/xRua": ("producao", None), "pessoa/IM": ("producao", None),
                  "comercio": ("producao", None), "comercio/mdModo": ("producao", None), "comercio/xPais": ("producao", None),
                  "finalidade": ("indisponivel", "finalidade"), "soNaRestrita": ("restrita", None), "ajuste": ("producao", "ajuste"),
                  "ajuste/documento": ("producao", "ajuste"), "ajuste/documento/previsto": ("indisponivel", "previsto"),
                  "ajuste/documento/previsto/vPrevisto": ("indisponivel", "previsto"), "ajuste/documento/vTotal": ("producao", "total"),
                  "soNoAnexoVI": ("indisponivel", "faltante"), "cChave": ("producao", None)},
              str({c: (e.get("situacao"), e.get("item")) for c, e in por_caminho.items() if e.get("situacao")}))
conferir_caso("divergência entre o cronograma e o XSD no relatório",
              relatorio_da_situacao["itensNaoLiberadosComTagNoXsd"] == ["finalidade: finalidade"]
              and relatorio_da_situacao["itensEmProducaoComTagForaDoXsd"] == ["faltante: soNoAnexoVI"]
              and "soNaRestrita" in relatorio_da_situacao["tagsNovasSemItemNoCatalogo"], str(relatorio_da_situacao))
conferir_caso("destino de cada tag do leiaute anterior", {c: e["outroLeiaute"] for c, e in no_antigo.items() if "outroLeiaute" in e} == {
    "pessoa/xNome": {"ocorrencia": "0-1"}, "grupo": {"caminhos": []},
    "grupo/finalidade": {"caminhos": [RAIZ_FICTICIA + "finalidade"], "item": "finalidade"},
    "deducao": {"caminhos": [RAIZ_FICTICIA + "ajuste"], "item": "ajuste"},
    "deducao/doc": {"caminhos": [RAIZ_FICTICIA + "ajuste/documento"], "item": "ajuste", "fonte": "plugnotas"},
    "deducao/doc/vTotal": {"caminhos": [RAIZ_FICTICIA + "ajuste/documento/vTotal"], "item": "ajuste", "fonte": "plugnotas"},
    "deducao/doc/xOutro": {"caminhos": [RAIZ_FICTICIA + "ajuste/documento"], "item": "ajuste", "fonte": "plugnotas", "doGrupo": True},
    "vMoeda": {"caminhos": [], "item": "finalidade", "detalhe": "Saiu do leiaute."}, "cSumiu": {"caminhos": []},
}, str({c: e["outroLeiaute"] for c, e in no_antigo.items() if "outroLeiaute" in e}))
conferir_caso("tag sem destino no relatório", relatorio_das_posicoes == {"tagsSemDestinoNo102": ["grupo", "cSumiu"], "tagsComDestinoSoPeloGrupo": ["deducao/doc/xOutro"]},
              str(relatorio_das_posicoes))
conferir_caso("origem de cada tag do leiaute novo", por_caminho["pessoa/xNome"]["outroLeiaute"] == {"ocorrencia": "1-1"}
              and por_caminho["finalidade"]["outroLeiaute"] == {"caminhos": [RAIZ_FICTICIA + "grupo/finalidade"], "item": "finalidade"}
              and por_caminho["cChave"]["outroLeiaute"] == {"caminhos": []} and "outroLeiaute" not in por_caminho["ajuste/documento/previsto"])
regras_por_codigo = {regra["codigo"]: regra for entrada in novo for regra in entrada["regras"]}
conferir_caso("regra igual, alterada, nova e com código trocado", [(regras_por_codigo[c].get("novidade"), regras_por_codigo[c].get("codigoAnterior"))
              for c in ("E9001", "E9004", "E9002", "E9006")] == [(None, None), ("alterada", None), ("nova", None), ("nova", "E9005")], str(regras_por_codigo))
conferir_caso("regra só do anexo VI entra sem repetir as publicadas", [(r["codigo"], r["situacao"], r.get("item")) for r in por_caminho["pessoa/IM"]["regras"]]
              == [("EXXX", "indisponivel", "previsto"), ("E9008", "naoConfirmado", None)], str(por_caminho["pessoa/IM"]["regras"]))
conferir_caso("item da regra: o da tag vence a lista do catálogo", "item" not in regras_por_codigo["E9001"] and "item" not in regras_por_codigo["E9004"])
conferir_caso("regra desligada com a data", no_antigo["vMoeda"]["regras"][0].get("desligadaEm") == "2026-03-13" and "desligadaEm" not in no_antigo["pessoa/xNome"]["regras"][0])

print("\n== atualização das fontes ==")
classificacao_ficticia = {campo: None for campo in atualizar_fontes.CAMPOS_DA_CLASSIFICACAO}
classificacao_ficticia.update(CodClassTrib="000009", NomeClassTrib="Fictícia; com aspas \" e chave }", DthPublicacao="2026-02-03T00:00:00", CampoSemUso="sai")
situacao_ficticia = {campo: None for campo in atualizar_fontes.CAMPOS_DO_CST}
situacao_ficticia.update(Cst="000", IndExigeTrib=True, DthPublicacao="2026-01-02T00:00:00", CampoSemUso="sai",
                         ClassificacoesTributarias=[classificacao_ficticia])
pagina_ficticia = f"<script>{atualizar_fontes.MARCA_DOS_DADOS_DA_SVRS}{json.dumps([situacao_ficticia])};\nvar outro = 1;</script>"
tabela_extraida = atualizar_fontes.extrair_tabela_da_svrs(pagina_ficticia)
conferir_caso("tabela da SVRS sai da página só com os campos usados",
              list(tabela_extraida[0]) == [*atualizar_fontes.CAMPOS_DO_CST, "ClassificacoesTributarias"]
              and list(tabela_extraida[0]["ClassificacoesTributarias"][0]) == atualizar_fontes.CAMPOS_DA_CLASSIFICACAO, str(tabela_extraida))
conferir_caso("data da tabela é a da publicação mais recente", atualizar_fontes.publicacao_da_tabela(tabela_extraida) == "2026-02-03")
try:
    atualizar_fontes.extrair_tabela_da_svrs("<script>var outro = [];</script>")
    conferir_caso("página da SVRS sem os dados para com erro", False)
except ValueError as erro:
    conferir_caso("página da SVRS sem os dados para com erro", "dadosOriginais" in str(erro))
pasta_temporaria = Path(tempfile.mkdtemp(prefix="teste-fontes-"))
try:
    na_origem = {"https://exemplo.invalid/a": b"anexo novo", "https://exemplo.invalid/b": b"igual", "https://exemplo.invalid/tabela": pagina_ficticia.encode("utf-8")}

    def baixar_ficticio(endereco):
        if endereco not in na_origem:
            raise OSError("endereço fora do ar")
        return na_origem[endereco]

    (pasta_temporaria / "a.xlsx").write_bytes(b"anexo antigo")
    (pasta_temporaria / "b.xlsx").write_bytes(b"igual")
    registros_ficticios = [
        {"papel": "a", "arquivo": "a.xlsx", "url": "https://exemplo.invalid/a", "publicadoEm": "2026-01-01", "baixadoEm": "2026-01-01", "sha256": atualizar_fontes.resumo_sha256(b"anexo antigo")},
        {"papel": "b", "arquivo": "b.xlsx", "url": "https://exemplo.invalid/b", "publicadoEm": "", "baixadoEm": "2026-01-01", "sha256": atualizar_fontes.resumo_sha256(b"igual")},
        {"papel": "cst-cclasstrib", "arquivo": "tabela.json", "url": "https://exemplo.invalid/tabela", "publicadoEm": "", "baixadoEm": "", "sha256": ""},
        {"papel": "fora", "arquivo": "fora.xlsx", "url": "https://exemplo.invalid/fora", "publicadoEm": "", "baixadoEm": "", "sha256": ""}]
    manifesto_ficticio = pasta_temporaria / atualizar_fontes.NOME_DO_MANIFESTO
    manifesto_ficticio.write_text(json.dumps({"versao": 1, "arquivos": registros_ficticios}), encoding="utf-8")
    antes = manifesto_ficticio.read_bytes()
    situacoes = atualizar_fontes.atualizar(pasta_temporaria, False, baixar_ficticio)
    conferir_caso("sem --gravar, só informa o que mudou, faltou ou não respondeu",
                  [situacoes["a.xlsx"], situacoes["b.xlsx"], situacoes["tabela.json"]] == ["mudou na origem", "igual", "falta na pasta"]
                  and situacoes["fora.xlsx"].startswith("falha:") and manifesto_ficticio.read_bytes() == antes
                  and (pasta_temporaria / "a.xlsx").read_bytes() == b"anexo antigo" and not (pasta_temporaria / "tabela.json").exists(), str(situacoes))
    situacoes = atualizar_fontes.atualizar(pasta_temporaria, True, baixar_ficticio, date(2026, 12, 22))
    gravados = {registro["papel"]: registro for registro in atualizar_fontes.ler_manifesto(pasta_temporaria)["arquivos"]}
    conferir_caso("com --gravar, atualiza arquivo, SHA-256 e datas, e deixa como está o que não baixou",
                  (pasta_temporaria / "a.xlsx").read_bytes() == b"anexo novo"
                  and gravados["a"]["sha256"] == atualizar_fontes.resumo_sha256(b"anexo novo") and gravados["a"]["baixadoEm"] == "2026-12-22"
                  and gravados["b"]["baixadoEm"] == "2026-01-01" and gravados["cst-cclasstrib"]["publicadoEm"] == "2026-02-03"
                  and gravados["fora"] == registros_ficticios[3] and not (pasta_temporaria / "fora.xlsx").exists(), str(situacoes))
    conferir_caso("arquivo do papel sai do manifesto, e papel ausente ou repetido para com erro",
                  atualizar_fontes.arquivo_do_papel({"arquivos": registros_ficticios}, "b", pasta_temporaria).name == "b.xlsx")
    for registros in ([], [registros_ficticios[1], registros_ficticios[1]]):
        try:
            atualizar_fontes.arquivo_do_papel({"arquivos": registros}, "b", pasta_temporaria)
            conferir_caso(f"papel com {len(registros)} arquivos para com erro", False)
        except ValueError as erro:
            conferir_caso(f"papel com {len(registros)} arquivos para com erro", "papel b" in str(erro))
finally:
    shutil.rmtree(pasta_temporaria)

print("\nTeste do gerador passou." if falhas == 0 else f"\n{falhas} teste(s) do gerador falharam.")
sys.exit(1 if falhas else 0)
