import { readFileSync } from "node:fs";
import { analisarEmissao, derivarTipoRetencao, documentoValido, arredondar, truncar, resolverCaminho, significadoDoCodigo, CHAVES } from "../js/analise.js";
import { normalizarItem, normalizarIndOp, buscarItens, buscarIndOp, buscarCst, agruparRelacoes, relacoesDe, indicadorDe, mudancaDoIndOp, todosOsIndOp, POSICAO } from "../js/relacao-ibscbs.js";
import { filtrarDePara, prepararItensDePara, grupoDoCaminho, FILTROS_DO_PLUGNOTAS } from "../js/telas/depara.js";
import { juntarLeiaute, chaveDaTag } from "../js/leiautes.js";
import { textosDoOutroLeiaute } from "../js/tags.js";
import { textosDasMarcas } from "../js/textos-nt009.js";
import { definicoes } from "../js/definicoes.js";
import { ORIGEM_PLUGNOTAS } from "../js/plugnotas.js";
import { varianteEscolhida } from "../js/telas/variantes.js";

const ler = (nome) => JSON.parse(readFileSync(`./definicoes/${nome}.json`, "utf8"));
const ibscbs = ler("ibscbs");
const regras = ler("regras-validacao");
const situacaoDaNota = ler("situacao-nt009");
const plugnotas = ler("plugnotas-nacional");
const publicados = { "1.01": ler("nacional-101"), "1.02": ler("nacional-102") };
const leiautes = Object.fromEntries(Object.entries(publicados).map(([versao, nacional]) => [versao, juntarLeiaute(nacional, plugnotas)]));
const dados = { regras, leiautes, ibscbs, situacao: situacaoDaNota };
const { porChave } = leiautes["1.01"];
const tag = (versao, nome, trecho = "") => leiautes[versao].entradas.find((e) => e.tag === nome && e.caminho.includes(trecho));

let falhas = 0;
const conferir = (titulo, condicao, extra = "") => {
  if (condicao) console.log(`  ok   ${titulo}`);
  else { console.log(`  FALHA ${titulo} ${extra}`); falhas++; }
};
const tem = (lista, trecho) => lista.some((a) => `${a.titulo} ${a.detalhe}`.toLowerCase().includes(trecho.toLowerCase()));

console.log("\n== de-para: tags e regras de cada leiaute ==");
for (const versao of Object.keys(leiautes)) {
  const tpRet = tag(versao, "tpRetISSQN");
  conferir(`${versao}: título tirado da descrição`, tpRet.titulo === "Tipo de retencao do ISSQN", tpRet.titulo);
  conferir(`${versao}: regra E0580 com o texto do Anexo I`,
    tpRet.regras.find((r) => r.codigo === "E0580")?.regra.startsWith("Não é permitido haver retenção do ISSQN (tpRetISSQN = 2 ou 3)"));
  conferir(`${versao}: regras E0583 e E0588 presentes`, ["E0583", "E0588"].every((c) => tpRet.regras.some((r) => r.codigo === c)));
  conferir(`${versao}: E0595 de pAliq literal`,
    tag(versao, "pAliq", "tribMun").regras.find((r) => r.codigo === "E0595")?.regra === "Não é permitido informar alíquota superior a 5%.");
  conferir(`${versao}: significado do código 3`, significadoDoCodigo(tag(versao, "tpRetPisCofins"), "3") === "3 - PIS/COFINS/CSLL Retidos",
    significadoDoCodigo(tag(versao, "tpRetPisCofins"), "3"));
  conferir(`${versao}: regra associada por aproximação marcada`, tag(versao, "nBM").regras.every((r) => r.caminhoNaAbaDeRegras));
}
conferir("cada leiaute com a sua descrição da mesma tag", tag("1.01", "vRetCSLL").descricao === "Valor monetário do CSLL (R$)."
  && tag("1.02", "vRetCSLL").descricao.includes("de acordo com a indicação no campo tpRetPisCofins"));
const chavesFora = Object.values(CHAVES).filter((c) => !leiautes["1.02"].porChave.has(c));
conferir("todas as CHAVES estão na posição do leiaute 1.02", chavesFora.length === 0, chavesFora.join(", "));
const tagsDasRegrasFora = regras.regras.flatMap((r) => (r.tags || []).filter((c) => !leiautes["1.02"].porChave.has(c) && !(r.leiautes?.join() === "1.01" && leiautes["1.01"].porChave.has(c))));
conferir("todas as tags das regras estão na posição do leiaute 1.02, ou na do 1.01 quando a regra é só dele", tagsDasRegrasFora.length === 0, tagsDasRegrasFora.join(", "));
conferir("toda regra declarativa cita a fonte ou o código do Anexo I", regras.regras.every((r) => r.fonte || r.codigo));

console.log("\n== de-para: ligação com o PlugNotas ==");
const origemDaLib = (entrada) => entrada.plugnotas.origens.find((origem) => origem.fonte === "lib");
conferir("documentação da API e conferência de notas nas fontes", plugnotas.fontes.api.startsWith("api.json") && plugnotas.fontes.conferencia["1.01"].pares > 0);
for (const [versao, { entradas }] of Object.entries(leiautes)) {
  const tpRet = tag(versao, "tpRetISSQN");
  conferir(`${versao}: tpRetISSQN vem da chave TipoRetIss da lib, confirmada nas notas`,
    origemDaLib(tpRet)?.chave === "TipoRetIss" && origemDaLib(tpRet).ligacao === "conferencia" && tpRet.plugnotas.json.includes("servico[].iss.retido"));
  const conversaoDoRetido = origemDaLib(tpRet)?.tabelas.find((tabela) => tabela.json === "servico[].iss.retido");
  conferir(`${versao}: tabela de conversão do ISS retido`, conversaoDoRetido?.valores.true === "2" && conversaoDoRetido?.valores.false === "1");
  conferir(`${versao}: tribISSQN pela conversão de tipoTributacao`,
    origemDaLib(tag(versao, "tribISSQN"))?.tabelas.some((tabela) => tabela.json === "servico[].iss.tipoTributacao"));
  const esperados = [["cTribNac", "", "servico[].codigo"], ["CNPJ", "/toma/", "tomador.cpfCnpj"], ["CNPJ", "/interm/", "intermediario.cpfCnpj"],
    ["cIndOp", "", "servico[].ibscbs.codigoOperacao"]];
  const errados = esperados.filter(([nome, trecho, campo]) => !tag(versao, nome, trecho).plugnotas.json.includes(campo));
  conferir(`${versao}: campos do JSON pelo caminho documentado`, errados.length === 0, errados.map(([nome]) => nome).join(", "));
  conferir(`${versao}: xDescServ com cópia direta`, tag(versao, "xDescServ").plugnotas.jsonCopiaDireta.includes("servico[].discriminacao"));
  conferir(`${versao}: cópia direta nunca num campo que alimenta duas tags`, !tag(versao, "CPF", "/prest/").plugnotas.jsonCopiaDireta.includes("prestador.cpfCnpj"));
  conferir(`${versao}: tags da NFS-e sem lado do PlugNotas`, entradas.filter((e) => !chaveDaTag(e).includes("/DPS/")).every((e) => !e.plugnotas));
  const daDps = entradas.filter((e) => e.plugnotas);
  conferir(`${versao}: folhas da DPS com situação`, daDps.length > 0
    && daDps.every((e) => ["preenchida", "semCampoJson", "camposPrefeitura", "semOrigem"].includes(e.plugnotas.situacao)));
  conferir(`${versao}: documentação junto do campo`, tag(versao, "xDescServ").plugnotas.documentacao[0].campo === "servico[].discriminacao"
    && tag(versao, "xDescServ").plugnotas.documentacao[0].tipo === plugnotas.campos["servico[].discriminacao"].tipo);
  const inconsistencias = entradas.flatMap((e) => e.plugnotas?.inconsistencias || []);
  conferir(`${versao}: inconsistências com texto e fonte, sem travessão`, inconsistencias.length > 0
    && inconsistencias.every((item) => item.texto && item.fontes?.length && !/[—–]/.test(item.texto)));
}
const MARCAS_DE_CODIGO = ["CampoTecno(", "SetarCampo", "=>", "formatRounding(", "require(", "module.exports", "function"];
const SAIDAS_DOS_INSUMOS = ["definicoes/plugnotas-nacional.json", "ferramentas/leitura-dos-insumos.json", "ferramentas/relatorio-geracao.json",
  "ferramentas/conferencia-notas.json"];
