import { achado, FONTES } from "./achado.js";
import { preenchido } from "./caminhos.js";
import { chavesDoJson, fonteDaDocumentacao, fonteDoAnexo, regraDoAnexo, significadoDoCodigo } from "./contexto.js";
import { arredondar, truncar } from "./valores.js";

const TRIBUTOS_RETIDOS = ["pis", "cofins", "csll", "irrf", "inss", "cpp"];
const CODIGOS_SEM_VALOR_RETIDO = ["0", "2"];
const CODIGO_SO_DA_CSLL = "8";

const fonteDaRetencao = (contexto) => `${FONTES.retencaoLib} e ${fonteDoAnexo(contexto, "tpRetPisCofins")}`;

export function derivarTipoRetencao(retencao) {
  const retido = (grupo) => Number(retencao?.[grupo]?.valor || 0) > 0;
  const pis = retido("pis");
  const cofins = retido("cofins");
  const csll = retido("csll");
  if (pis && cofins && csll) return "3";
  if (pis && cofins && !csll) return "4";
  if (pis && !cofins && !csll) return "5";
  if (!pis && cofins && !csll) return "6";
  if (!pis && cofins && csll) return "7";
  if (!pis && !cofins && csll) return "8";
  if (pis && !cofins && csll) return "9";
  return "0";
}

export function analisarRetencoes(servico, caminhoServico, contexto, registrar) {
  const retencao = servico?.retencao;
  if (retencao) {
    const baseServico = Number(servico.valor?.servico || 0);
    TRIBUTOS_RETIDOS.forEach((tributo) => conferirValorDoTributo(retencao, tributo, baseServico, caminhoServico, contexto, registrar));
    const doEsquema = contexto.comRtc007
      ? [conferirSomaEmVRetCSLL, conferirTipoDeRetencao]
      : [avisarApuracaoPropriaEmRetencao, conferirVRetCSLLInformado];
    doEsquema.forEach((conferir) => conferir(retencao, caminhoServico, contexto, registrar));
  }
  conferirApuracaoPropria(servico, caminhoServico, contexto, registrar);
}

function conferirValorDoTributo(retencao, tributo, baseServico, caminhoServico, contexto, registrar) {
  const grupo = retencao[tributo];
  if (!grupo) return;
  const aliquota = Number(grupo.aliquota || 0);
  const valorInformado = Number(grupo.valor || 0);
  const base = Number(grupo.baseCalculo || retencao.baseCalculo || baseServico || 0);
  const tags = chavesDoJson(contexto, `servico[].retencao.${tributo}.valor`);
  const nome = tributo.toUpperCase();

  if (aliquota > 0 && valorInformado === 0) {
    registrar(achado("alerta", `Alíquota de ${nome} sem valor`, `${caminhoServico}.retencao.${tributo}`,
      "A alíquota foi informada e o valor ficou zerado.", FONTES.calculo, tags));
    return;
  }
  if (aliquota === 0 || base === 0 || valorInformado === 0 || (tributo === "csll" && somadoPeloCliente(retencao, contexto))) return;
  const campo = `${caminhoServico}.retencao.${tributo}.valor`;
  conferirArredondamento({ base, aliquota, valorInformado, nome, campo, tags }, registrar);
}

function somadoPeloCliente({ tipoRetencaoPisCofinsCSLL }, contexto) {
  return !contexto.comRtc007 && preenchido(tipoRetencaoPisCofinsCSLL)
    && ![...CODIGOS_SEM_VALOR_RETIDO, CODIGO_SO_DA_CSLL].includes(String(tipoRetencaoPisCofinsCSLL));
}

