import { readFileSync, readdirSync } from "node:fs";
import { analisarEmissao } from "../js/analise.js";
import { percorrerValores } from "../js/analise/caminhos.js";
import { juntarLeiaute } from "../js/leiautes.js";

let falhas = 0;
const conferir = (titulo, condicao, extra = "") => {
  if (condicao) console.log(`  ok   ${titulo}`);
  else { console.log(`  FALHA ${titulo} ${extra}`); falhas++; }
};

const PASTA = "testes/fixtures/validador";
const lerDefinicao = (nome) => JSON.parse(readFileSync(`definicoes/${nome}.json`, "utf8"));
const plugnotas = lerDefinicao("plugnotas-nacional");
const leiautes = { "1.01": juntarLeiaute(lerDefinicao("nacional-101"), plugnotas), "1.02": juntarLeiaute(lerDefinicao("nacional-102"), plugnotas) };
const dados = { regras: lerDefinicao("regras-validacao"), leiautes, ibscbs: lerDefinicao("ibscbs"), situacao: lerDefinicao("situacao-nt009") };

function alterar(nota, valores) {
  const alterada = structuredClone(nota);
  Object.entries(valores).forEach(([caminho, valor]) => {
    const partes = caminho.split(/[.[\]]+/).filter(Boolean);
    const ultima = partes.pop();
    const alvo = partes.reduce((ponto, parte, posicao) => ponto[parte] ??= /^\d+$/.test(partes[posicao + 1] ?? ultima) ? [] : {}, alterada);
    if (valor === undefined) delete alvo[ultima];
    else alvo[ultima] = valor;
  });
  return alterada;
}

const SERVICO = "servico[0]";
const IBS = `${SERVICO}.ibscbs`;
const CONDOMINIO = `${IBS}.condominio`;
const EXTERIOR = `${SERVICO}.infExterior`;
const COMPRA_GOVERNAMENTAL = { [`${IBS}.tipoEnteGovernamental`]: 1, [`${IBS}.tipoOperacao`]: 2, [`${IBS}.referenciasNFSe`]: [{ chave: "9".repeat(50) }] };
const IGNORADO = "alerta: Campo que a API ignora sem RTC009";
const RECUSADO = "erro: Campo recusado com RTC009";
const NAO_ACEITO = "erro: Campo ainda não aceito pela API";
const SEM_ESQUEMA = { versaoEsquema: undefined };
const DAS_RETENCOES = [
  `informacao: Soma das contribuições retidas em vRetCSLL @ ${SERVICO}.retencao`,
  `informacao: tpRetPisCofins calculado pela API @ ${SERVICO}.retencao`
];
const DOS_ITENS_PENDENTES = [`${SERVICO}.codigoAtividadeSN`, `${IBS}.pagamentosVinculados`, `${IBS}.tpNFSeDebito`];
const documentadoComo = (caminho) => caminho.replace(/\[\d+\]/g, "[]");
const aindaNaoAceito = (caminho) => ({ ...plugnotas.grupos, ...plugnotas.campos })[documentadoComo(caminho)].naoAceito;
const SUBSTITUIDOS = [
  ["deducao", [{ forma: 1, tipo: 2, valorDeduzir: 10 }], "ajusteBC"],
  [`${SERVICO}.valor.deducoes`, 10, "valorAjusteBCISSQN"],
  [`${SERVICO}.valor.percentualDeducoes`, 10, "percentualAjusteBCISSQN"],
  [`${IBS}.valores.operacao.documentosReferenciados`, [{ dataEmissao: "2026-12-10" }], "ajusteBC"],
  [`${EXTERIOR}.numeroDeclaracaoImp`, "123456789012", "numeroDUIMP"],
  [`${EXTERIOR}.numeroRegistroExp`, "123456789012", "numeroDUE"],
  [`${EXTERIOR}.valorServicos`, 1000, "valorFatura"],
  [`${IBS}.imovel.inscricaoFiscal`, "1", "unidadesImoveis"],
  [`${IBS}.imovel.codigoCIB`, "1234567A", "unidadesImoveis"],
  [`${IBS}.imovel.endereco`, { cep: "87013000" }, "unidadesImoveis"]
];

