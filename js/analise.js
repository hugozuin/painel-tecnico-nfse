import { criarContexto, esquemaDaNota } from "./analise/contexto.js";
import { analisarEsquema } from "./analise/esquema.js";
import { analisarPelaNt009 } from "./analise/nt009.js";
import { analisarObrigatorios } from "./analise/obrigatorios.js";
import { analisarExterior } from "./analise/exterior.js";
import { analisarAjusteBc } from "./analise/ajuste-bc.js";
import { aplicarRegrasDeclarativas } from "./analise/regras-declarativas.js";
import { analisarTextos, analisarDescricao } from "./analise/texto.js";
import { analisarNomesDeCampo, analisarTiposTrocados } from "./analise/campos.js";
import { analisarDocumentosFiscais } from "./analise/documentos.js";
import { analisarLeiaute } from "./analise/leiaute.js";
import { analisarValores } from "./analise/valores.js";
import { analisarRetencoes } from "./analise/retencoes.js";
import { analisarIss } from "./analise/iss.js";
import { analisarComposicao } from "./analise/composicao.js";
import { analisarCondominio } from "./analise/condominio.js";
import { analisarIbsCbs } from "./analise/ibscbs.js";
import { analisarPeloDePara } from "./analise/de-para.js";
import { ESCOPO_NACIONAL } from "./analise/achado.js";

export { AMBIENTES, CHAVES, esquemaDaNota, leiauteDoEsquema, significadoDoCodigo } from "./analise/contexto.js";
export { resolverCaminho } from "./analise/caminhos.js";
export { documentoValido } from "./analise/documentos.js";
export { arredondar, truncar } from "./analise/valores.js";
export { derivarTipoRetencao } from "./analise/retencoes.js";

const CONFERENCIAS_DA_NOTA = [
  analisarEsquema, analisarPelaNt009, analisarObrigatorios, aplicarRegrasDeclarativas, analisarTextos, analisarNomesDeCampo,
  analisarTiposTrocados, analisarDocumentosFiscais, analisarLeiaute, analisarPeloDePara, analisarExterior, analisarAjusteBc
];
const CONFERENCIAS_DO_SERVICO = [analisarValores, analisarRetencoes, analisarIss, analisarComposicao, analisarCondominio, analisarDescricao];
const ORDEM_DA_SEVERIDADE = { erro: 0, alerta: 1, informacao: 2 };

export function analisarEmissao(documento, dados = {}) {
  const contextos = new Map();
  const contextoDaNota = (nota) => {
    const esquema = esquemaDaNota(nota);
    if (!contextos.has(esquema)) contextos.set(esquema, criarContexto(dados, esquema));
    return contextos.get(esquema);
  };
  const achados = [];
  const notas = Array.isArray(documento) ? documento : [documento];
  notas.forEach((nota, posicaoNota) => {
    const contexto = contextoDaNota(nota);
    const prefixo = notas.length > 1 ? `nota[${posicaoNota}].` : "";
    const registrar = (item) => achados.push(completarAchado({ leiaute: contexto.leiaute, ...item, campo: `${prefixo}${item.campo}` }, dados.leiautes));
    CONFERENCIAS_DA_NOTA.forEach((conferir) => conferir(nota, contexto, registrar));
    servicosDaNota(nota).forEach(({ servico, caminho }) => {
      CONFERENCIAS_DO_SERVICO.forEach((conferir) => conferir(servico, caminho, contexto, registrar));
    });
    analisarIbsCbs(nota, contexto, registrar);
  });
  return ordenarSemRepetir(achados);
}

function completarAchado(achado, leiautes) {
  const item = achado.item || itemDasTags(achado.tags, leiautes?.[achado.leiaute]);
  return item ? { ...achado, item, escopo: ESCOPO_NACIONAL } : achado;
}

function itemDasTags(tags, leiaute) {
  return tags.map((chave) => leiaute?.porChave.get(chave)).find((entrada) => entrada?.item && entrada.outroLeiaute?.caminhos)?.item;
}

function servicosDaNota(nota) {
  if (Array.isArray(nota?.servico)) return nota.servico.map((servico, posicao) => ({ servico, caminho: `servico[${posicao}]` }));
  return nota?.servico ? [{ servico: nota.servico, caminho: "servico" }] : [];
}

function ordenarSemRepetir(achados) {
  const vistos = new Set();
  return achados
    .filter((item) => {
      const chave = `${item.severidade}|${item.titulo}|${item.campo}`;
      if (vistos.has(chave)) return false;
      vistos.add(chave);
      return true;
    })
    .sort((primeiro, segundo) => ORDEM_DA_SEVERIDADE[primeiro.severidade] - ORDEM_DA_SEVERIDADE[segundo.severidade]
      || primeiro.campo.localeCompare(segundo.campo));
}