const saidasComCodigo = SAIDAS_DOS_INSUMOS.filter((arquivo) => MARCAS_DE_CODIGO.some((marca) => readFileSync(arquivo, "utf8").includes(marca)));
conferir("nenhum trecho de código no que sai dos insumos internos", saidasComCodigo.length === 0, saidasComCodigo.join(", "));

console.log("\n== de-para: o que muda entre os leiautes ==");
definicoes.situacao = situacaoDaNota;
const textosDe = (versao, posicao) => textosDoOutroLeiaute(leiautes[versao], leiautes[versao].porChave.get(`NFSe/infNFSe/DPS/infDPS/${posicao}`));
conferir("mudou de lugar: a posição no outro leiaute e o item da nota, nos dois sentidos",
  textosDe("1.02", "IBSCBS/valores/trib/CST").join() === "Esta informação fica em DPS/infDPS/IBSCBS/valores/trib/gIBSCBS/CST (NT 009, item 2.16)."
  && textosDe("1.01", "IBSCBS/valores/trib/gIBSCBS/CST").join() === "Esta informação fica em DPS/infDPS/IBSCBS/valores/trib/CST (NT 009, item 2.16).");
conferir("mudou de nome: diz também o campo do JSON do outro leiaute",
  textosDe("1.01", "serv/comExt/nDI").at(-1) === "O PlugNotas preenche a tag com servico[].infExterior.numeroDUIMP."
  && textosDe("1.02", "serv/comExt/nDUIMP").at(-1) === "O PlugNotas preenche a tag com servico[].infExterior.numeroDeclaracaoImp.");
conferir("mesma tag com outro campo do JSON", textosDe("1.02", "valores/trib/tribFed/piscofins/pAliqPis").join()
  === "O PlugNotas preenche a tag com servico[].apuracaoPropria.pis.aliquota ou servico[].retencao.pis.aliquota.");
const semVezNo102 = textosDe("1.01", "serv/comExt/vServMoeda").join();
conferir("saiu do leiaute: item, fonte e o que usar no lugar", semVezNo102.startsWith("A tag não existe (NT 009, item 2.12; Documentação da API")
  && semVezNo102.includes("vFatura"), semVezNo102);
conferir("entrou no 1.02", textosDe("1.02", "serv/comExt/nFatura").join() === "A tag não existe.");
conferir("sem tag igual: diz em que grupo a informação fica",
  textosDe("1.02", "valores/vAjusteBC/documentos/docAjusteBC/vTotDoc")[0].startsWith("Não há tag igual. A informação do grupo fica em DPS/infDPS/"));
conferir("mesma tag com outra ocorrência", textosDe("1.02", "toma/xNome").join() === "A ocorrência é 1-1.");
conferir("tag igual nos dois leiautes sem aviso", textosDe("1.02", "prest/CNPJ").length === 0 && textosDe("1.01", "prest/CNPJ").length === 0);

console.log("\n== de-para: o que a documentação da API marca ==");
const marcasDe = (campo) => textosDasMarcas(plugnotas.campos[campo]);
const naoAceito = Object.keys(plugnotas.campos).find((campo) => plugnotas.campos[campo].naoAceito && !plugnotas.campos[campo].naoAceito.exceto);
conferir("campo ainda não aceito cita o item da nota", marcasDe(naoAceito)[0].startsWith(`Ainda não aceito pela API (NT 009, item ${plugnotas.campos[naoAceito].naoAceito.item}): `), marcasDe(naoAceito)[0]);
conferir("campo que só aceita um valor", textosDasMarcas({ naoAceito: { item: "9.9", detalhe: "sem data", exceto: ["0"] } }).join()
  === "Por enquanto, a API só aceita 0 (NT 009, item 9.9): sem data. Outro valor volta com erro 400.");
conferir("campo ainda não aceito sem mais detalhe na documentação", textosDasMarcas({ naoAceito: { item: "9.9", detalhe: "" } }).join()
  === "Ainda não aceito pela API (NT 009, item 9.9). A API responde erro 400 se o campo for informado.");
conferir("campo liberado com as datas", marcasDe("servico[].evento.codigoCidade")[0] === "Liberado pela Sefin (NT 009, item 2.14): homologação em 24/11/2026 e produção em 08/12/2026.");
conferir("campo que a API ignora sem RTC009", marcasDe("servico[].evento.codigoCidade")[1] === "Só vale com versaoEsquema RTC009. Sem ele, a API ignora o campo, sem erro.");
conferir("valor que só vale com RTC009", marcasDe("servico[].infExterior.modoPrestacao").at(-1) === "O valor 5 só vale com versaoEsquema RTC009. Sem ele, a API responde erro 400.");
conferir("campo recusado com RTC009, com a condição e o substituto", marcasDe("servico[].valor.deducoes").join()
  === "Com versaoEsquema RTC009, a API responde erro 400 quando o valor é maior que zero. Substitutos na documentação: servico[].ibscbs.valorAjusteBCISSQN.");
conferir("campo sem marca não ganha texto", marcasDe("prestador.cpfCnpj").length === 0);

