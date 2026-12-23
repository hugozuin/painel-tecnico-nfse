import { achado, ESCOPO_NACIONAL } from "./achado.js";
import { grupoInformado, informado, noMesmoItem, preenchido, resolverCaminho } from "./caminhos.js";
import { ordenavel, regraVale } from "./condicoes.js";

const FONTE_PADRAO_DAS_REGRAS = "definicoes/regras-validacao.json";

const CONFERENCIAS_POR_VALOR = {
  formato: (regra, texto) => (new RegExp(regra.expressao).test(texto) ? null : `${regra.mensagem} Valor informado: ${texto}.`),
  tamanho: (regra, texto) => ((regra.minimo && texto.length < regra.minimo) || (regra.maximo && texto.length > regra.maximo)
    ? `${regra.mensagem} O valor tem ${texto.length} caracteres.` : null),
  faixa: (regra, texto, valor) => {
    const numero = Number(valor);
    const fora = !Number.isFinite(numero) || numero < regra.minimo || numero > regra.maximo || numero <= regra.acimaDe;
    return fora ? `${regra.mensagem} Valor informado: ${texto}.` : null;
  },
  enumerado: (regra, texto) => ((regra.valores || []).map(String).includes(texto) ? null : `${regra.mensagem} Valor informado: ${texto}.`),
  digitos: (regra, texto) => {
    const digitos = texto.replace(/\D/g, "");
    return [].concat(regra.quantidade).includes(digitos.length) ? null : `${regra.mensagem} O valor informado tem ${digitos.length} dígito(s).`;
  }
};

const CONFERENCIAS_DA_REGRA = {
  obrigatorio: conferirObrigatorio,
  proibido: apontarInformado,
  aviso: apontarInformado,
  completo: conferirCompleto,
  umDeles: conferirUmDeles,
  soUmDeles: conferirSoUmDeles,
  limite: conferirLimite
};

export const TIPOS_QUE_CONFEREM_VALOR = Object.keys(CONFERENCIAS_POR_VALOR);

export const TIPOS_DE_REGRA = [...Object.keys(CONFERENCIAS_DA_REGRA), ...TIPOS_QUE_CONFEREM_VALOR];

export function aplicarRegrasDeclarativas(nota, contexto, registrar) {
  contexto.regrasDeclarativas.forEach((regra) => aplicarRegra(nota, regra, (campo, detalhe, tags = regra.tags) => registrar({
    ...achado(regra.severidade, regra.titulo, campo, detalhe, regra.fonte || FONTE_PADRAO_DAS_REGRAS, tags),
    ...(regra.item && { item: regra.item }), ...(regra.doAnexo && { escopo: ESCOPO_NACIONAL })
  })));
}

function aplicarRegra(documento, regra, registrar) {
  const conferir = CONFERENCIAS_DA_REGRA[regra.tipo] || (Object.hasOwn(CONFERENCIAS_POR_VALOR, regra.tipo) ? conferirCadaValor : null);
  conferir?.(documento, regra, registrar);
}

const pontosDaRegra = (documento, regra, caminho = regra.campo) => resolverCaminho(documento, caminho)
  .filter((ponto) => regraVale(documento, ponto.caminho, regra));

function conferirObrigatorio(documento, regra, registrar) {
  const lista = regra.campo.slice(0, regra.campo.lastIndexOf("[]") + 2);
  const itens = regra.campo.includes("[]") ? resolverCaminho(documento, lista) : [{ caminho: "" }];
  if (itens.length === 0 && !regra.quando) registrar(regra.campo, regra.mensagem);
  itens.filter(({ caminho }) => regraVale(documento, caminho, regra)).forEach(({ caminho }) => {
    const exigido = noMesmoItem(caminho, regra.campo);
    if (!resolverCaminho(documento, exigido).some(({ valor }) => informado(valor))) registrar(exigido, regra.mensagem);
  });
}

function apontarInformado(documento, regra, registrar) {
  pontosDaRegra(documento, regra).filter(({ valor }) => informado(valor)).forEach(({ caminho }) => registrar(caminho, regra.mensagem));
}

function conferirCompleto(documento, regra, registrar) {
  pontosDaRegra(documento, regra).filter(({ valor }) => grupoInformado(valor)).forEach(({ valor, caminho }) => {
    regra.campos.forEach((campo, posicao) => {
      if (!informado(valor[campo])) registrar(`${caminho}.${campo}`, regra.mensagem, [regra.tags[posicao]]);
    });
  });
}

function conferirUmDeles(documento, regra, registrar) {
  pontosDaRegra(documento, regra).filter(({ valor }) => valor && typeof valor === "object").forEach(({ valor, caminho }) => {
    if (!regra.alternativas.some((chave) => informado(valor[chave]))) registrar(`${caminho}.${regra.alternativas.join(" ou ")}`, regra.mensagem);
  });
}

function conferirSoUmDeles(documento, regra, registrar) {
  pontosDaRegra(documento, regra).filter(({ valor }) => valor && typeof valor === "object").forEach(({ valor, caminho }) => {
    const presentes = regra.alternativas.filter((chave) => informado(valor[chave]));
    if (presentes.length > 1) registrar(`${caminho}.${presentes.join(" e ")}`, regra.mensagem);
  });
}

function conferirLimite(documento, regra, registrar) {
  pontosDaRegra(documento, regra).forEach(({ valor, caminho }) => {
    const [teto] = resolverCaminho(documento, noMesmoItem(caminho, regra.ate));
    const [informadoNoCampo, limite] = [valor, teto?.valor].map(ordenavel);
    if (informadoNoCampo === null || limite === null || typeof informadoNoCampo !== typeof limite || informadoNoCampo <= limite) return;
    registrar(caminho, `${regra.mensagem} Valor informado: ${valor}. Limite: ${teto.valor}, em ${teto.caminho}.`);
  });
}

function conferirCadaValor(documento, regra, registrar) {
  pontosDaRegra(documento, regra).forEach(({ valor, caminho }) => {
    if (!preenchido(valor) || typeof valor === "object") return;
    const detalhe = CONFERENCIAS_POR_VALOR[regra.tipo](regra, String(valor), valor);
    if (detalhe) registrar(caminho, detalhe);
  });
}