function conferirArredondamento({ base, aliquota, valorInformado, nome, campo, tags }, registrar) {
  const esperado = (base * aliquota) / 100;
  const comArredondamento = arredondar(esperado);
  const comTruncamento = truncar(esperado);
  const informado = arredondar(valorInformado);
  const conta = `Base ${base.toFixed(2)} vezes ${aliquota}% resulta em ${esperado.toFixed(4)}.`;

  if (Math.abs(informado - comArredondamento) < 0.005 && comArredondamento !== comTruncamento) {
    registrar(achado("informacao", `${nome} calculado com arredondamento`, campo,
      `${conta} O valor enviado usa arredondamento (${comArredondamento.toFixed(2)}). Com truncamento seria ${comTruncamento.toFixed(2)}.`, FONTES.calculo, tags));
  } else if (Math.abs(informado - comTruncamento) < 0.005 && comArredondamento !== comTruncamento) {
    registrar(achado("informacao", `${nome} calculado com truncamento`, campo,
      `${conta} O valor enviado usa truncamento (${comTruncamento.toFixed(2)}). Com arredondamento seria ${comArredondamento.toFixed(2)}.`, FONTES.calculo, tags));
  } else if (Math.abs(informado - comArredondamento) >= 0.005 && Math.abs(informado - comTruncamento) >= 0.005) {
    registrar(achado("erro", `Valor de ${nome} diferente da alíquota`, campo,
      `${conta} Arredondado daria ${comArredondamento.toFixed(2)} e truncado ${comTruncamento.toFixed(2)}, mas foi enviado ${informado.toFixed(2)}.`, FONTES.calculo, tags));
  }
}

function valorRetido(retencao, tributo) {
  return Number(retencao[tributo]?.valor || 0);
}

function explicarCodigo(contexto, codigo) {
  const significado = significadoDoCodigo(contexto.porChave.get(contexto.chaves.tpRetPisCofins), codigo);
  return significado ? ` No Anexo I: "${significado}".` : "";
}

function conferirSomaEmVRetCSLL(retencao, caminhoServico, contexto, registrar) {
  if (!(valorRetido(retencao, "pis") > 0 || valorRetido(retencao, "cofins") > 0)) return;
  const { tpRetPisCofins, vRetCSLL } = contexto.chaves;
  const soma = arredondar(valorRetido(retencao, "pis") + valorRetido(retencao, "cofins") + valorRetido(retencao, "csll"));
  const nota = contexto.porChave.get(tpRetPisCofins)?.notas;
  const explicacao = nota ? ` Nas notas de tpRetPisCofins, o Anexo I registra: "${nota.replace(/\s+/g, " ").trim()}"` : "";
  registrar(achado("informacao", "Soma das contribuições retidas em vRetCSLL", `${caminhoServico}.retencao`,
    `${contexto.comEsquema}, a API envia em vRetCSLL a soma de PIS, COFINS e CSLL retidos: ${soma.toFixed(2)}.${explicacao}`,
    `${fonteDaDocumentacao(contexto)}; ${fonteDaRetencao(contexto)}`, [vRetCSLL]));
}

function conferirTipoDeRetencao(retencao, caminhoServico, contexto, registrar) {
  const derivado = derivarTipoRetencao(retencao);
  const informado = retencao.tipoRetencaoPisCofinsCSLL;
  const fonte = `${fonteDaDocumentacao(contexto)}; ${fonteDaRetencao(contexto)}`;

  if (preenchido(informado) && String(informado) !== derivado) {
    registrar(achado("alerta", "tipoRetencaoPisCofinsCSLL diferente dos valores retidos", `${caminhoServico}.retencao.tipoRetencaoPisCofinsCSLL`,
      `Pelos valores retidos, o código é ${derivado}.${explicarCodigo(contexto, derivado)} O JSON informa ${informado}, e a API mantém o valor informado.`,
      fonte, [contexto.chaves.tpRetPisCofins]));
  }
  if (!preenchido(informado) && derivado !== "0") {
    registrar(achado("informacao", "tpRetPisCofins calculado pela API", `${caminhoServico}.retencao`,
      `${contexto.comEsquema} e sem tipoRetencaoPisCofinsCSLL, a API calcula o código pelos valores retidos: ${derivado}.${explicarCodigo(contexto, derivado)}`,
      fonte, [contexto.chaves.tpRetPisCofins]));
  }
}