const CENARIOS = {
  "sem-versao-esquema": {
    leiaute: "1.01",
    variacoes: [
      ["na homologação, a Sefin rejeita", {}, ["erro: Homologação sem versaoEsquema RTC009 @ versaoEsquema"], "homologacao"],
      ["grupo da NT 009 é ignorado pela API", { [`${CONDOMINIO}.dataVencimentoOriginal`]: "2026-12-10" }, [`${IGNORADO} @ ${CONDOMINIO}`]],
      ["competência antes do prazo, sem o grupo ibscbs", { [IBS]: undefined, "rps.competencia": "2026-09-30" }, [`informacao: JSON sem o grupo ibscbs @ ${IBS}`]]
    ]
  },
  rtc007: {
    leiaute: "1.01",
    achados: DAS_RETENCOES,
    variacoes: [
      ["RTC009 mantém as regras do RTC007", { versaoEsquema: "RTC009" }, DAS_RETENCOES],
      ["sem o campo, PIS e COFINS seguem como apuração própria", SEM_ESQUEMA,
        [`alerta: PIS e COFINS de retencao vão como apuração própria @ ${SERVICO}.retencao`, `informacao: tpRetPisCofins fora do XML @ ${SERVICO}.retencao.tipoRetencaoPisCofinsCSLL`]],
      ["ajuste da NT 009 é ignorado pela API", { [`${IBS}.valorAjusteBCISSQN`]: 10 }, [`${IGNORADO} @ ${IBS}.valorAjusteBCISSQN`, ...DAS_RETENCOES]]
    ]
  },
  "rtc009-basico": {
    leiaute: "1.02",
    variacoes: [
      ["aceita também na homologação", {}, [], "homologacao"],
      ["sem o grupo ibscbs", { [IBS]: undefined }, [`alerta: JSON sem o grupo ibscbs @ ${IBS}`]],
      ["valor que o esquema não tem", { versaoEsquema: "RTC010" }, ["alerta: versaoEsquema fora dos valores aceitos @ versaoEsquema"]],
      ["compra governamental com a NFS-e referenciada", COMPRA_GOVERNAMENTAL, []],
      ["compra governamental sem a NFS-e referenciada", { ...COMPRA_GOVERNAMENTAL, [`${IBS}.referenciasNFSe`]: undefined },
        [`erro: Tipo de operação 2 ou 3 sem NFS-e referenciadas @ ${IBS}.referenciasNFSe`]],
      ["tipo de operação fora de compra governamental", { [`${IBS}.tipoOperacao`]: 1 }, [`erro: Tipo de operação fora dos casos permitidos @ ${IBS}.tipoOperacao`]]
    ]
  },
  "locacao-9903": {
    leiaute: "1.02",
    variacoes: [
      ["valor do serviço sem a copropriedade", { [`${SERVICO}.valor.servico`]: 6000 }, [`erro: Valor do serviço diferente da copropriedade @ ${SERVICO}.valor.servico`]],
      ["sem o grupo locacao", { [`${IBS}.imovel.locacao`]: undefined }, [`erro: Locação (99.03) sem o grupo locacao @ ${IBS}.imovel.locacao`]],
      ["sem RTC009, os grupos novos são ignorados, e nada confirma o código no 1.01", SEM_ESQUEMA, [`alerta: Código 99.02 a 99.05 no leiaute 1.01 @ ${SERVICO}.codigo`,
        ...["codigoMunicipio", "locacao", "unidadesImoveis"].map((campo) => `${IGNORADO} @ ${IBS}.imovel.${campo}`)]]
    ]
  },
  "condominio-9905": {
    leiaute: "1.02",
    variacoes: [
      ["cobranças que não somam o valor do serviço", { [`${CONDOMINIO}.cobrancas[1].valorCobranca`]: 150 }, [`erro: Valor do serviço diferente da soma das cobranças @ ${SERVICO}.valor.servico`]],
      ["detalhe 999 sem descrição", { [`${CONDOMINIO}.cobrancas[0].detalhes[1].descricaoDetalhe`]: undefined },
        [`erro: Detalhe do tipo 999 sem descrição @ ${CONDOMINIO}.cobrancas[0].detalhes[1].descricaoDetalhe`]],
      ["sem o grupo condominio", { [CONDOMINIO]: undefined, [`${SERVICO}.valor.descontoCondicionado`]: undefined }, [`erro: Condomínio (99.05) sem o grupo condominio @ ${CONDOMINIO}`]]
    ]
  },
  "comercio-exterior": {
    leiaute: "1.02",
    variacoes: [
      ["sem o grupo infExterior", { [EXTERIOR]: undefined }, [`erro: Operação com o exterior sem o grupo infExterior @ ${EXTERIOR}`]],
      ["exportação de bens sem a DU-E", { [`${EXTERIOR}.numeroDUE`]: undefined }, [`erro: Exportação de bens sem a DU-E @ ${EXTERIOR}.numeroDUE`]],
      ["endereço do tomador incompleto", { "tomador.endereco.numero": undefined }, ["erro: Endereço no exterior incompleto @ tomador.endereco.numero"]]
    ]
  },
  "ajuste-bc": {
    leiaute: "1.02",
    variacoes: [
      ["ajuste maior que o documento", { [`${IBS}.ajusteBC[0].valorAjusteAplicado`]: 901 }, [`erro: Ajuste aplicado acima do valor do documento @ ${IBS}.ajusteBC[0].valorAjusteAplicado`]],
      ["fornecedor do exterior sem NIF", { [`${IBS}.ajusteBC[1].fornecedor.nif`]: undefined }, [`erro: Fornecedor com endereço no exterior e sem NIF @ ${IBS}.ajusteBC[1].fornecedor.nif`]],
      ["sem RTC009, o grupo é ignorado", SEM_ESQUEMA, [`${IGNORADO} @ ${IBS}.ajusteBC`]]
    ]
  },
  "cst-400": {
    leiaute: "1.02",
    variacoes: [
      ["indOp em CST sem tributação", { [`${IBS}.codigoOperacao`]: "060101" }, [`erro: indOp em CST sem tributação do IBS e da CBS @ ${IBS}.codigoOperacao`]],
      ["tributação regular em CST sem tributação", { [`${IBS}.valores.tributacao.regular`]: { cst: "000", cct: "000001" } },
        [`erro: Grupo gIBSCBS em CST sem tributação do IBS e da CBS @ ${IBS}.valores.tributacao.regular`]],
      ["no leiaute 1.01, o indOp é obrigatório", SEM_ESQUEMA, [`erro: indOp do IBS e da CBS ausente @ ${IBS}.codigoOperacao`]]
    ]
  },
  "campo-nao-liberado": {
    leiaute: "1.02",
    achados: DOS_ITENS_PENDENTES.filter(aindaNaoAceito).map((campo) => `${NAO_ACEITO} @ ${campo}`),
    variacoes: [["sem RTC009, os três são ignorados", SEM_ESQUEMA, DOS_ITENS_PENDENTES.map((campo) => `${IGNORADO} @ ${campo}`)]]
  }
};

