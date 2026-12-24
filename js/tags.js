import { criar, normalizarBusca, termosDaBusca } from "./shared.js";
import { blocoRecolhido, conteudoDoPopup, copiarComAviso, grupoDoPopup, iconeInfo } from "./info.js";
import { definicoes } from "./definicoes.js";
import { chaveDaTag } from "./leiautes.js";
import { blocoDoApoio, grupoDaGeracao } from "./origem-plugnotas.js";
import { citacaoDaFonte, itemPorId, listaDeFontes, rotuloDaSituacao, seloDaSituacao, textoDaSituacao } from "./situacao.js";
import { dataBrasileira, enumerar, nomeDoItem, referenciaDoItem, textoDaExecucao, textoDasDatas } from "./textos-nt009.js";

const NOVIDADES = { nova: "Nova", alterada: "Mudou" };
const LIMITE_DAS_NOTAS_ABERTAS = 240;
const TRECHO_VISIVEL_DO_RESUMO = 100;
const TRECHO_ANTES_DA_DIFERENCA = 25;

export const semRaizDaNota = (caminho) => caminho.replace("NFSe/infNFSe/", "");

function textoDoLugar({ caminhos, doGrupo, item, detalhe, fonte }) {
  const referencias = [item ? referenciaDoItem(itemPorId(item)) : "", fonte ? citacaoDaFonte(fonte) : ""].filter(Boolean);
  const origem = referencias.length ? ` (${referencias.join("; ")})` : "";
  if (caminhos.length === 0) return [`A tag não existe${origem}.`, detalhe].filter(Boolean).join(" ");
  const lugares = enumerar(caminhos.map(semRaizDaNota));
  return doGrupo
    ? `Não há tag igual. A informação do grupo fica em ${lugares}${origem}.`
    : `Esta informação fica em ${lugares}${origem}.`;
}

export function textosDoOutroLeiaute(leiaute, entrada) {
  const mudanca = entrada.outroLeiaute || {};
  const posicoes = mudanca.doGrupo ? [] : mudanca.caminhos || [chaveDaTag(entrada)];
  const campos = [...new Set(posicoes.flatMap((posicao) => leiaute.outro.blocos[posicao]?.json || []))];
  const atuais = entrada.plugnotas?.json || [];
  return [
    mudanca.caminhos ? textoDoLugar(mudanca) : "",
    mudanca.ocorrencia ? `A ocorrência é ${mudanca.ocorrencia}.` : "",
    campos.length && campos.join() !== atuais.join() ? `O PlugNotas preenche a tag com ${enumerar(campos, "ou")}.` : ""
  ].filter(Boolean);
}

function grupoDaDescricao({ descricao, notas }) {
  if (!descricao && !notas) return null;
  return grupoDoPopup("Descrição", [
    descricao ? criar("p", { class: "popup-texto", texto: descricao }) : null,
    notas ? blocoRecolhido("Notas explicativas", [criar("p", { class: "popup-mensagem", texto: notas })], { aberto: notas.length <= LIMITE_DAS_NOTAS_ABERTAS }) : null
  ]);
}

function grupoDaSituacao(item) {
  if (!item) return null;
  const noPlugNotas = definicoes.situacao.situacoesNoPlugNotas[item.plugnotas.situacao];
  return grupoDoPopup("Situação na NT 009", [
    criar("p", { class: "situacao" }, [seloDaSituacao(item.situacao), criar("span", { class: "popup-mensagem", texto: nomeDoItem(item) })]),
    criar("p", { class: "popup-mensagem", texto: [textoDasDatas(item), item.release ? `${item.release}.` : "", `No PlugNotas: ${noPlugNotas}.`].filter(Boolean).join(" ") })
  ]);
}

function grupoDoOutroLeiaute(leiaute, entrada) {
  const textos = textosDoOutroLeiaute(leiaute, entrada);
  return textos.length ? grupoDoPopup(`No leiaute ${leiaute.outro.id}`, textos.map((texto) => criar("p", { class: "popup-mensagem", texto }))) : null;
}

function grupoDasDivergencias({ divergencias }) {
  if (!divergencias) return null;
  return grupoDoPopup("XSD e Anexo I diferentes", [
    ...divergencias.map((texto) => criar("p", { class: "popup-inconsistencia", texto })),
    criar("p", { class: "popup-nota", texto: "Nome, ordem, tipo, tamanho e ocorrência seguem o XSD." })
  ]);
}