console.log("\n== leiautes 1.01 e 1.02 ==");
const itensDoCatalogo = new Set(situacaoDaNota.itens.map((item) => item.id));
const chavesDe = Object.fromEntries(Object.entries(publicados).map(([versao, leiaute]) => [versao, new Set(leiaute.entradas.map(chaveDaTag))]));
const citadas = (entradas) => entradas.slice(0, 5).map(chaveDaTag).join(", ");
for (const [versao, leiaute] of Object.entries(publicados)) {
  const { entradas } = leiaute;
  const outro = versao === "1.01" ? "1.02" : "1.01";
  conferir(`${versao}: versão, data e fontes`, leiaute.versao === 1 && leiaute.leiaute === versao && leiaute.geradoEm
    && leiaute.fontes.length > 1 && leiaute.fontes.every((fonte) => situacaoDaNota.fontes[fonte]));
  conferir(`${versao}: nenhuma tag repetida`, chavesDe[versao].size === entradas.length);
  const incompletas = entradas.filter((e) => !e.tag || typeof e.caminho !== "string" || !e.titulo || !/^\d+-(\d+|N)$/.test(e.ocorrencia)
    || !["E", "G", "CE", "CG", "A", "ID", "Raiz"].includes(e.elemento) || !["N", "C", "D", ""].includes(e.tipo) || !Array.isArray(e.regras));
  conferir(`${versao}: toda tag com título, elemento, tipo e ocorrência`, incompletas.length === 0, citadas(incompletas));
  const semGrupo = entradas.filter((e) => e.caminho && !chavesDe[versao].has(e.caminho.slice(0, -1)));
  conferir(`${versao}: toda tag dentro de um grupo do leiaute`, semGrupo.length === 0, citadas(semGrupo));
  const semCatalogo = entradas.filter((e) => [e.item, e.outroLeiaute?.item, ...e.regras.map((r) => r.item)].some((item) => item && !itensDoCatalogo.has(item))
    || [e.situacao, ...e.regras.map((r) => r.situacao)].some((situacao) => situacao && !situacaoDaNota.situacoes[situacao]));
  conferir(`${versao}: item e situação do catálogo`, semCatalogo.length === 0, citadas(semCatalogo));
  const semDestino = entradas.filter((e) => e.outroLeiaute?.caminhos?.some((caminho) => !chavesDe[outro].has(caminho)));
  conferir(`${versao}: toda mudança de lugar aponta para tag do ${outro}`, semDestino.length === 0, citadas(semDestino));
  const semAviso = entradas.filter((e) => e.situacao !== "indisponivel" && !chavesDe[outro].has(chaveDaTag(e)) && !e.outroLeiaute?.caminhos);
  conferir(`${versao}: tag que não está no ${outro} diz de onde veio ou para onde foi`, semAviso.length === 0, citadas(semAviso));
  const regrasRuins = entradas.flatMap((e) => e.regras).filter((r) => !/^E(\d{4}|XXX)$/.test(r.codigo) || !r.regra
    || (r.execucao && !["adn", "nenhuma", "semMarca"].includes(r.execucao)) || (r.novidade && !["nova", "alterada"].includes(r.novidade)));
  conferir(`${versao}: toda regra com código e texto`, regrasRuins.length === 0, regrasRuins.slice(0, 5).map((r) => r.codigo).join(", "));
  const avisos = entradas.flatMap((e) => e.divergencias || []);
  conferir(`${versao}: divergências em frases, sem travessão`, avisos.length > 0 && avisos.every((aviso) => /^[A-Z].+\.$/.test(aviso) && !/[—–]/.test(aviso)));
  conferir(`${versao}: sem endereço interno do governo`, !/\.serpro\b/.test(JSON.stringify(leiaute)));
}
const noLeiaute = (versao, chave) => leiautes[versao].porChave.get(`NFSe/infNFSe/DPS/infDPS/${chave}`);
conferir("cada leiaute com a sua posição do destinatário", noLeiaute("1.01", "IBSCBS/dest") && !noLeiaute("1.01", "dest")
  && noLeiaute("1.02", "dest") && !noLeiaute("1.02", "IBSCBS/dest"));
conferir("a mudança de lugar vale nos dois sentidos", noLeiaute("1.01", "IBSCBS/valores/trib/gIBSCBS/CST").outroLeiaute.caminhos.join() === "NFSe/infNFSe/DPS/infDPS/IBSCBS/valores/trib/CST"
  && noLeiaute("1.02", "IBSCBS/valores/trib/CST").outroLeiaute.caminhos.join() === "NFSe/infNFSe/DPS/infDPS/IBSCBS/valores/trib/gIBSCBS/CST");
const naoLiberadas = publicados["1.02"].entradas.filter(({ situacao }) => situacao === "indisponivel");
const itensNaoLiberados = situacaoDaNota.itens.filter(({ situacao }) => situacao === "indisponivel").map(({ id }) => id);
const foraDaRegra = naoLiberadas.filter((entrada) => !itensNaoLiberados.includes(entrada.item) || chavesDe["1.01"].has(chaveDaTag(entrada)));
conferir("tag de item não liberado só no 1.02 e com o item do catálogo", foraDaRegra.length === 0, citadas(foraDaRegra));

console.log("\n== IBS e CBS: anexos VII e VIII ==");
conferir("100301 com o tipo do anexo VII", ibscbs.indOp["100301"].tipoOperacao === "Demais serviços, em operações onerosas");
conferir("código novo do anexo VII marcado", mudancaDoIndOp(ibscbs, "020102").tipo === "novo");
const mudanca100501 = mudancaDoIndOp(ibscbs, "100501");
conferir("código que mudou diz em qual coluna e o valor anterior", mudanca100501.tipo === "mudou"
  && mudanca100501.campos.length === 1 && mudanca100501.campos[0].rotulo === "indNFSe" && mudanca100501.campos[0].antes === "", JSON.stringify(mudanca100501));
conferir("código igual nas duas versões", mudancaDoIndOp(ibscbs, "100301").tipo === "igual");
conferir("código que só está no Anexo C fica fora da tabela, com a descrição de lá", !ibscbs.indOp["030103"]
  && mudancaDoIndOp(ibscbs, "030103").tipo === "fora" && indicadorDe(ibscbs, "030103").noAnexoC && indicadorDe(ibscbs, "030103").tipoOperacao.length > 0);
conferir("lista completa em ordem, com os códigos fora da tabela", todosOsIndOp(ibscbs).map(([codigo]) => codigo).join()
  === [...Object.keys(ibscbs.indOp), ...Object.keys(ibscbs.indOpForaDaTabela)].sort().join());
