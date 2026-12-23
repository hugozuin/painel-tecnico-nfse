import { textoDaExecucao } from "../textos-nt009.js";
import { achado, ESCOPO_NACIONAL, FONTES } from "./achado.js";

export const RAIZ_DA_DPS = "NFSe/infNFSe/DPS/infDPS/";
export const CHAVES = {
  pAliq: `${RAIZ_DA_DPS}valores/trib/tribMun/pAliq`,
  vPis: `${RAIZ_DA_DPS}valores/trib/tribFed/piscofins/vPis`,
  vCofins: `${RAIZ_DA_DPS}valores/trib/tribFed/piscofins/vCofins`,
  vRetCSLL: `${RAIZ_DA_DPS}valores/trib/tribFed/vRetCSLL`,
  tpRetPisCofins: `${RAIZ_DA_DPS}valores/trib/tribFed/piscofins/tpRetPisCofins`,
  grupoIbsCbs: `${RAIZ_DA_DPS}IBSCBS`,
  cIndOp: `${RAIZ_DA_DPS}IBSCBS/cIndOp`,
  cstIbsCbs: `${RAIZ_DA_DPS}IBSCBS/valores/trib/CST`,
  cClassTrib: `${RAIZ_DA_DPS}IBSCBS/valores/trib/cClassTrib`,
  destCNPJ: `${RAIZ_DA_DPS}dest/CNPJ`,
  destCPF: `${RAIZ_DA_DPS}dest/CPF`,
  destNIF: `${RAIZ_DA_DPS}dest/NIF`,
  destNaoNIF: `${RAIZ_DA_DPS}dest/cNaoNIF`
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

const LIMITE_DA_CITACAO = 450;

function citar(regra) {
  const texto = regra.replace(/\s+/g, " ").trim();
  return texto.length > LIMITE_DA_CITACAO ? `${texto.slice(0, texto.lastIndexOf(" ", LIMITE_DA_CITACAO))} [...]` : texto;
}

export function regraDoAnexo(contexto, chave, codigo, trecho = "") {
  const entrada = contexto.porChave.get(chave);
  const regra = entrada?.regras?.find((oficial) => oficial.codigo === codigo && oficial.regra.includes(trecho));
  return regra ? {
    regra: regra.regra, item: contexto.comRtc009 ? regra.item || entrada.item || "" : "",
    detalhe: [`Regra ${codigo}: "${citar(regra.regra)}"`, textoDaExecucao(regra)].filter(Boolean).join(" "),
    fonte: fonteDoAnexo(contexto, `regra ${codigo} de ${entrada.tag}`)
  } : null;
}

export function apontarRegra(contexto, registrar, { codigo, chave, severidade, titulo, campo, complemento, fonte }) {
  const tag = contexto.traduzir(chave);
  const oficial = regraDoAnexo(contexto, tag, codigo);
  if (!oficial) return;
  registrar({
    ...achado(severidade, titulo, campo, [oficial.detalhe, complemento].filter(Boolean).join(" "), [oficial.fonte, fonte].filter(Boolean).join("; "), [tag]),
    item: oficial.item, escopo: ESCOPO_NACIONAL
  });
}

function regraNoLeiaute(regra, contexto, traduzir) {
  if (regra.leiautes && !regra.leiautes.includes(contexto.leiaute)) return null;
  const completar = (texto) => texto?.replaceAll("{leiaute}", contexto.leiaute).replaceAll("{documentacao}", fonteDaDocumentacao(contexto));
  const tags = (regra.tags || []).map(traduzir);
  const oficial = regra.codigo ? regraDoAnexo(contexto, tags[0], regra.codigo, regra.trecho) : null;
  if (regra.codigo && !oficial) return null;
  return {
    ...regra, tags, item: oficial?.item, doAnexo: Boolean(oficial),
    mensagem: [oficial?.detalhe, completar(regra.mensagem)].filter(Boolean).join(" "),
    fonte: [oficial?.fonte, completar(regra.fonte)].filter(Boolean).join("; ")
  };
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
  const contexto = {
    esquema, leiaute, ambiente: dados.ambiente || "producao", comRtc007: valeComo.includes("RTC007"), comRtc009: valeComo.includes("RTC009"),
    leiauteDaNt009: dados.leiautes?.[LEIAUTE_DA_NT009] || null, situacao: dados.situacao || null,
    documentacao: carregado?.documentacao || { campos: {}, grupos: {} },
    comEsquema: esquema ? `Com versaoEsquema ${esquema}` : "Sem versaoEsquema",
    porChave: carregado?.porChave || new Map(), porJson, porJsonDireto, nomesDaLib, ibscbs: dados.ibscbs || null,
    traduzir, chaves: Object.fromEntries(Object.entries(CHAVES).map(([nome, chave]) => [nome, traduzir(chave)])),
    avisoDaCorrelacao: dados.situacao?.fontes[dados.ibscbs?.fontes.correlacao]?.aviso || "",
    entradasComPlugNotas: entradas.filter((entrada) => entrada.plugnotas?.situacao === "preenchida"),
    versaoDaDocumentacao: carregado?.fontes.plugnotas.api || "", apelidos: dados.regras?.apelidos || {}, prazoDoIbsCbs: dados.regras?.prazoDoIbsCbs || null
  };
  const regrasDeclarativas = (dados.regras?.regras || []).map((regra) => regraNoLeiaute(regra, contexto, traduzir)).filter(Boolean);
  return { ...contexto, regrasDeclarativas };
}

export function chavesDoJson(contexto, caminhoJson) {
  return (contexto.porJson.get(caminhoJson) || []).map(chaveDaEntrada);
}

export function significadoDoCodigo(entrada, codigo) {
  const linha = String(entrada?.descricao || "").split("\n").map((parte) => parte.trim())
    .find((parte) => new RegExp(`^${codigo}\\s*-\\s*`).test(parte));
  return linha ? linha.replace(/;$/, "") : "";
}