function avisarApuracaoPropriaEmRetencao(retencao, caminhoServico, contexto, registrar) {
  const tributos = ["pis", "cofins"].filter((tributo) => valorRetido(retencao, tributo) > 0);
  if (tributos.length === 0) return;
  const marcadoComoRetido = tributos.some((tributo) => retencao[tributo].retido === true);
  registrar(achado(marcadoComoRetido ? "alerta" : "informacao", "PIS e COFINS de retencao vão como apuração própria", `${caminhoServico}.retencao`,
    `${contexto.comEsquema}, a API envia ${tributos.map((tributo) => `retencao.${tributo}.valor`).join(" e ")} como apuração própria (vPis e vCofins) e ignora o campo retido no Nacional. O valor retido de PIS e COFINS entra somado em retencao.csll.valor, com tipoRetencaoPisCofinsCSLL.`,
    fonteDaDocumentacao(contexto), [contexto.chaves.vPis, contexto.chaves.vCofins]));
}

function conferirVRetCSLLInformado(retencao, caminhoServico, contexto, registrar) {
  const informado = preenchido(retencao.tipoRetencaoPisCofinsCSLL) ? String(retencao.tipoRetencaoPisCofinsCSLL) : "";
  const temValor = valorRetido(retencao, "csll") > 0;
  const { tpRetPisCofins, vRetCSLL } = contexto.chaves;
  if (!informado) {
    if (temValor) {
      registrar(achado("informacao", "tpRetPisCofins fora do XML", `${caminhoServico}.retencao.tipoRetencaoPisCofinsCSLL`,
        `${contexto.comEsquema}, a API só envia tpRetPisCofins quando tipoRetencaoPisCofinsCSLL vem no JSON.`, fonteDaDocumentacao(contexto), [tpRetPisCofins]));
    }
    return;
  }
  const codigo = CODIGOS_SEM_VALOR_RETIDO.includes(informado) ? "E0720" : "E0724";
  const contraria = codigo === "E0720" ? informado === "0" && temValor : !temValor;
  const regra = contraria && regraDoAnexo(contexto, vRetCSLL, codigo);
  if (!regra) return;
  registrar(achado("erro", `Código de retenção ${informado} ${temValor ? "com" : "sem"} valor em vRetCSLL`, `${caminhoServico}.retencao.tipoRetencaoPisCofinsCSLL`,
    `Regra ${codigo}: "${regra.regra.replace(/\s+/g, " ").trim()}" ${contexto.comEsquema}, vRetCSLL recebe só retencao.csll.valor, que ${temValor ? "foi informado" : "está vazio ou zerado"}.`,
    `${fonteDoAnexo(contexto, `regra ${codigo} de vRetCSLL`)}; ${fonteDaDocumentacao(contexto)}`, [vRetCSLL, tpRetPisCofins]));
}

function conferirApuracaoPropria(servico, caminhoServico, contexto, registrar) {
  if (!servico?.apuracaoPropria) return;
  const { vPis, vCofins } = contexto.chaves;
  if (!contexto.comRtc007) {
    registrar(achado("alerta", "Grupo apuracaoPropria ignorado", `${caminhoServico}.apuracaoPropria`,
      `${contexto.comEsquema}, a API não considera apuracaoPropria e preenche vPis e vCofins com os valores de retencao. O grupo vale com RTC007 e com RTC009, que inclui as regras da RTC007.`,
      fonteDaDocumentacao(contexto), [vPis, vCofins]));
    return;
  }
  const retencao = servico.retencao || {};
  if (!(valorRetido(retencao, "pis") > 0 || valorRetido(retencao, "cofins") > 0)) return;
  registrar(achado("informacao", "Apuração própria junto com retenção", `${caminhoServico}.apuracaoPropria`,
    `${contexto.comEsquema}, a API preenche vPis e vCofins com apuracaoPropria e usa retencao em tpRetPisCofins e vRetCSLL.`,
    `${fonteDaDocumentacao(contexto)}; ${FONTES.retencaoLib}`, [vPis, vCofins]));
}
