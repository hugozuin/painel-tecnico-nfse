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

const COM_VALOR = { maiorQueZero: " quando o valor é maior que zero", diferenteDeZero: " quando o valor é diferente de zero" };

function textoDoNaoAceito({ item, detalhe, exceto }) {
  const limite = exceto ? `Por enquanto, a API só aceita ${enumerar(exceto, "ou")}` : "Ainda não aceito pela API";
  return `${limite} (NT 009, item ${item}): ${detalhe}.`;
}

export function textosDasMarcas({ naoAceito, liberado, soComRtc009, valoresSoComRtc009, recusadoComRtc009 }) {
  return [
    naoAceito ? textoDoNaoAceito(naoAceito) : "",
    liberado ? `Liberado pela Sefin (NT 009, item ${liberado.item}): homologação em ${dataBrasileira(liberado.homologacao)} e produção em ${dataBrasileira(liberado.producao)}.` : "",
    soComRtc009 ? "Só vale com versaoEsquema RTC009. Sem ele, a API ignora o campo, sem erro." : "",
    valoresSoComRtc009 ? `O valor ${enumerar(valoresSoComRtc009, "ou")} só vale com versaoEsquema RTC009. Sem ele, a API responde erro 400.` : "",
    recusadoComRtc009
      ? `Com versaoEsquema RTC009, a API responde erro 400${COM_VALOR[recusadoComRtc009.quando] || ""}. Substitutos na documentação: ${recusadoComRtc009.substitutos.join(", ")}.`
      : ""
  ].filter(Boolean);
}
