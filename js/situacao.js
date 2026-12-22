import { criar } from "./shared.js";
import { definicoes } from "./definicoes.js";
import { iconeInfo, conteudoDoPopup, secaoDoPopup } from "./info.js";

const CLASSE_DA_SITUACAO = {
  producao: "badge-success",
  restrita: "badge-info",
  indisponivel: "badge-warning",
  naoConfirmado: "badge-neutral"
};

const CLASSE_NO_PLUGNOTAS = {
  aceito: "badge-success",
  recusado: "badge-error",
  naoDepende: "badge-neutral",
  naoConfirmado: "badge-neutral"
};

export const dataBrasileira = (data) => String(data || "").split("-").reverse().join("/");

export function itensDaRota(idRota) {
  return (definicoes.situacao?.itens || []).filter((item) => item.rotas?.includes(idRota));
}

export function itensDaTabela(tabela) {
  return (definicoes.situacao?.itens || []).filter((item) => item.tabelas?.includes(tabela));
}

export const nomeDoItem = (item) => (item.item ? `NT 009, item ${item.item}: ${item.assunto}` : item.assunto);

export function textoDasDatas(item) {
  if (item.situacao === "indisponivel") {
    return item.previsao ? `Previsão: ${dataBrasileira(item.previsao)}.` : "Sem data de implantação.";
  }
  return [
    item.restritaDesde ? `Produção restrita desde ${dataBrasileira(item.restritaDesde)}.` : "",
    item.producaoDesde ? `Produção desde ${dataBrasileira(item.producaoDesde)}.` : ""
  ].filter(Boolean).join(" ");
}

export function seloDaSituacao(situacao) {
  return criar("span", {
    class: `badge ${CLASSE_DA_SITUACAO[situacao] || "badge-neutral"}`,
    texto: definicoes.situacao?.situacoes[situacao]?.rotulo || situacao
  });
}

export function seloNoPlugNotas(situacao) {
  return criar("span", {
    class: `badge ${CLASSE_NO_PLUGNOTAS[situacao] || "badge-neutral"}`,
    texto: definicoes.situacao?.situacoesNoPlugNotas[situacao] || situacao
  });
}

export function linhaDaFonte(fonte) {
  const publicacao = fonte.atualizadaEm ? `, de ${dataBrasileira(fonte.atualizadaEm)}` : "";
  return criar("li", {}, [
    criar("a", { href: fonte.url, target: "_blank", rel: "noopener noreferrer", texto: fonte.titulo }),
    `${publicacao}, conferida em ${dataBrasileira(fonte.conferidaEm)}.`
  ]);
}

export function listaDeFontes(ids) {
  return criar("ul", { class: "lista-de-fontes" }, ids.map((id) => definicoes.situacao.fontes[id]).filter(Boolean).map(linhaDaFonte));
}

export function textoDaSituacao(item) {
  return [`${definicoes.situacao.situacoes[item.situacao].rotulo}.`, textoDasDatas(item), item.release ? `${item.release}.` : ""].filter(Boolean).join(" ");
}

export function conteudoDaSituacao(item) {
  const { situacoesNoPlugNotas } = definicoes.situacao;
  return conteudoDoPopup(nomeDoItem(item), [
    ...secaoDoPopup("No Nacional", textoDaSituacao(item)),
    ...secaoDoPopup("No PlugNotas", `${situacoesNoPlugNotas[item.plugnotas.situacao]}. ${item.plugnotas.detalhe}`),
    ...(item.observacao ? secaoDoPopup("Observação", item.observacao) : []),
    criar("h4", { texto: "Fontes" }),
    listaDeFontes(item.fontes)
  ]);
}

export function iconeDaSituacao(item) {
  return iconeInfo(`situacao:${item.id}`, () => conteudoDaSituacao(item), `Situação, datas e fontes de ${nomeDoItem(item)}`);
}

export function linhaDaSituacao(item, prefixo = "") {
  return criar("p", { class: "situacao" }, [seloDaSituacao(item.situacao), criar("span", { texto: `${prefixo}${item.assunto}` }), iconeDaSituacao(item)]);
}
