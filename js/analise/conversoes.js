import { preenchido } from "./caminhos.js";

const origensDaTag = (contexto, chave) => (contexto.porChave.get(chave)?.plugnotas?.origens || []).filter(({ tabelas }) => tabelas?.length);

const tabelasDaTag = (contexto, chave) => origensDaTag(contexto, chave).flatMap(({ tabelas }) => tabelas);

export const fonteDaLib = ({ linha }) => `Lib do PlugNotas${linha ? ` (${linha})` : ""}`;

export const fonteDaConversao = (contexto, chave) => origensDaTag(contexto, chave).map(fonteDaLib).join("; ");

export function codigoGravado(contexto, chave, valor) {
  if (!preenchido(valor)) return "";
  return tabelasDaTag(contexto, chave).map(({ valores }) => valores[String(valor).trim()]).find((gravado) => typeof gravado === "string") || "";
}

export function valoresQueGravam(contexto, chave, codigo) {
  const conversoes = tabelasDaTag(contexto, chave).flatMap(({ valores }) => Object.entries(valores));
  return [...new Set(conversoes.filter(([valor, gravado]) => valor !== "ausente" && gravado === codigo).map(([valor]) => valor))];
}