conferir("descrição do item 01.01", ibscbs.itens["01.01"] === "Análise E Desenvolvimento De Sistemas.");
const cct = (item, nbs) => new Set(relacoesDe(ibscbs, "item", item).filter((r) => r[POSICAO.nbs] === nbs).map((r) => r[POSICAO.classificacao]));
conferir("NBS mesclado com três cClassTrib", [...cct("01.01", "1.1502.90.00")].sort().join() === "000001,200043,200044");
conferir("NBS simples com um cClassTrib", [...cct("01.01", "1.1502.10.00")].join() === "000001");
conferir("normalizar item", normalizarItem("0101") === "01.01" && normalizarItem("1.1") === "01.01" && normalizarItem("abc") === "");
conferir("normalizar indOp", normalizarIndOp("100301") === "100301" && normalizarIndOp("10101") === "010101");
conferir("buscar item por código", JSON.stringify(buscarItens(ibscbs, "01.01")) === '["01.01"]');
conferir("buscar item por descrição sem acento", buscarItens(ibscbs, "analise sistemas").includes("01.01"));
conferir("buscar indOp por código", JSON.stringify(buscarIndOp(ibscbs, "100301")) === '["100301"]');
conferir("buscar indOp por descrição", buscarIndOp(ibscbs, "transporte de carga").includes("070101"));
conferir("buscar indOp que só está no Anexo C", buscarIndOp(ibscbs, "50103").join() === "050103" && buscarIndOp(ibscbs, "999999").length === 0);
conferir("buscar item da NT 009 pelos dois primeiros níveis", buscarItens(ibscbs, "99.03").length > 1
  && buscarItens(ibscbs, "99.03").every((item) => item.startsWith("99.03.")) && buscarItens(ibscbs, "99.99").length === 0);
conferir("buscar CST traz todos os cClassTrib dele", buscarCst(ibscbs, "400").length === 1
  && buscarCst(ibscbs, "400")[0].classificacoes.join() === Object.keys(ibscbs.cClassTrib).filter((codigo) => codigo.startsWith("400")).join());
conferir("buscar cClassTrib exato", JSON.stringify(buscarCst(ibscbs, " 200028 ")) === '[{"cst":"200","classificacoes":["200028"]}]');
conferir("buscar CST pela descrição, sem acento", buscarCst(ibscbs, "isencao").some(({ cst }) => cst === "400"));
conferir("buscar cClassTrib pela descrição", buscarCst(ibscbs, "servicos educacao anexo ii").some(({ classificacoes }) => classificacoes.includes("200028")));
conferir("busca de CST vazia ou sem resultado", buscarCst(ibscbs, " ").length === 0 && buscarCst(ibscbs, "999").length === 0);
conferir("todo cClassTrib tem o CST na tabela", Object.keys(ibscbs.cClassTrib).every((codigo) => ibscbs.cst[codigo.slice(0, 3)]));
conferir("atividade do Simples Nacional descrita em toda relação que a traz", ibscbs.relacoes.some((r) => r[POSICAO.atividade])
  && ibscbs.relacoes.every((r) => !r[POSICAO.atividade] || ibscbs.atividadesSN[r[POSICAO.atividade]]));
conferir("todo indOp da correlação está no anexo VII", ibscbs.relacoes.every((r) => !r[POSICAO.indOp] || ibscbs.indOp[r[POSICAO.indOp]]));
conferir("regra das operações não onerosas só com códigos do anexo VII", ibscbs.regraDosIndOp.linhas.flat().filter((valor) => /^\d{6}$/.test(valor)).length > 0
  && ibscbs.regraDosIndOp.linhas.flat().every((valor) => !/^\d{6}$/.test(valor) || ibscbs.indOp[valor])
  && ibscbs.regraDosIndOp.linhas.every((linha) => linha.length === ibscbs.regraDosIndOp.colunas.length));
const grupos = agruparRelacoes(relacoesDe(ibscbs, "item", "01.01"), ["nbs", "atividade", "indOp", "local"]);
conferir("agrupamento junta cClassTrib", grupos.find((g) => g.relacao[POSICAO.nbs] === "1.1502.90.00").classificacoes.length === 3);

console.log("\n== busca no de-para ==");
const itens = prepararItensDePara(leiautes["1.02"].entradas);
conferir("busca pela tag", filtrarDePara(itens, "tpRetISSQN")[0].entrada.tag === "tpRetISSQN");
conferir("busca pelo código de rejeição", filtrarDePara(itens, "E0580").some((i) => i.entrada.tag === "tpRetISSQN"));
conferir("busca pela descrição sem acento", filtrarDePara(itens, "retencao do issqn").some((i) => i.entrada.tag === "tpRetISSQN"));
conferir("busca pelo campo do JSON", filtrarDePara(itens, "servico[].iss.aliquota").some((i) => i.entrada.tag === "pAliq"));
conferir("busca pelo nome da tag no outro leiaute", filtrarDePara(itens, "vDedRed").some((i) => i.entrada.tag === "vAjusteBC")
  && !leiautes["1.02"].entradas.some((e) => e.tag === "vDedRed"));
const regraRenumerada = leiautes["1.02"].entradas.flatMap((e) => e.regras).find((r) => r.codigoAnterior);
conferir("busca pelo código que a regra tinha no 1.01", filtrarDePara(itens, regraRenumerada.codigoAnterior)
  .some((i) => i.entrada.regras.some((r) => r.codigo === regraRenumerada.codigo)), regraRenumerada.codigoAnterior);
conferir("grupo pelo caminho", grupoDoCaminho("NFSe/infNFSe/DPS/infDPS/prest/") === "DPS · prest" && grupoDoCaminho("NFSe/infNFSe/") === "NFS-e");
const doGrupo = (grupo) => filtrarDePara(itens, "", { grupos: [grupo] });
const deDoisGrupos = filtrarDePara(itens, "", { grupos: ["DPS · prest", "DPS · toma"] });
conferir("vários grupos somam as tags", deDoisGrupos.length > 0 && deDoisGrupos.length === doGrupo("DPS · prest").length + doGrupo("DPS · toma").length);
const preenchidasComConversao = filtrarDePara(itens, "", { plugnotas: ["preenchidas", "conversao"] });
conferir("características do PlugNotas precisam valer todas", preenchidasComConversao.length > 0
  && preenchidasComConversao.every((item) => FILTROS_DO_PLUGNOTAS.preenchidas.aceita(item.entrada.plugnotas) && FILTROS_DO_PLUGNOTAS.conversao.aceita(item.entrada.plugnotas)));
conferir("filtro de inconsistência removido", Object.keys(FILTROS_DO_PLUGNOTAS).join() === "preenchidas,conversao");
const contarEm = (versao, condicao) => publicados[versao].entradas.filter(condicao).length;
const situacoesDasTags = [...new Set(publicados["1.02"].entradas.map((e) => e.situacao).filter(Boolean))];
const totalPorSituacao = situacoesDasTags.map((situacao) => filtrarDePara(itens, "", { situacoes: [situacao] }).length);
conferir("filtro por situação na NT 009", situacoesDasTags.length > 1
  && situacoesDasTags.every((situacao, posicao) => totalPorSituacao[posicao] === contarEm("1.02", (e) => e.situacao === situacao)));