const lerNota = (nome) => JSON.parse(readFileSync(`${PASTA}/${nome}.json`, "utf8"));
const analisar = (nota, ambiente = "producao") => analisarEmissao(nota, { ...dados, ambiente });
const resumir = (achados) => achados.map(({ severidade, titulo, campo }) => `${severidade}: ${titulo} @ ${campo}`);
const iguais = (achados, esperados) => JSON.stringify(resumir(achados).sort()) === JSON.stringify([...esperados].sort());
const comFonte = (achados) => achados.every(({ detalhe, fonte, tags, item, escopo, leiaute }) => detalhe && fonte && !/undefined|NaN|[{}]/.test(`${detalhe} ${fonte}`)
  && tags.every((chave) => leiautes[leiaute].porChave.has(chave)) && (!item || escopo.includes("Nacional")));

console.log("\n== notas de ponta a ponta ==");
const naPasta = readdirSync(PASTA).map((arquivo) => arquivo.replace(/\.json$/, "")).sort();
conferir("toda nota da pasta tem cenário", naPasta.join() === Object.keys(CENARIOS).sort().join(), naPasta.join(", "));
Object.entries(CENARIOS).forEach(([nome, { leiaute, achados: esperados = [], variacoes }]) => {
  const nota = lerNota(nome);
  const naoDocumentados = [];
  percorrerValores(nota, "", (valor, caminho) => {
    const documentado = documentadoComo(caminho);
    if (!plugnotas.campos[documentado]) naoDocumentados.push(documentado);
  });
  conferir(`${nome}: usa só campos da documentação da API`, naoDocumentados.length === 0, naoDocumentados.join(", "));
  const achados = analisar(nota);
  conferir(`${nome}: ${esperados.length || "nenhum"} achado${esperados.length > 1 ? "s" : ""} no leiaute ${leiaute}`, iguais(achados, esperados) && comFonte(achados)
    && achados.every((achado) => achado.leiaute === leiaute), resumir(achados).join("\n"));
  variacoes.forEach(([descricao, valores, esperadosNaVariacao, ambiente]) => {
    const naVariacao = analisar(alterar(nota, valores), ambiente);
    conferir(`${nome}: ${descricao}`, iguais(naVariacao, esperadosNaVariacao) && comFonte(naVariacao), resumir(naVariacao).join("\n"));
  });
});

console.log("\n== campos que a NT 009 substituiu ==");
SUBSTITUIDOS.forEach(([campo, valor, substituto]) => {
  const doCampo = (versaoEsquema) => analisar(alterar(lerNota("rtc009-basico"), { versaoEsquema, [campo]: valor })).filter((achado) => achado.campo === campo);
  const [recusado] = doCampo("RTC009");
  conferir(`${campo} dá lugar a ${substituto}`, resumir([recusado]).join() === `${RECUSADO} @ ${campo}` && recusado.detalhe.split("Substitutos na documentação: ")[1].includes(substituto)
    && recusado.item && recusado.escopo.includes("Nacional") && doCampo(undefined).every(({ titulo }) => !titulo.includes("RTC009")), JSON.stringify([recusado, doCampo(undefined)]));
});

console.log(falhas ? `\n${falhas} FALHA(S)` : "\nCENÁRIOS OK");
process.exit(falhas ? 1 : 0);