function notasDaRegra(leiaute, regra) {
  const desligamento = regra.desligadaEm
    ? definicoes.situacao.regrasDesligadas.find((registro) => registro.leiaute === leiaute.id && registro.regras.includes(regra.codigo))
    : null;
  const item = itemPorId(regra.item);
  return [
    item ? `${nomeDoItem(item)}. ${textoDaSituacao(item)}` : "",
    regra.situacao ? `Está só no ${citacaoDaFonte("anexo-vi")}. O Anexo I ${leiaute.id} não traz a regra.` : "",
    regra.codigoAnterior ? `No leiaute ${leiaute.outro.id}, o código é ${regra.codigoAnterior}.` : "",
    desligamento ? `Desligada em produção em ${dataBrasileira(desligamento.desde)} (${citacaoDaFonte(desligamento.fonte)}).` : "",
    textoDaExecucao(regra),
    regra.caminhoNaAbaDeRegras ? `Na aba de regras do anexo, o caminho aparece como ${regra.caminhoNaAbaDeRegras}` : ""
  ].filter(Boolean);
}

const paragrafoRotulado = (classe, rotulo, texto) => (texto ? criar("p", { class: classe }, [criar("strong", { texto: `${rotulo}: ` }), texto]) : null);

function tamanhoDoInicioComum(texto, outro) {
  let tamanho = 0;
  while (tamanho < texto.length && texto[tamanho] === outro[tamanho]) tamanho += 1;
  return tamanho;
}

function resumosDasRegras(regras) {
  const textos = regras.map(({ mensagem, regra }, posicao) =>
    (!mensagem || regras.some((outra, i) => i !== posicao && outra.mensagem === mensagem) ? regra : mensagem));
  return textos.map((texto, posicao) => {
    const comum = Math.max(0, ...textos.filter((_, i) => i !== posicao).map((outro) => tamanhoDoInicioComum(texto, outro)));
    const semDiferencaNoFim = !/\w/.test(texto.slice(comum));
    if (comum <= TRECHO_VISIVEL_DO_RESUMO || semDiferencaNoFim) return texto;
    return `… ${texto.slice(texto.lastIndexOf(" ", comum - TRECHO_ANTES_DA_DIFERENCA) + 1)}`;
  });
}

const foiBuscada = (termos, { codigo, codigoAnterior }) => [codigo, codigoAnterior].some((nome) => nome && termos.includes(normalizarBusca(nome)));

function botaoCopiarRejeicao(leiaute, entrada, regra, paragrafos) {
  const texto = () => [
    `Rejeição ${regra.codigo} no leiaute ${leiaute.id} do Nacional`,
    regra.situacao ? `Situação: ${rotuloDaSituacao(regra.situacao)}` : "",
    `Tag ${entrada.tag}: ${semRaizDaNota(chaveDaTag(entrada))}`,
    ...paragrafos.map(({ textContent }) => textContent),
    `Fonte: ${citacaoDaFonte(regra.situacao ? "anexo-vi" : `anexo-i-${leiaute.id}`)}.`
  ].filter(Boolean).join("\n");
  const botao = criar("button", {
    type: "button", class: "btn btn-outline btn-xs popup-copiar-rejeicao", texto: "Copiar rejeição",
    aoClicar: () => copiarComAviso(texto(), `Rejeição ${regra.codigo} copiada.`)
  });
  botao.setAttribute("aria-label", `Copiar rejeição ${regra.codigo}`);
  return botao;
}

function blocoDaRegra(leiaute, entrada, { regra, resumo, buscada }) {
  const detalhes = [regra.aplicacao, regra.efeito, regra.nivel ? `Nível ${regra.nivel}` : ""].filter(Boolean).join(" · ");
  const cabecalho = criar("span", { class: "popup-regra-cabecalho" }, [
    criar("span", { class: "popup-regra-topo" }, [
      regra.codigo ? criar("span", { class: "badge badge-info", texto: regra.codigo }) : null,
      regra.situacao ? seloDaSituacao(regra.situacao) : null,
      regra.novidade ? criar("span", { class: "badge badge-neutral", texto: `${NOVIDADES[regra.novidade]} no ${leiaute.id}` }) : null,
      regra.desligadaEm ? criar("span", { class: "badge badge-neutral", texto: "Desligada" }) : null
    ]),
    criar("span", { class: "popup-regra-resumo", texto: resumo })
  ]);
  const paragrafos = [
    paragrafoRotulado("popup-texto", "Mensagem", regra.mensagem),
    paragrafoRotulado("popup-texto", "Regra", regra.regra),
    ...notasDaRegra(leiaute, regra).map((texto) => criar("p", { class: "popup-nota", texto })),
    paragrafoRotulado("popup-mensagem", "Observação", regra.observacao),
    detalhes ? criar("p", { class: "popup-regra-detalhes", texto: detalhes }) : null
  ].filter(Boolean);
  return blocoRecolhido([cabecalho], [botaoCopiarRejeicao(leiaute, entrada, regra, paragrafos), ...paragrafos],
    { classe: "popup-regra popup-rejeicao", aberto: buscada });
}