conferir("duas situações somam as tags", filtrarDePara(itens, "", { situacoes: situacoesDasTags }).length === totalPorSituacao.reduce((soma, total) => soma + total));
const filtrarPorMudanca = (versao, ...mudancas) => filtrarDePara(prepararItensDePara(leiautes[versao].entradas), "", { mudancas }).map((i) => chaveDaTag(i.entrada));
for (const [versao, outra] of [["1.01", "1.02"], ["1.02", "1.01"]]) {
  const mudou = filtrarPorMudanca(versao, "lugar");
  const ausentes = filtrarPorMudanca(versao, "ausente");
  const semMesmaPosicao = leiautes[versao].entradas.filter((e) => e.situacao !== "indisponivel").map(chaveDaTag)
    .filter((chave) => !leiautes[outra].porChave.has(chave));
  conferir(`${versao}: "mudou de lugar" e "não existe no outro" cobrem as tags em vigor sem a mesma posição no ${outra}`,
    mudou.length > 0 && semMesmaPosicao.every((chave) => mudou.includes(chave) || ausentes.includes(chave)));
  conferir(`${versao}: "não existe no outro" nunca traz tag que está no ${outra}`, ausentes.length > 0 && !ausentes.some((chave) => leiautes[outra].porChave.has(chave)));
  conferir(`${versao}: "mudou a ocorrência" só com a mesma tag nos dois`, filtrarPorMudanca(versao, "ocorrencia")
    .every((chave) => leiautes[versao].porChave.get(chave).ocorrencia !== leiautes[outra].porChave.get(chave).ocorrencia));
  conferir(`${versao}: duas mudanças somam as tags`, filtrarPorMudanca(versao, "lugar", "ausente").length === mudou.length + ausentes.length);
}
conferir("situação, mudança e grupo valem juntos", filtrarDePara(itens, "", { situacoes: ["producao"], mudancas: ["lugar"], grupos: ["DPS · IBSCBS"] })
  .every((i) => i.entrada.situacao === "producao" && i.entrada.outroLeiaute.caminhos.length > 0 && i.grupo === "DPS · IBSCBS"));

console.log("\n== validador ==");
conferir("CNPJ válido", documentoValido("29062609000177") && !documentoValido("29062609000178"));
conferir("derivação igual à lib", derivarTipoRetencao({ pis: { valor: 1 }, csll: { valor: 1 } }) === "9");
conferir("arredondar e truncar", arredondar(6.505) === 6.51 && truncar(6.509) === 6.5);
conferir("resolver caminho com lista", resolverCaminho({ servico: [{ a: 1 }, { a: 2 }] }, "servico[].a").length === 2);

const comErros = analisarEmissao({
  versaoEsquema: "RTC007",
  prestador: { cpfCnpj: "29062609000178", endereco: { codigoCidade: "411520", cep: "8701000" } },
  tomador: { razaoSocial: "Empresa", email: `${"a".repeat(90)}@x.com` },
  servico: [{
    codigo: "01.01",
    valor: { servico: 1000, deducoes: 1200 },
    discriminacao: "linha 1\nlinha 2",
    iss: { aliquota: 8, tipoTributacao: 2, exigibilidade: 6 },
    retencao: {
      pis: { aliquota: 0.65, baseCalculo: 1000, valor: 9.99 },
      cofins: { aliquota: 3, baseCalculo: 1000, valor: 30 },
      csll: { aliquota: 1, baseCalculo: 1000, valor: 10 }
    }
  }]
}, dados);
conferir("dígito verificador", tem(comErros, "dígito verificador"));
conferir("código do serviço sem 6 dígitos", tem(comErros, "sem 6 dígitos"));
conferir("cidade do prestador", tem(comErros, "cidade do prestador"));
conferir("CEP do prestador", tem(comErros, "CEP do prestador"));
conferir("tomador sem identificação", tem(comErros, "Tomador sem identificação"));
conferir("e-mail maior que o leiaute", tem(comErros, "Tamanho fora do leiaute de email"));
conferir("deduções acima do serviço", tem(comErros, "acima do valor do serviço"));
conferir("PIS diferente da alíquota", tem(comErros, "PIS diferente da alíquota"));
conferir("E0595 citada literalmente", comErros.some((a) => a.detalhe.includes("Não é permitido informar alíquota superior a 5%.")));
conferir("suspensão sem processo", tem(comErros, "sem número de processo"));
conferir("imune sem tipo", tem(comErros, "sem tipo de imunidade"));
conferir("sem ibscbs cita o Ato e a orientação do Portal", comErros.some((a) => a.titulo === "JSON sem o grupo ibscbs"
  && a.fonte.startsWith("Ato Conjunto RFB/CGIBS nº 4/2026") && a.detalhe.includes("obrigatório a partir de 01/10/2026")));
conferir("soma em vRetCSLL com a nota do Anexo I", comErros.some((a) => a.titulo.includes("vRetCSLL")
  && a.detalhe.includes(porChave.get(CHAVES.tpRetPisCofins).notas) && a.fonte.includes("Anexo I 1.01 (tpRetPisCofins)")));
conferir("achado diz o leiaute conferido, sem marcador sobrando", comErros.some((a) => a.fonte.includes("XSD 1.01"))
  && !comErros.some((a) => /\{leiaute\}|anexo VI\b/i.test(`${a.detalhe} ${a.fonte}`)));
conferir("tpRetPisCofins com significado do anexo", comErros.some((a) => a.detalhe.includes("3 - PIS/COFINS/CSLL Retidos")));
conferir("todo achado cita fonte", comErros.every((a) => a.fonte));
conferir("tags citadas existem", comErros.flatMap((a) => a.tags).every((c) => porChave.has(c)));
conferir("sem afirmações sem fonte", !comErros.some((a) => /maioria|costuma|prefeituras/i.test(a.detalhe)));

const comIbs = analisarEmissao({
  prestador: { cpfCnpj: "29062609000177" },
  servico: [{
    codigo: "010101", valor: { servico: 100 }, discriminacao: "x", iss: { aliquota: 2, tipoTributacao: 6 },
    ibscbs: { codigoOperacao: "999999", valores: { tributacao: { cst: "000" } }, destinatario: { razaoSocial: "Y" } }
  }]
}, dados);
conferir("indOp fora da tabela", tem(comIbs, "indOp fora da tabela"));
conferir("cClassTrib ausente", tem(comIbs, "cClassTrib do IBS e da CBS ausente"));
conferir("destinatário sem identificação", tem(comIbs, "Destinatário do IBS e da CBS sem identificação"));
conferir("grupo ibscbs na raiz fora do lugar documentado", tem(analisarEmissao({ servico: [{}], ibscbs: { codigoOperacao: "100301" } }, dados), "fora do lugar documentado"));
const combinacao = (cct) => analisarEmissao({ servico: [{ ibscbs: { codigoOperacao: "100301", valores: { tributacao: { cst: "000", cct } } } }] }, dados);
conferir("combinação fora da correlação, com o aviso do Portal", combinacao("000006").some((a) => a.titulo.includes("fora da correlação")
  && a.severidade === "informacao" && a.detalhe.includes("apenas um trabalho inicial")));
