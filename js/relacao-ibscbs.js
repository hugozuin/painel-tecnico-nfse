import { normalizarBusca } from "./shared.js";

export const POSICAO = { item: 0, nbs: 1, atividade: 2, indOp: 3, local: 4, classificacao: 5 };

export function normalizarItem(texto) {
  const valor = String(texto || "").trim();
  if (/^\d{1,2}\.\d{1,2}$/.test(valor)) {
    const [grupo, subitem] = valor.split(".");
    return `${grupo.padStart(2, "0")}.${subitem.padStart(2, "0")}`;
  }
  if (/^\d{3,4}$/.test(valor)) {
    const completo = valor.padStart(4, "0");
    return `${completo.slice(0, 2)}.${completo.slice(2)}`;
  }
  return "";
}

export function normalizarIndOp(texto) {
  const valor = String(texto || "").trim();
  return /^\d{1,6}$/.test(valor) ? valor.padStart(6, "0") : "";
}

export const indicadorDe = (dados, codigo) => dados.indOp[codigo] || dados.indOpForaDaTabela[codigo];

export const todosOsIndOp = (dados) => Object.entries({ ...dados.indOp, ...dados.indOpForaDaTabela })
  .sort(([primeiro], [segundo]) => primeiro.localeCompare(segundo));

const termosDaBusca = (consulta) => normalizarBusca(consulta).split(/\s+/).filter(Boolean);
const temTodos = (termos, texto) => termos.every((termo) => normalizarBusca(texto).includes(termo));

export function buscarItens(dados, consulta) {
  const codigo = normalizarItem(consulta);
  if (codigo) return Object.keys(dados.itens).filter((item) => item === codigo || item.startsWith(`${codigo}.`));
  const prefixo = String(consulta || "").trim().match(/^(\d{1,2})\.?$/);
  if (prefixo) {
    const grupo = `${prefixo[1].padStart(2, "0")}.`;
    return Object.keys(dados.itens).filter((item) => item.startsWith(grupo));
  }
  const termos = termosDaBusca(consulta);
  if (termos.length === 0) return [];
  return Object.entries(dados.itens).filter(([item, descricao]) => temTodos(termos, `${item} ${descricao}`)).map(([item]) => item);
}

export function buscarIndOp(dados, consulta) {
  const codigo = normalizarIndOp(consulta);
  if (codigo) return indicadorDe(dados, codigo) ? [codigo] : [];
  const termos = termosDaBusca(consulta);
  if (termos.length === 0) return [];
  return todosOsIndOp(dados)
    .filter(([, info]) => temTodos(termos, `${info.tipoOperacao} ${info.caracteristica} ${info.local}`))
    .map(([encontrado]) => encontrado);
}

export function buscarCst(dados, consulta) {
  const codigo = /^\d{1,6}$/.test(consulta.trim()) ? consulta.trim() : "";
  const termos = termosDaBusca(consulta);
  if (termos.length === 0) return [];
  const encontrou = (classificacao, { nome }) => (codigo
    ? classificacao.startsWith(codigo)
    : temTodos(termos, `${dados.cst[classificacao.slice(0, 3)].nome} ${nome}`));
  const porCst = new Map();
  Object.entries(dados.cClassTrib).filter(([classificacao, info]) => encontrou(classificacao, info)).forEach(([classificacao]) => {
    const cst = classificacao.slice(0, 3);
    porCst.set(cst, [...(porCst.get(cst) || []), classificacao]);
  });
  return [...porCst].map(([cst, classificacoes]) => ({ cst, classificacoes }));
}

export const relacoesDe = (dados, coluna, codigo) => dados.relacoes.filter((relacao) => relacao[POSICAO[coluna]] === codigo);

export function agruparRelacoes(relacoes, colunas) {
  const grupos = new Map();
  relacoes.forEach((relacao) => {
    const identificador = colunas.map((coluna) => relacao[POSICAO[coluna]]).join("|");
    if (!grupos.has(identificador)) grupos.set(identificador, { relacao, classificacoes: [] });
    const classificacao = relacao[POSICAO.classificacao];
    const grupo = grupos.get(identificador);
    if (classificacao && !grupo.classificacoes.includes(classificacao)) grupo.classificacoes.push(classificacao);
  });
  return [...grupos.values()];
}

export function mudancaDoIndOp(dados, codigo) {
  const info = dados.indOp[codigo];
  if (!info) return { tipo: "fora", campos: [] };
  if (info.novo) return { tipo: "novo", campos: [] };
  const campos = Object.entries(info.antes || {}).map(([campo, antes]) => ({ rotulo: dados.rotulosIndOp[campo], antes }));
  return { tipo: campos.length ? "mudou" : "igual", campos };
}
