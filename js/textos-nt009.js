export const dataBrasileira = (data) => String(data || "").split("-").reverse().join("/");

export const nomeDoItem = (item) => (item.item ? `NT 009, item ${item.item}: ${item.assunto}` : item.assunto);

export const referenciaDoItem = (item) => (item?.item ? `NT 009, item ${item.item}` : item?.assunto || "NT 009");

export function enumerar(itens, conjuncao = "e") {
  return itens.length > 1 ? `${itens.slice(0, -1).join(", ")} ${conjuncao} ${itens.at(-1)}` : itens.join("");
}

export function textoDasDatas(item) {
  if (item.situacao === "indisponivel") {
    return item.previsao ? `Previsão: ${dataBrasileira(item.previsao)}.` : "Sem data de implantação.";
  }
  return [
    item.restritaDesde ? `Produção restrita desde ${dataBrasileira(item.restritaDesde)}.` : "",
    item.producaoDesde ? `Produção desde ${dataBrasileira(item.producaoDesde)}.` : ""
  ].filter(Boolean).join(" ");
}

const EXECUCOES = {
  adn: "Executada só no ADN, no compartilhamento pelos municípios.",
  nenhuma: "O Anexo I marca a regra como não executada.",
  semMarca: "O Anexo I não diz onde a regra é executada."
};

export const textoDaExecucao = ({ execucao }) => EXECUCOES[execucao] || "";

const COM_VALOR = { maiorQueZero: " quando o valor é maior que zero", diferenteDeZero: " quando o valor é diferente de zero" };

function textoDoNaoAceito({ naoAceito: { item, detalhe, exceto }, soComRtc009 }) {
  const limite = exceto ? `Por enquanto, a API só aceita ${enumerar(exceto, "ou")}` : "Ainda não aceito pela API";
  const resposta = exceto ? "Outro valor volta com erro 400."
    : `${soComRtc009 ? "Com versaoEsquema RTC009, a" : "A"} API responde erro 400 se o campo for informado.`;
  return `${limite} (NT 009, item ${item})${detalhe ? `: ${detalhe}` : ""}. ${resposta}`;
}

const TEXTOS_DAS_MARCAS = {
  naoAceito: textoDoNaoAceito,
  liberado: ({ liberado: { item, homologacao, producao } }) =>
    `Liberado pela Sefin (NT 009, item ${item}): homologação em ${dataBrasileira(homologacao)} e produção em ${dataBrasileira(producao)}.`,
  soComRtc009: () => "Só vale com versaoEsquema RTC009. Sem ele, a API ignora o campo, sem erro.",
  valoresSoComRtc009: ({ valoresSoComRtc009 }) =>
    `O valor ${enumerar(valoresSoComRtc009, "ou")} só vale com versaoEsquema RTC009. Sem ele, a API responde erro 400.`,
  recusadoComRtc009: ({ recusadoComRtc009: { quando, substitutos } }) =>
    `Com versaoEsquema RTC009, a API responde erro 400${COM_VALOR[quando] || ""}. Substitutos na documentação: ${substitutos.join(", ")}.`
};

export const textoDaMarca = (marca, documentado) => TEXTOS_DAS_MARCAS[marca](documentado);

export function textosDasMarcas(documentado) {
  return Object.keys(TEXTOS_DAS_MARCAS).filter((marca) => documentado[marca]).map((marca) => textoDaMarca(marca, documentado));
}