conferir("combinação presente na correlação", !tem(combinacao("000001"), "fora da correlação"));
conferir("apelido confirmado pela lib", analisarEmissao({ prestador: { cpfcnpj: "1" } }, dados).some((a) => a.detalhe.includes("lê este dado com o nome cpfCnpj")));

const limpo = analisarEmissao({
  prestador: { cpfCnpj: "29062609000177", endereco: { codigoCidade: "4115200", cep: "87010000" } },
  tomador: { cpfCnpj: "12345678909", email: "cliente@exemplo.com.br", endereco: { codigoCidade: "4115200", cep: "87010000" } },
  servico: [{
    codigo: "010101", valor: { servico: 1000 }, discriminacao: "Servico de consultoria",
    iss: { aliquota: 2, tipoTributacao: 6, exigibilidade: 1 },
    retencao: { pis: { aliquota: 0.65, baseCalculo: 1000, valor: 6.5 } },
    ibscbs: { codigoOperacao: "100301", valores: { tributacao: { cst: "000", cct: "000001" } } }
  }]
}, dados);
const graves = limpo.filter((a) => a.severidade !== "informacao");
conferir("JSON correto sem erro nem alerta", graves.length === 0, JSON.stringify(graves.map((a) => a.titulo)));

console.log("\n== validador: cada conferência em js/analise ==");
const notaCorreta = () => ({
  prestador: { cpfCnpj: "29062609000177", endereco: { codigoCidade: "4115200", cep: "87010000" } },
  tomador: { cpfCnpj: "12345678909", razaoSocial: "Cliente", endereco: { codigoCidade: "4115200", cep: "87010000" } },
  servico: [{
    codigo: "010101", valor: { servico: 1000 }, discriminacao: "Consultoria", iss: { aliquota: 2, tipoTributacao: 6, exigibilidade: 1 },
    ibscbs: { codigoOperacao: "100301", valores: { tributacao: { cst: "000", cct: "000001" } } }
  }]
});
const analisarVariacao = (mudar) => {
  const nota = notaCorreta();
  mudar(nota);
  return analisarEmissao(nota, dados);
};
const acusa = (achados, titulo, campo) => achados.some((a) => a.titulo.startsWith(titulo) && a.campo === campo);
const casosPorConferencia = [
  ["texto: caractere invisível", (n) => { n.tomador.razaoSocial = "Cliente X"; }, "Caractere invisível", "tomador.razaoSocial"],
  ["texto: espaço nas extremidades", (n) => { n.tomador.razaoSocial = " Cliente "; }, "Espaço nas extremidades", "tomador.razaoSocial"],
  ["texto: campo vazio", (n) => { n.tomador.razaoSocial = ""; }, "Campo enviado vazio", "tomador.razaoSocial"],
  ["campos: vírgula decimal", (n) => { n.servico[0].valor.servico = "1,5"; }, "Número com vírgula decimal", "servico[0].valor.servico"],
  ["campos: booleano como texto", (n) => { n.servico[0].iss.retido = "true"; }, "Booleano enviado como texto", "servico[0].iss.retido"],
  ["documentos: documento com pontuação", (n) => { n.prestador.cpfCnpj = "29.062.609/0001-77"; }, "Documento com pontuação", "prestador.cpfCnpj"],
  ["valores: valor negativo", (n) => { n.servico[0].valor.servico = -10; }, "Valor negativo", "servico[0].valor.servico"],
  ["retenções: alíquota sem valor", (n) => { n.servico[0].retencao = { pis: { aliquota: 0.65, baseCalculo: 1000 } }; }, "Alíquota de PIS sem valor", "servico[0].retencao.pis"],
  ["retenções: PIS truncado", (n) => { n.servico[0].retencao = { pis: { aliquota: 3, baseCalculo: 333.33, valor: 9.99 } }; }, "PIS calculado com truncamento", "servico[0].retencao.pis.valor"],
  ["retenções: CSLL arredondada", (n) => { n.servico[0].retencao = { csll: { aliquota: 1, baseCalculo: 1234.56, valor: 12.35 } }; }, "CSLL calculado com arredondamento", "servico[0].retencao.csll.valor"],
  ["esquema: valor fora da documentação", (n) => { n.versaoEsquema = "RTC9"; }, "versaoEsquema fora dos valores aceitos", "versaoEsquema"],
  ["retenções: tipo divergente", (n) => { n.versaoEsquema = "RTC007"; n.servico[0].retencao = { pis: { aliquota: 0.65, baseCalculo: 1000, valor: 6.5 }, tipoRetencaoPisCofinsCSLL: "3" }; }, "tipoRetencaoPisCofinsCSLL diferente dos valores retidos", "servico[0].retencao.tipoRetencaoPisCofinsCSLL"],
  ["retenções: apuração própria sem versaoEsquema", (n) => { n.servico[0].apuracaoPropria = { pis: { valor: 6.5 } }; }, "Grupo apuracaoPropria ignorado", "servico[0].apuracaoPropria"],
  ["retenções: apuração própria com retenção", (n) => { n.versaoEsquema = "RTC009"; n.servico[0].apuracaoPropria = { pis: { valor: 6.5 } }; n.servico[0].retencao = { pis: { aliquota: 0.65, baseCalculo: 1000, valor: 6.5 } }; }, "Apuração própria junto com retenção", "servico[0].apuracaoPropria"],
  ["ISS: serviço sem o grupo iss", (n) => { delete n.servico[0].iss; }, "Serviço sem o grupo iss", "servico[0].iss"],
  ["ISS: alíquota em fração", (n) => { n.servico[0].iss.aliquota = 0.05; }, "Alíquota de ISS possivelmente em fração", "servico[0].iss.aliquota"],
  ["agregador: serviço como objeto", (n) => { n.servico = { ...n.servico[0], valor: { servico: -1 } }; }, "Valor negativo", "servico.valor.servico"],
  ["de-para: dois serviços", (n) => { n.servico.push({ ...n.servico[0] }); }, "Mais de um serviço na mesma nota", "servico"],
  ["de-para: valor fora da documentação", (n) => { n.emitente = { tipo: 7 }; }, "Valor fora dos aceitos pela documentação da API", "emitente.tipo"],
  ["de-para: número como texto", (n) => { n.servico[0].infExterior = { modoPrestacao: "1" }; }, "Número enviado como texto em campo que a lib só lê como número", "servico[0].infExterior.modoPrestacao"],
  ["de-para: conversão de código", (n) => { n.servico[0].iss.tipoTributacao = 1; }, "Conversão de tipoTributacao para tribISSQN", "servico[0].iss.tipoTributacao"],
  ["de-para: campo documentado que a lib não lê", (n) => { n.intermediario = { codigoNif: "1" }; }, "Campo documentado que a lib do Nacional não lê", "intermediario.codigoNif"]
];
for (const [titulo, mudar, achadoEsperado, campo] of casosPorConferencia) {
  const achados = analisarVariacao(mudar);
  conferir(titulo, acusa(achados, achadoEsperado, campo), JSON.stringify(achados.map((a) => `${a.titulo} @ ${a.campo}`)));
}
const duasNotas = [notaCorreta(), notaCorreta()];
duasNotas[1].servico[0].valor.servico = -5;
conferir("agregador: lista de notas prefixa o campo com a posição", acusa(analisarEmissao(duasNotas, dados), "Valor negativo", "nota[1].servico[0].valor.servico"));
const lote = [notaCorreta(), { ...notaCorreta(), versaoEsquema: "RTC009" }];
lote.forEach((nota) => { nota.servico[0].ibscbs = { ...nota.servico[0].ibscbs, valores: { tributacao: { cst: "000" } } }; });
const semClassificacao = analisarEmissao(lote, dados).filter((a) => a.titulo.startsWith("cClassTrib do IBS"));
conferir("agregador: cada nota segue o leiaute do próprio versaoEsquema", semClassificacao.map((a) => `${a.campo.slice(0, 7)} ${a.leiaute}`).join() === "nota[0] 1.01,nota[1] 1.02",
  JSON.stringify(semClassificacao.map((a) => [a.campo, a.leiaute])));
