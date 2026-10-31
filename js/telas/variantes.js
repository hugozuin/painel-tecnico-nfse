import { criar, chaveDaVariante } from "../shared.js";
import { definicoes } from "../definicoes.js";
import { montarInterruptor } from "../componentes.js";
import { montar as montarRota } from "./lote.js";

export function varianteEscolhida(rota, modo, alternada) {
  const variante = rota.variantes.find((item) => item.id === modo) || rota.variantes[0];
  const usaAlternativa = Boolean(alternada && variante.alternativa && rota.alternancia);
  return { variante, idRota: usaAlternativa ? variante.alternativa : variante.rota, usaAlternativa };
}

export function montar(container, rota, contexto) {
  const chave = chaveDaVariante(rota.id);
  let salvo = {};
  try {
    salvo = JSON.parse(localStorage.getItem(chave) || "{}");
  } catch {
    salvo = {};
  }
  let modo = rota.variantes.some((item) => item.id === salvo.modo) ? salvo.modo : rota.variantes[0].id;
  let alternada = Boolean(salvo.alternada);
  let varianteAtual = null;
  let subtela = null;
  const alternancia = rota.alternancia || null;

  const botoes = rota.variantes.map((variante) => criar("button", {
    type: "button", class: "modo-botao", texto: variante.rotulo, dados: { modo: variante.id }
  }));
  const alternador = criar("input", { type: "checkbox" });
  const explicacao = criar("small");
  const controles = criar("div", { class: "variantes-controles" }, [
    criar("div", { class: "config-field" }, [
      criar("span", { class: "field-label", texto: rota.rotuloVariantes || "Consultar por" }),
      criar("div", { class: "modo-seletor" }, botoes)
    ]),
    alternancia ? montarInterruptor(alternador, alternancia.rotulo, explicacao) : null
  ]);

  function travarControles(executando) {
    botoes.forEach((botao) => { botao.disabled = executando; });
    alternador.disabled = executando || !varianteAtual?.alternativa;
  }

  function desenhar() {
    const { variante, idRota, usaAlternativa } = varianteEscolhida(rota, modo, alternada);
    varianteAtual = variante;
    botoes.forEach((botao) => botao.classList.toggle("ativo", botao.dataset.modo === variante.id));
    if (alternancia) {
      alternador.disabled = !variante.alternativa;
      alternador.checked = usaAlternativa;
      explicacao.textContent = !variante.alternativa
        ? (alternancia.indisponivel || "").replace("{variante}", variante.rotulo)
        : usaAlternativa ? alternancia.ligada : alternancia.desligada;
    }
    localStorage.setItem(chave, JSON.stringify({ modo: variante.id, alternada }));
    subtela?.desmontar?.();
    container.textContent = "";
    const alvo = definicoes.rotas?.rotas?.find((item) => item.id === idRota);
    subtela = alvo ? montarRota(container, alvo, { ...contexto, controles, travarControles }) : null;
  }

  botoes.forEach((botao) => botao.addEventListener("click", () => {
    modo = botao.dataset.modo;
    desenhar();
  }));
  alternador.addEventListener("change", () => {
    alternada = alternador.checked;
    desenhar();
  });
  desenhar();

  return {
    emExecucao: () => Boolean(subtela?.emExecucao()),
    desmontar: () => subtela?.desmontar()
  };
}
