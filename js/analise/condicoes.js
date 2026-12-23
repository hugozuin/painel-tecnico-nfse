import { informado, noMesmoItem, resolverCaminho } from "./caminhos.js";

const TAMANHO_DOS_CODIGOS = 6;
const DIGITOS_E_PONTUACAO = /^[\d.,/-]+$/;
const DATA_ISO = /^\d{4}-\d{2}-\d{2}/;

export function comparavel(valor) {
  const texto = String(valor).trim();
  const digitos = texto.replace(/\D/g, "");
  if (typeof valor === "number" || !digitos || !DIGITOS_E_PONTUACAO.test(texto)) return texto.toUpperCase();
  return digitos.replace(/^0+(?=\d)/, "");
}

export const codigoCompleto = (valor) => String(valor).replace(/\D/g, "").padStart(TAMANHO_DOS_CODIGOS, "0");

export function ordenavel(valor) {
  if (DATA_ISO.test(valor)) return String(valor).slice(0, 10);
  const numero = Number(valor);
  return informado(valor) && Number.isFinite(numero) ? numero : null;
}

const OPERADORES = {
  em: (valor, lista) => lista.map(comparavel).includes(comparavel(valor)),
  foraDe: (valor, lista) => !lista.map(comparavel).includes(comparavel(valor)),
  comecaCom: (valor, prefixos) => prefixos.some((prefixo) => codigoCompleto(valor).startsWith(prefixo)),
  naoComecaCom: (valor, prefixos) => !prefixos.some((prefixo) => codigoCompleto(valor).startsWith(prefixo)),
  aPartirDe: (valor, data) => DATA_ISO.test(valor) && ordenavel(valor) >= data
};

export const NOMES_DOS_OPERADORES = [...Object.keys(OPERADORES), "informado", "igualAoCampo"];

const valoresDoCampo = (documento, caminho, campo) => resolverCaminho(documento, noMesmoItem(caminho, campo)).map(({ valor }) => valor).filter(informado);

function vale(documento, caminho, condicao) {
  const valores = valoresDoCampo(documento, caminho, condicao.campo);
  if (condicao.informado !== undefined) return (valores.length > 0) === condicao.informado;
  if (condicao.igualAoCampo) {
    const outros = valoresDoCampo(documento, caminho, condicao.igualAoCampo).map(comparavel);
    return valores.some((valor) => outros.includes(comparavel(valor)));
  }
  const operador = Object.keys(OPERADORES).find((nome) => condicao[nome] !== undefined);
  return Boolean(operador) && valores.some((valor) => OPERADORES[operador](valor, condicao[operador]));
}

export function regraVale(documento, caminho, { quando = [], salvo = [] }) {
  return quando.every((condicao) => vale(documento, caminho, condicao)) && !salvo.some((condicao) => vale(documento, caminho, condicao));
}