conferir("agregador: tag que mudou de lugar no 1.02 leva o item da NT 009 e o escopo", semClassificacao[1]?.item === "2.16" && semClassificacao[1]?.escopo.includes("Nacional")
  && !semClassificacao[0]?.item && !semClassificacao[0]?.escopo, JSON.stringify(semClassificacao));
const empate = analisarVariacao((n) => { n.prestador.endereco.cep = "8701000 "; }).map((a) => a.titulo);
conferir("agregador: no mesmo campo e severidade, regras declarativas vêm antes das de texto",
  empate.indexOf("CEP do prestador fora do leiaute") >= 0 && empate.indexOf("CEP do prestador fora do leiaute") < empate.findIndex((t) => t.startsWith("Caractere invisível")), JSON.stringify(empate));

console.log("\n== tela agrupada de consulta ==");
const catalogo = JSON.parse(readFileSync("./definicoes/rotas.json", "utf8")).rotas;
const porIdCatalogo = new Map(catalogo.map((rota) => [rota.id, rota]));
const agrupada = porIdCatalogo.get("consulta");
conferir("consulta agrupada no catálogo", agrupada?.tela === "variantes" && agrupada.variantes.length === 3);
const referenciadas = agrupada.variantes.flatMap((v) => [v.rota, v.alternativa].filter(Boolean));
conferir("variantes apontam para rotas existentes e ocultas", referenciadas.every((id) => porIdCatalogo.get(id)?.oculta === true), referenciadas.join(", "));
conferir("só o ID tem versão completa", agrupada.variantes.filter((v) => v.alternativa).map((v) => v.id).join() === "id");
conferir("completa por ID usa /nfse/{item}", porIdCatalogo.get("consulta-id-completa").caminho === "/nfse/{item}");
conferir("simplificada por ID usa /nfse/consultar/{item}", porIdCatalogo.get("consulta-id").caminho === "/nfse/consultar/{item}");
conferir("rotas antigas soltas removidas", !porIdCatalogo.has("consulta-completa"));
const escolhaCompletaPorId = varianteEscolhida(agrupada, "id", true);
conferir("toggle ligado no ID escolhe a consulta completa", escolhaCompletaPorId.idRota === "consulta-id-completa" && escolhaCompletaPorId.usaAlternativa);
conferir("toggle desligado no ID fica na simplificada", varianteEscolhida(agrupada, "id", false).idRota === "consulta-id");
const escolhaSemAlternativa = varianteEscolhida(agrupada, "integracao", true);
conferir("variante sem alternativa ignora o toggle", escolhaSemAlternativa.idRota === "consulta-integracao" && !escolhaSemAlternativa.usaAlternativa);
conferir("modo desconhecido volta para a primeira variante", varianteEscolhida(agrupada, "inexistente", false).variante.id === agrupada.variantes[0].id);

console.log("\n== contrato com a documentação do PlugNotas ==");
const contrato = {
  "consulta-id": "GET /nfse/consultar/{item}", "consulta-id-completa": "GET /nfse/{item}",
  "consulta-integracao": "GET /nfse/consultar/{item}/{cnpj}", "consulta-periodo": "GET /nfse/consultar/periodo",
  xml: "GET /nfse/xml/{item}", pdf: "GET /nfse/pdf/{item}", "pdf-regerar": "POST /nfse/pdf/{item}",
  email: "POST /nfse/email/{item}", cancelar: "POST /nfse/cancelar/{item}", "cancelar-status": "GET /nfse/cancelar/status/{item}",
  eventos: "POST /nfse/eventos/{item}", sincronizar: "POST /nfse/sincronizar", interromper: "POST /nfse/interromper",
  "empresa-cnpj": "GET /empresa/{item}", "empresa-lista": "GET /empresa", "empresa-logotipo": "GET /empresa/{item}/logotipo",
  "webhook-empresa": "GET /empresa/{item}/webhook", "webhook-empresa-teste": "POST /empresa/{item}/webhook/verify",
  "webhook-organizacao": "GET /webhook", "webhook-organizacao-teste": "POST /webhook/verify",
  "certificado-consulta": "GET /certificado/{item}", "certificado-lista": "GET /certificado"
};
const divergentes = Object.entries(contrato).filter(([id, esperado]) => {
  const rota = porIdCatalogo.get(id);
  return !rota || `${rota.metodo} ${rota.caminho}` !== esperado;
});
conferir("método e caminho de todas as rotas iguais aos da documentação", divergentes.length === 0, JSON.stringify(divergentes));
conferir("base do catálogo igual à origem que pode receber a API Key", JSON.parse(readFileSync("./definicoes/rotas.json", "utf8")).base === ORIGEM_PLUGNOTAS);
conferir("todo caminho do catálogo começa com /", catalogo.filter((rota) => rota.caminho).every((rota) => rota.caminho.startsWith("/")));
const destinos = (id) => (porIdCatalogo.get(id).campos || []).map((c) => `${c.destino}${c.obrigatorio ? "*" : ""}`).sort().join(",");
conferir("período com parâmetros na URL e só cpfCnpj obrigatório", destinos("consulta-periodo") === "consulta.cpfCnpj*,consulta.dataFinal,consulta.dataInicial,consulta.hashProximaPagina", destinos("consulta-periodo"));
conferir("cancelamento com codigo e motivo no corpo", destinos("cancelar") === "corpo.codigo,corpo.motivo");
conferir("e-mail com destinatarios e reenvio no corpo", destinos("email") === "corpo.destinatarios*,corpo.reenvio");
conferir("eventos com tipo obrigatório", destinos("eventos").includes("corpo.tipo*"));
conferir("lista de empresas pagina por hashProximaPagina", destinos("empresa-lista") === "consulta.hashProximaPagina");
conferir("interrupção sem observação de dúvida", !porIdCatalogo.get("interromper").observacao);
conferir("interrupção envia até 50 IDs por requisição", porIdCatalogo.get("interromper").entrada.limitePorRequisicao === 50);
conferir("sincronização sem limite por requisição", porIdCatalogo.get("sincronizar").entrada.limitePorRequisicao === undefined);
const doGrupoEmpresa = catalogo.filter((rota) => rota.grupo === "Empresa" && rota.metodo);
const escrita = doGrupoEmpresa.filter((rota) => rota.metodo !== "GET");
conferir("grupo Empresa só com leitura e os dois testes de webhook", escrita.map((r) => r.id).sort().join() === "webhook-empresa-teste,webhook-organizacao-teste");
conferir("testes de webhook pedem confirmação", escrita.every((rota) => rota.sensivel && rota.confirmar));
conferir("relatório de NFS-e removido", !catalogo.some((rota) => rota.id.startsWith("relatorio")));
conferir("telas agrupadas apontam para rotas existentes",
  catalogo.filter((r) => r.tela === "variantes").every((r) => r.variantes.every((v) => porIdCatalogo.get(v.rota)?.oculta && (!v.alternativa || porIdCatalogo.get(v.alternativa)?.oculta))));

