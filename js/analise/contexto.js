import { FONTES } from "./achado.js";

const RAIZ = "NFSe/infNFSe/DPS/infDPS/";
export const CHAVES = {
  pAliq: `${RAIZ}valores/trib/tribMun/pAliq`,
  vPis: `${RAIZ}valores/trib/tribFed/piscofins/vPis`,
  vCofins: `${RAIZ}valores/trib/tribFed/piscofins/vCofins`,
  vRetCSLL: `${RAIZ}valores/trib/tribFed/vRetCSLL`,
  tpRetPisCofins: `${RAIZ}valores/trib/tribFed/piscofins/tpRetPisCofins`,
  grupoIbsCbs: `${RAIZ}IBSCBS`,
  cIndOp: `${RAIZ}IBSCBS/cIndOp`,
  cstIbsCbs: `${RAIZ}IBSCBS/valores/trib/CST`,
  cClassTrib: `${RAIZ}IBSCBS/valores/trib/cClassTrib`,
  destCNPJ: `${RAIZ}dest/CNPJ`,
  destCPF: `${RAIZ}dest/CPF`,
  destNIF: `${RAIZ}dest/NIF`,
  destNaoNIF: `${RAIZ}dest/cNaoNIF`
};

const ESQUEMAS = {
  "": { leiaute: "1.01", valeComo: ["ausente"] },
  RTC007: { leiaute: "1.01", valeComo: ["RTC007"] },
  RTC009: { leiaute: "1.02", valeComo: ["RTC009", "RTC007"] }
};

const LEIAUTE_DA_NT009 = ESQUEMAS.RTC009.leiaute;

export const ESQUEMAS_ACEITOS = Object.keys(ESQUEMAS).filter(Boolean);

export const AMBIENTES = { producao: "Produção", homologacao: "Homologação" };

export function esquemaDaNota(nota) {
  const informado = nota?.versaoEsquema ?? "";
  return Object.hasOwn(ESQUEMAS, informado) ? String(informado) : "";
}

export const leiauteDoEsquema = (esquema) => ESQUEMAS[esquema].leiaute;

export const chaveDaEntrada = (entrada) => `${entrada.caminho}${entrada.tag}`;

export const fonteDoXsd = (contexto, assunto) => `XSD ${contexto.leiaute} (${assunto})`;

export const fonteDoAnexo = (contexto, assunto) => `Anexo I ${contexto.leiaute} (${assunto})`;

export const fonteDaDocumentacao = ({ versaoDaDocumentacao }) => (versaoDaDocumentacao
  ? `${FONTES.documentacaoApi} (${versaoDaDocumentacao})` : FONTES.documentacaoApi);

const leituraVale = (valeComo) => ({ condicoes = [] }) => condicoes.filter(({ campo }) => campo === "versaoEsquema")
  .every(({ tipo, valores }) => valores.some((valor) => valeComo.includes(valor)) === (tipo === "quando"));

function camposNoEsquema(plugnotas, valeComo) {
  const leituras = (plugnotas?.origens || []).flatMap(({ campos }) => campos || []);
  const lidos = new Set(leituras.filter(leituraVale(valeComo)).map(({ json }) => json));
  const ignorados = new Set(leituras.map(({ json }) => json).filter((json) => !lidos.has(json)));
  return (campos = []) => campos.filter((campo) => !ignorados.has(campo));
}

function tradutorDeChaves(leiaute) {
  const chaveNoOutro = new Map();
  (leiaute?.entradas || []).filter(({ outroLeiaute }) => outroLeiaute?.caminhos && !outroLeiaute.doGrupo).forEach((entrada) => {
    entrada.outroLeiaute.caminhos.filter((chave) => !chaveNoOutro.has(chave)).forEach((chave) => chaveNoOutro.set(chave, chaveDaEntrada(entrada)));
  });
  return (chave) => (leiaute?.porChave.has(chave) ? chave : chaveNoOutro.get(chave) || chave);
}

function regraNoLeiaute(regra, leiaute, traduzir) {
  const completar = (texto) => texto?.replaceAll("{leiaute}", leiaute);
  return { ...regra, mensagem: completar(regra.mensagem), fonte: completar(regra.fonte), tags: (regra.tags || []).map(traduzir) };
}

export function criarContexto(dados, esquema = "") {
  const { leiaute, valeComo } = ESQUEMAS[esquema];
  const carregado = dados.leiautes?.[leiaute];
  const entradas = carregado?.entradas || [];
  const traduzir = tradutorDeChaves(carregado);
  const porJson = new Map();
  const porJsonDireto = new Map();
  const nomesDaLib = new Set();
  const acrescentar = (mapa, caminho, entrada) => {
    if (!mapa.has(caminho)) mapa.set(caminho, []);
    mapa.get(caminho).push(entrada);
  };
  entradas.forEach((entrada) => {
    const noEsquema = camposNoEsquema(entrada.plugnotas, valeComo);
    noEsquema(entrada.plugnotas?.json).forEach((caminho) => acrescentar(porJson, caminho, entrada));
    noEsquema(entrada.plugnotas?.jsonCopiaDireta).forEach((caminho) => acrescentar(porJsonDireto, caminho, entrada));
    (entrada.plugnotas?.json || []).flatMap((caminho) => caminho.split(".")).forEach((parte) => nomesDaLib.add(parte.replace("[]", "")));
  });
  return {
    esquema, leiaute, ambiente: dados.ambiente || "producao", comRtc007: valeComo.includes("RTC007"), comRtc009: valeComo.includes("RTC009"),
    leiauteDaNt009: dados.leiautes?.[LEIAUTE_DA_NT009] || null, situacao: dados.situacao || null,
    documentacao: carregado?.documentacao || { campos: {}, grupos: {} },
    comEsquema: esquema ? `Com versaoEsquema ${esquema}` : "Sem versaoEsquema",
    porChave: carregado?.porChave || new Map(), porJson, porJsonDireto, nomesDaLib, ibscbs: dados.ibscbs || null,
    chaves: Object.fromEntries(Object.entries(CHAVES).map(([nome, chave]) => [nome, traduzir(chave)])),
    avisoDaCorrelacao: dados.situacao?.fontes[dados.ibscbs?.fontes.correlacao]?.aviso || "",
    entradasComPlugNotas: entradas.filter((entrada) => entrada.plugnotas?.situacao === "preenchida"),
    versaoDaDocumentacao: carregado?.fontes.plugnotas.api || "",
    regrasDeclarativas: (dados.regras?.regras || []).map((regra) => regraNoLeiaute(regra, leiaute, traduzir)),
    apelidos: dados.regras?.apelidos || {}
  };
}

export function chavesDoJson(contexto, caminhoJson) {
  return (contexto.porJson.get(caminhoJson) || []).map(chaveDaEntrada);
}

export function regraDoAnexo(contexto, chave, codigo) {
  return contexto.porChave.get(chave)?.regras?.find((regra) => regra.codigo === codigo) || null;
}

export function significadoDoCodigo(entrada, codigo) {
  const linha = String(entrada?.descricao || "").split("\n").map((parte) => parte.trim())
    .find((parte) => new RegExp(`^${codigo}\\s*-\\s*`).test(parte));
  return linha ? linha.replace(/;$/, "") : "";
}
