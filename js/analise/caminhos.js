export function percorrerValores(valor, caminho, visitante) {
  if (valor === null || valor === undefined) return;
  if (Array.isArray(valor)) {
    valor.forEach((item, indice) => percorrerValores(item, `${caminho}[${indice}]`, visitante));
    return;
  }
  if (typeof valor === "object") {
    Object.entries(valor).forEach(([chave, conteudo]) => percorrerValores(conteudo, caminho ? `${caminho}.${chave}` : chave, visitante));
    return;
  }
  visitante(valor, caminho);
}

export function resolverCaminho(documento, caminho) {
  let pontos = [{ valor: documento, caminho: "" }];
  caminho.split(".").forEach((parte) => {
    const [, chave, indicePedido] = parte.match(/^([^[]*)(?:\[(\d*)\])?$/);
    const lista = indicePedido !== undefined;
    const proximos = [];
    pontos.forEach(({ valor, caminho: trilha }) => {
      if (valor === null || valor === undefined || typeof valor !== "object") return;
      const conteudo = valor[chave];
      if (conteudo === undefined) return;
      const novaTrilha = trilha ? `${trilha}.${chave}` : chave;
      if (lista) {
        const itens = Array.isArray(conteudo) ? conteudo : [conteudo];
        itens.forEach((item, indice) => {
          if (indicePedido && Number(indicePedido) !== indice) return;
          proximos.push({ valor: item, caminho: Array.isArray(conteudo) ? `${novaTrilha}[${indice}]` : novaTrilha });
        });
        return;
      }
      proximos.push({ valor: conteudo, caminho: novaTrilha });
    });
    pontos = proximos;
  });
  return pontos;
}

export function noMesmoItem(caminhoReal, alvo) {
  const reais = caminhoReal.split(".");
  const partes = alvo.split(".");
  const diferente = partes.findIndex((parte, posicao) => parte.replace("[]", "") !== reais[posicao]?.replace(/\[\d+\]$/, ""));
  const comuns = diferente === -1 ? partes.length : diferente;
  return [...reais.slice(0, comuns), ...partes.slice(comuns)].join(".");
}

export function preenchido(valor) {
  return valor !== undefined && valor !== null && String(valor).trim() !== "";
}

export function informado(valor) {
  return valor !== null && typeof valor === "object" ? Object.values(valor).some(informado) : preenchido(valor);
}

export const grupoInformado = (valor) => typeof valor === "object" && informado(valor);
