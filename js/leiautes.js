import { carregarDefinicao } from "./definicoes.js";

const DEFINICAO_DO_LEIAUTE = { "1.02": "nacional-102", "1.01": "nacional-101" };
const leiautes = new Map();

export const chaveDaTag = (entrada) => `${entrada.caminho}${entrada.tag}`;

export function juntarLeiaute(nacional, plugnotas) {
  const blocos = plugnotas.leiautes[nacional.leiaute] || {};
  const idDoOutro = Object.keys(plugnotas.leiautes).find((id) => id !== nacional.leiaute);
  const documentar = (campo) => (plugnotas.campos[campo] ? [{ campo, ...plugnotas.campos[campo] }] : []);
  const entradas = nacional.entradas.map((entrada) => {
    const bloco = blocos[chaveDaTag(entrada)];
    return bloco ? { ...entrada, plugnotas: { ...bloco, documentacao: bloco.json.flatMap(documentar) } } : entrada;
  });
  return {
    id: nacional.leiaute,
    geradoEm: nacional.geradoEm,
    entradas,
    porChave: new Map(entradas.map((entrada) => [chaveDaTag(entrada), entrada])),
    fontes: { nacional: nacional.fontes, plugnotas: plugnotas.fontes },
    documentacao: { campos: plugnotas.campos, grupos: plugnotas.grupos },
    outro: { id: idDoOutro, blocos: plugnotas.leiautes[idDoOutro] || {} }
  };
}

export async function carregarLeiaute(id) {
  if (!leiautes.has(id)) {
    const [nacional, plugnotas] = await Promise.all([DEFINICAO_DO_LEIAUTE[id], "plugnotas-nacional"].map(carregarDefinicao));
    if (!nacional || !plugnotas) return null;
    leiautes.set(id, juntarLeiaute(nacional, plugnotas));
  }
  return leiautes.get(id);
}
