import { criar } from "../shared.js";
import { carregarDefinicao } from "../definicoes.js";
import { montarCartao } from "../componentes.js";
import { iconeDaSituacao, linhaDaFonte, seloDaSituacao, seloNoPlugNotas } from "../situacao.js";
import { dataBrasileira } from "../textos-nt009.js";

const COLUNAS = ["Item", "Assunto", "Release", "No Nacional", "Produção restrita", "Produção", "No PlugNotas"];

export function dataDaCelula(data, item) {
  if (data) return dataBrasileira(data);
  if (item.previsao) return `prevista ${dataBrasileira(item.previsao)}`;
  return item.situacao === "indisponivel" ? "sem data" : "-";
}

export async function montar(container) {
  const carregando = criar("p", { class: "field-hint", texto: "Carregando a situação…" });
  container.appendChild(carregando);
  const dados = await carregarDefinicao("situacao-nt009");
  carregando.remove();

  if (!dados) {
    container.appendChild(criar("p", { class: "aviso-caixa", texto: "Não foi possível carregar a situação da NT 009. Confira o log da sessão." }));
    return;
  }

  container.appendChild(montarCartao({ titulo: "Itens da NT 009" }, [
    criar("p", { class: "field-hint", texto: `Conferido em ${dataBrasileira(dados.conferidoEm)}. Vale a ${dados.notaTecnica}. O ícone de cada item abre o detalhe e as fontes.` }),
    criar("div", { class: "situacao-legenda" }, montarLegenda(dados)),
    criar("div", { class: "table-wrapper tabela-inteira" }, [montarTabela(dados.itens)])
  ]));
  container.appendChild(montarCartao({ titulo: "Fontes" }, [
    criar("ul", { class: "lista-de-fontes" }, Object.values(dados.fontes).map(linhaDaFonte))
  ]));
}

function montarLegenda(dados) {
  return Object.entries(dados.situacoes).map(([situacao, { significado }]) => {
    const quantidade = dados.itens.filter((item) => item.situacao === situacao).length;
    return criar("p", { class: "field-hint" }, [seloDaSituacao(situacao), ` ${quantidade} ${quantidade === 1 ? "item" : "itens"}. ${significado}`]);
  });
}

function montarTabela(itens) {
  return criar("table", { class: "data-table" }, [
    criar("thead", {}, [criar("tr", {}, COLUNAS.map((titulo) => criar("th", { texto: titulo })))]),
    criar("tbody", {}, itens.map(montarLinha))
  ]);
}

function montarLinha(item) {
  return criar("tr", { dados: { item: item.id } }, [
    criar("td", { class: "mono", texto: item.item || "-" }),
    criar("td", {}, [criar("span", { class: "situacao" }, [criar("span", { texto: item.assunto }), iconeDaSituacao(item)])]),
    criar("td", { texto: item.release || "-" }),
    criar("td", {}, [seloDaSituacao(item.situacao)]),
    criar("td", { texto: dataDaCelula(item.restritaDesde, item) }),
    criar("td", { texto: dataDaCelula(item.producaoDesde, item) }),
    criar("td", {}, [seloNoPlugNotas(item.plugnotas.situacao)])
  ]);
}