function grupoDasRejeicoes(leiaute, entrada, consulta) {
  const { regras } = entrada;
  if (regras.length === 0) {
    return grupoDoPopup("Rejeições", [criar("p", { class: "popup-vazio", texto: "As fontes do leiaute não trazem regra de negócio para esta tag." })]);
  }
  const doAnexo = regras.some((regra) => !regra.situacao) ? `Fonte: ${citacaoDaFonte(`anexo-i-${leiaute.id}`)}.` : "";
  const vigencia = regras.some((regra) => regra.novidade)
    ? `As novas e as que mudaram valem em produção desde ${dataBrasileira(definicoes.situacao.leiautes[leiaute.id].producaoDesde)}.` : "";
  const origem = [doAnexo, vigencia].filter(Boolean).join(" ");
  const resumos = resumosDasRegras(regras);
  const termos = termosDaBusca(consulta);
  const rejeicoes = regras.map((regra, posicao) => ({ regra, resumo: resumos[posicao], buscada: foiBuscada(termos, regra) }))
    .sort((uma, outra) => outra.buscada - uma.buscada);
  return grupoDoPopup(`Rejeições (${regras.length})`, [
    ...rejeicoes.map((rejeicao) => blocoDaRegra(leiaute, entrada, rejeicao)),
    origem ? criar("p", { class: "popup-mensagem", texto: origem }) : null
  ], { inicial: rejeicoes[0].buscada });
}

export function textoDasFontesDoPlugNotas(leiaute) {
  const { api, lib, script, mappingJson, insumosLidosEm, componenteLidoEm, libSondadaComRtc009, conferencia } = leiaute.fontes.plugnotas;
  const notas = conferencia?.[leiaute.id];
  return [
    `documentação da API (${api})`,
    lib ? `lib do PlugNotas (${lib}), lida em ${dataBrasileira(insumosLidosEm)}${libSondadaComRtc009 ? "" : " sem RTC009"}` : "",
    mappingJson ? `ligação das chaves pelo ${mappingJson}` : "",
    script ? `nomes do componente, lidos em ${dataBrasileira(componenteLidoEm)}` : "",
    notas ? `conferência de ${notas.pares} notas em ${dataBrasileira(notas.data)}` : ""
  ].filter(Boolean).join("; ");
}

function grupoDasFontes(leiaute, entrada, item) {
  return grupoDoPopup("Fontes", [
    listaDeFontes([...new Set([...leiaute.fontes.nacional, ...(item?.fontes || [])])]),
    criar("p", { class: "popup-mensagem", texto: `No PlugNotas: ${textoDasFontesDoPlugNotas(leiaute)}.` }),
    blocoDoApoio(entrada, leiaute.fontes.plugnotas.libSondadaComRtc009)
  ]);
}

function conteudoDaTag(leiaute, entrada, consulta) {
  const item = itemPorId(entrada.item || entrada.outroLeiaute?.item);
  return conteudoDoPopup([criar("code", { texto: entrada.tag })], [
    grupoDaDescricao(entrada),
    grupoDaGeracao(entrada, leiaute.fontes.plugnotas.libSondadaComRtc009),
    grupoDasRejeicoes(leiaute, entrada, consulta),
    grupoDaSituacao(item),
    grupoDoOutroLeiaute(leiaute, entrada),
    grupoDasDivergencias(entrada),
    grupoDasFontes(leiaute, entrada, item)
  ].filter(Boolean));
}

export function iconeDaTag(leiaute, entrada, consulta = "") {
  const quantidade = entrada.regras.length;
  return iconeInfo(
    `tag:${leiaute.id}:${chaveDaTag(entrada)}`,
    () => conteudoDaTag(leiaute, entrada, consulta),
    `Descrição, geração e rejeições de ${entrada.tag}`,
    quantidade ? String(quantidade) : ""
  );
}

export function chipDaTag(leiaute, chave) {
  const entrada = leiaute?.porChave.get(chave);
  if (!entrada) return criar("span", { class: "tag-xml", texto: chave.split("/").pop() });
  return criar("span", { class: "tag-xml", title: entrada.titulo }, [criar("span", { texto: entrada.tag }), iconeDaTag(leiaute, entrada)]);
}
