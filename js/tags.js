import { criar } from "./shared.js";
import { iconeInfo, conteudoDoPopup, secaoDoPopup } from "./info.js";
import { definicoes } from "./definicoes.js";
import { chaveDaTag } from "./leiautes.js";
import { secoesDoPlugNotas } from "./origem-plugnotas.js";
import { citacaoDaFonte, itemPorId, listaDeFontes, seloDaSituacao, textoDaSituacao } from "./situacao.js";
import { dataBrasileira, enumerar, nomeDoItem, referenciaDoItem, textoDasDatas } from "./textos-nt009.js";

const NOVIDADES = { nova: "Nova", alterada: "Mudou" };
const EXECUCOES = {
  adn: "Executada só no ADN, no compartilhamento pelos municípios.",
  nenhuma: "O Anexo I marca a regra como não executada.",
  semMarca: "O Anexo I não diz onde a regra é executada."
};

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

function secaoDaSituacao(item) {
  if (!item) return [];
  const noPlugNotas = definicoes.situacao.situacoesNoPlugNotas[item.plugnotas.situacao];
  return [
    criar("h4", { texto: "Situação na NT 009" }),
    criar("p", { class: "situacao" }, [seloDaSituacao(item.situacao), criar("span", { class: "popup-mensagem", texto: nomeDoItem(item) })]),
    criar("p", { class: "popup-mensagem", texto: [textoDasDatas(item), item.release ? `${item.release}.` : "", `No PlugNotas: ${noPlugNotas}.`].filter(Boolean).join(" ") })
  ];
}

function secaoDoOutroLeiaute(leiaute, entrada) {
  const textos = textosDoOutroLeiaute(leiaute, entrada);
  return textos.length ? [criar("h4", { texto: `No leiaute ${leiaute.outro.id}` }), ...textos.map((texto) => criar("p", { class: "popup-mensagem", texto }))] : [];
}

function secaoDasDivergencias(entrada) {
  if (!entrada.divergencias) return [];
  return [
    criar("h4", { texto: "XSD e Anexo I diferentes" }),
    ...entrada.divergencias.map((texto) => criar("p", { class: "popup-inconsistencia", texto })),
    criar("p", { class: "popup-nota", texto: "Nome, ordem, tipo, tamanho e ocorrência seguem o XSD." })
  ];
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
    EXECUCOES[regra.execucao],
    regra.caminhoNaAbaDeRegras ? `Na aba de regras do anexo, o caminho aparece como ${regra.caminhoNaAbaDeRegras}` : ""
  ].filter(Boolean);
}

function blocoDaRegra(leiaute, regra) {
  const detalhes = [regra.aplicacao, regra.efeito, regra.nivel ? `Nível ${regra.nivel}` : ""].filter(Boolean).join(" · ");
  return criar("div", { class: "popup-regra" }, [
    criar("div", { class: "popup-regra-topo" }, [
      regra.codigo ? criar("span", { class: "badge badge-info", texto: regra.codigo }) : null,
      regra.situacao ? seloDaSituacao(regra.situacao) : null,
      regra.novidade ? criar("span", { class: "badge badge-neutral", texto: `${NOVIDADES[regra.novidade]} no ${leiaute.id}` }) : null,
      regra.desligadaEm ? criar("span", { class: "badge badge-neutral", texto: "Desligada" }) : null,
      detalhes ? criar("span", { class: "popup-regra-detalhes", texto: detalhes }) : null
    ]),
    criar("p", { class: "popup-texto", texto: regra.regra }),
    regra.mensagem ? criar("p", { class: "popup-mensagem", texto: `Mensagem: ${regra.mensagem}` }) : null,
    regra.observacao ? criar("p", { class: "popup-mensagem", texto: `Observação: ${regra.observacao}` }) : null,
    ...notasDaRegra(leiaute, regra).map((texto) => criar("p", { class: "popup-nota", texto }))
  ]);
}

function secaoDasRegras(leiaute, entrada) {
  const { regras } = entrada;
  if (regras.length === 0) {
    return [criar("h4", { texto: "Regras de negócio" }), criar("p", { class: "popup-vazio", texto: "As fontes do leiaute não trazem regra de negócio para esta tag." })];
  }
  const doAnexo = regras.some((regra) => !regra.situacao) ? `Fonte: ${citacaoDaFonte(`anexo-i-${leiaute.id}`)}.` : "";
  const vigencia = regras.some((regra) => regra.novidade)
    ? `As novas e as que mudaram valem em produção desde ${dataBrasileira(definicoes.situacao.leiautes[leiaute.id].producaoDesde)}.` : "";
  const origem = [doAnexo, vigencia].filter(Boolean).join(" ");
  return [
    criar("h4", { texto: `Regras de negócio (${regras.length})` }),
    origem ? criar("p", { class: "popup-mensagem", texto: origem }) : null,
    ...regras.map((regra) => blocoDaRegra(leiaute, regra))
  ].filter(Boolean);
}

export function textoDasFontesDoPlugNotas(leiaute) {
  const { api, lib, mappingJson, insumosLidosEm, libSondadaComRtc009, conferencia } = leiaute.fontes.plugnotas;
  const notas = conferencia?.[leiaute.id];
  return [
    `documentação da API (${api})`,
    lib ? `lib do PlugNotas (${lib}), lida em ${dataBrasileira(insumosLidosEm)}${libSondadaComRtc009 ? "" : " sem RTC009"}` : "",
    mappingJson ? `ligação das chaves pelo ${mappingJson}` : "",
    notas ? `conferência de ${notas.pares} notas em ${dataBrasileira(notas.data)}` : ""
  ].filter(Boolean).join("; ");
}

function conteudoDaTag(leiaute, entrada) {
  const item = itemPorId(entrada.item || entrada.outroLeiaute?.item);
  return conteudoDoPopup([criar("code", { texto: entrada.tag }), ` ${entrada.titulo}`], [
    ...secaoDaSituacao(item),
    ...secaoDoOutroLeiaute(leiaute, entrada),
    ...secaoDasDivergencias(entrada),
    ...secoesDoPlugNotas(entrada, leiaute.fontes.plugnotas.libSondadaComRtc009),
    ...secaoDasRegras(leiaute, entrada),
    ...(entrada.descricao ? secaoDoPopup("Descrição", entrada.descricao) : []),
    ...(entrada.notas ? secaoDoPopup("Notas explicativas", entrada.notas) : []),
    criar("h4", { texto: "Fontes" }),
    listaDeFontes([...new Set([...leiaute.fontes.nacional, ...(item?.fontes || [])])]),
    criar("p", { class: "popup-mensagem", texto: `No PlugNotas: ${textoDasFontesDoPlugNotas(leiaute)}.` })
  ]);
}

export function iconeDaTag(leiaute, entrada) {
  const quantidade = entrada.regras.length;
  return iconeInfo(
    `tag:${leiaute.id}:${chaveDaTag(entrada)}`,
    () => conteudoDaTag(leiaute, entrada),
    `Regras de negócio e origem no PlugNotas de ${entrada.tag}`,
    quantidade ? String(quantidade) : ""
  );
}

export function chipDaTag(leiaute, chave) {
  const entrada = leiaute?.porChave.get(chave);
  if (!entrada) return criar("span", { class: "tag-xml", texto: chave.split("/").pop() });
  return criar("span", { class: "tag-xml", title: entrada.titulo }, [criar("span", { texto: entrada.tag }), iconeDaTag(leiaute, entrada)]);
}