console.log("\n== catálogo: conferência genérica de todas as rotas ==");
const TIPOS_DE_ENTRADA = ["lote", "lote-conjunto", "formulario"];
const TIPOS_DE_RESULTADO = ["tabela", "json", "arquivo", "mensagem"];
const DESTINO_DO_CAMPO = /^(?:corpo|caminho|consulta)\.[^.]+$/;
const codigoDaEntrada = readFileSync("./js/telas/lote/entrada.js", "utf8");
const tiposDeCampoTratados = new Set([
  "texto",
  ...[...codigoDaEntrada.matchAll(/definicao\.tipo\s*[!=]==\s*"([^"]+)"/g)].map((achado) => achado[1]),
  ...[...(codigoDaEntrada.match(/\{([^{}]*)\}\[definicao\.tipo\]/)?.[1] || "").matchAll(/(\w+)\s*:/g)].map((achado) => achado[1])
]);
conferir("controle: tipos de campo lidos de lote/entrada.js", ["selecao", "booleano", "lista", "data", "competencia"].every((tipo) => tiposDeCampoTratados.has(tipo)),
  [...tiposDeCampoTratados].join(", "));
const rotasDosCatalogos = ["rotas", "rotas-nacional"].flatMap((nome) => {
  const rotas = ler(nome).rotas;
  const porId = new Map(rotas.map((rota) => [rota.id, rota]));
  return rotas.map((rota) => ({ nome, rota, porId }));
});
const conferirTodasAsRotas = (titulo, aceita) => {
  const recusadas = rotasDosCatalogos.filter(({ rota, porId }) => !aceita(rota, porId)).map(({ nome, rota }) => `${nome}:${rota.id}`);
  conferir(titulo, rotasDosCatalogos.length > 0 && recusadas.length === 0, recusadas.join(", "));
};
conferirTodasAsRotas("entrada.tipo é lote, lote-conjunto ou formulario (sem entrada, vale lote)",
  (rota) => !rota.entrada || TIPOS_DE_ENTRADA.includes(rota.entrada.tipo));
conferirTodasAsRotas("rota com caminho tem resultado.tipo tabela, json, arquivo ou mensagem",
  (rota) => (!rota.caminho && !rota.resultado) || TIPOS_DE_RESULTADO.includes(rota.resultado?.tipo));
conferirTodasAsRotas("resultado em tabela tem colunas",
  (rota) => rota.resultado?.tipo !== "tabela" || (Array.isArray(rota.resultado.colunas) && rota.resultado.colunas.length > 0));
conferirTodasAsRotas("campos[].destino começa com corpo., caminho. ou consulta. (ou fica ausente)",
  (rota) => (rota.campos || []).every((campo) => campo.destino === undefined || DESTINO_DO_CAMPO.test(campo.destino)));
conferirTodasAsRotas("campos[].tipo é um dos tratados por lote/entrada.js",
  (rota) => (rota.campos || []).every((campo) => tiposDeCampoTratados.has(campo.tipo)));
conferirTodasAsRotas("toda tela agrupada aponta para rotas existentes e ocultas do mesmo catálogo, na rota e na alternativa",
  (rota, porId) => rota.tela !== "variantes" || (rota.variantes?.length > 0
    && rota.variantes.every((variante) => [variante.rota, variante.alternativa].every((id, posicao) =>
      (posicao === 1 && id === undefined) || porId.get(id)?.oculta === true))));
const limitePorRequisicaoAceito = (rota) => rota.entrada?.limitePorRequisicao === undefined
  || (rota.entrada.tipo === "lote-conjunto" && Number.isInteger(rota.entrada.limitePorRequisicao) && rota.entrada.limitePorRequisicao > 0);
conferir("controle: limitePorRequisicao recusado fora de lote-conjunto, zero, fracionário ou em texto",
  [{ tipo: "lote", limitePorRequisicao: 50 }, { tipo: "lote-conjunto", limitePorRequisicao: 0 }, { tipo: "lote-conjunto", limitePorRequisicao: 2.5 },
    { tipo: "lote-conjunto", limitePorRequisicao: "50" }].every((entrada) => !limitePorRequisicaoAceito({ entrada }))
    && limitePorRequisicaoAceito({ entrada: { tipo: "lote-conjunto", limitePorRequisicao: 50 } }));
conferirTodasAsRotas("entrada.limitePorRequisicao só em lote-conjunto e como inteiro positivo", limitePorRequisicaoAceito);
conferirTodasAsRotas("entrada.removerPrefixo só em lote e em texto",
  (rota) => rota.entrada?.removerPrefixo === undefined || (rota.entrada.tipo === "lote" && typeof rota.entrada.removerPrefixo === "string" && rota.entrada.removerPrefixo !== ""));
const enderecosPorServidor = ler("rotas-nacional").ambientes.flatMap(({ id, rotulo, ...servidores }) =>
  Object.entries(servidores).map(([servidor, enderecos]) => ({ servidor: `${id}.${servidor}`, enderecos })));
const semQuemAceiteLetras = enderecosPorServidor.filter(({ enderecos }) => enderecos.every(({ recusaLetras }) => recusaLetras)).map(({ servidor }) => servidor);
conferir("todo servidor do Nacional tem um endereço que aceita letras, para nenhum identificador ficar sem consulta",
  enderecosPorServidor.length > 0 && semQuemAceiteLetras.length === 0, semQuemAceiteLetras.join(", "));
conferirTodasAsRotas("rota sensível tem texto de confirmação",
  (rota) => !rota.sensivel || (typeof rota.confirmar === "string" && rota.confirmar.trim() !== ""));

console.log(falhas === 0 ? "\nTodos os testes passaram." : `\n${falhas} teste(s) falharam.`);
process.exit(falhas === 0 ? 0 : 1);
