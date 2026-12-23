import { criar, mostrarAviso, registrarLog, copiarTexto, lerArquivoTexto } from "../shared.js";
import { AMBIENTES, analisarEmissao, esquemaDaNota, leiauteDoEsquema } from "../analise.js";
import { definicoes, carregarDefinicao } from "../definicoes.js";
import { carregarLeiaute } from "../leiautes.js";
import { distintivoDoItem, iconeDaSituacao, itemPorId, textoDaSituacao } from "../situacao.js";
import { chipDaTag } from "../tags.js";
import { enumerar, nomeDoItem } from "../textos-nt009.js";
import { montarCartao } from "../componentes.js";

const rotuloSeveridade = { erro: "Erro", alerta: "Alerta", informacao: "Observação" };
const pluralDaSeveridade = { erro: "Erros", alerta: "Alertas", informacao: "Observações" };
const classeSeveridade = { erro: "badge-error", alerta: "badge-warning", informacao: "badge-info" };
const LEIAUTES = ["1.01", "1.02"];

export async function montar(container) {
  let ultimosAchados = [];
  const area = criar("textarea", {
    class: "text-area code-area", rows: 14, spellcheck: false,
    placeholder: '{ "prestador": { ... }, "tomador": { ... }, "servico": [ { ..., "ibscbs": { ... } } ] }'
  });
  const seletorDeAmbiente = criar("select", { class: "text-input select-input", id: "validadorAmbiente" },
    Object.entries(AMBIENTES).map(([id, rotulo]) => criar("option", { value: id, texto: rotulo })));
  const distintivo = criar("span", { class: "badge badge-neutral", texto: "Carregando referências" });
  const botaoAnalisar = criar("button", { type: "button", class: "btn btn-primary", texto: "Analisar JSON", disabled: true });
  const resumo = criar("div", { class: "findings-summary" });
  const notaDoLeiaute = criar("p", { class: "field-hint" });
  const lista = criar("div", { class: "findings-list" });
  const cartaoResultado = montarCartao({
    titulo: "Achados da análise",
    oculto: true,
    cabecalho: [criar("button", { type: "button", class: "btn btn-outline btn-sm", texto: "Copiar achados", aoClicar: copiarAchados })]
  }, [resumo, notaDoLeiaute, lista]);

  container.appendChild(montarCartao({ titulo: "JSON de emissão", cabecalho: [distintivo] }, [
      criar("p", { class: "field-hint", texto: "Cole o corpo enviado no POST /nfse. A análise acontece no seu navegador e nada é enviado para a API nem para o servidor desta ferramenta." }),
      criar("div", { class: "config-row" }, [
        criar("div", { class: "config-field" }, [criar("label", { class: "field-label", htmlFor: "validadorAmbiente", texto: "Ambiente da empresa no PlugNotas" }), seletorDeAmbiente])
      ]),
      area,
      criar("div", { class: "card-actions" }, [
        botaoAnalisar,
        criar("label", { class: "btn btn-outline", texto: "Importar arquivo", htmlFor: "validadorArquivo" }),
        criar("input", {
          type: "file", id: "validadorArquivo", accept: ".json,.txt", hidden: true,
          aoMudar: async (evento) => {
            const arquivo = evento.target.files?.[0];
            if (!arquivo) return;
            area.value = await lerArquivoTexto(arquivo);
            analisar();
            evento.target.value = "";
          }
        }),
        criar("button", {
          type: "button", class: "btn btn-outline", texto: "Formatar",
          aoClicar: () => {
            try {
              area.value = JSON.stringify(JSON.parse(area.value), null, 2);
              mostrarAviso("JSON formatado.", "success");
            } catch (erro) {
              mostrarAviso(`JSON inválido: ${erro.message}`, "error");
            }
          }
        }),
        criar("button", {
          type: "button", class: "btn btn-ghost", texto: "Limpar",
          aoClicar: () => {
            area.value = "";
            cartaoResultado.hidden = true;
            distintivo.textContent = "Aguardando conteúdo";
          }
        })
      ]),
      criar("p", { class: "field-hint", texto: `Regras declarativas: ${definicoes.regras?.regras?.length || 0}, em definicoes/regras-validacao.json. O leiaute do Nacional segue o versaoEsquema de cada nota: 1.02 com RTC009 e 1.01 com RTC007 ou sem o campo. Na homologação, o Nacional só aceita a nota com RTC009.` })
  ]));
  container.appendChild(cartaoResultado);

  botaoAnalisar.addEventListener("click", analisar);
  seletorDeAmbiente.addEventListener("change", () => { if (!cartaoResultado.hidden) analisar(); });
  const [carregados] = await Promise.all([Promise.all(LEIAUTES.map(carregarLeiaute)), ...["ibscbs", "situacao-nt009"].map(carregarDefinicao)]);
  const leiautes = Object.fromEntries(LEIAUTES.map((id, posicao) => [id, carregados[posicao]]));
  botaoAnalisar.disabled = false;
  distintivo.textContent = "Pronto para analisar";

  function analisar() {
    const conteudo = area.value.trim();
    if (!conteudo) {
      mostrarAviso("Cole o JSON antes de analisar.", "error");
      return;
    }
    let documento;
    try {
      documento = JSON.parse(conteudo);
    } catch (erro) {
      ultimosAchados = [{ severidade: "erro", titulo: "JSON inválido", campo: "documento", detalhe: erro.message, fonte: "Leitura do JSON", tags: [] }];
      notaDoLeiaute.textContent = "";
      desenhar();
      distintivo.textContent = "JSON inválido";
      return;
    }
    const { regras, ibscbs, situacao } = definicoes;
    const ambiente = seletorDeAmbiente.value;
    ultimosAchados = analisarEmissao(documento, { regras, leiautes, ibscbs, situacao, ambiente });
    notaDoLeiaute.textContent = `${textoDosLeiautes(documento)} Ambiente: ${AMBIENTES[ambiente]}.`.trim();
    desenhar();
    const erros = ultimosAchados.filter((item) => item.severidade === "erro").length;
    distintivo.textContent = erros > 0 ? `${erros} erro(s) encontrados` : "Sem erros bloqueantes";
    registrarLog(`Validador: ${ultimosAchados.length} achado(s), sendo ${erros} erro(s).`, erros > 0 ? "warn" : "success");
  }

  function desenhar() {
    lista.textContent = "";
    resumo.textContent = "";
    const contagem = { erro: 0, alerta: 0, informacao: 0 };
    ultimosAchados.forEach((item) => { contagem[item.severidade]++; });
    Object.entries(contagem).forEach(([severidade, quantidade]) => {
      resumo.appendChild(criar("span", { class: `badge ${classeSeveridade[severidade]}`, texto: `${quantidade} ${(quantidade === 1 ? rotuloSeveridade : pluralDaSeveridade)[severidade]}` }));
    });
    if (ultimosAchados.length === 0) {
      lista.appendChild(criar("p", { class: "field-hint", texto: "Nenhum achado nas conferências disponíveis. Isso não substitui a validação da prefeitura." }));
    }
    const fragmento = document.createDocumentFragment();
    ultimosAchados.forEach((item) => fragmento.appendChild(montarAchado(item, leiautes)));
    lista.appendChild(fragmento);
    cartaoResultado.hidden = false;
  }

  async function copiarAchados() {
    if (ultimosAchados.length === 0) {
      mostrarAviso("Analise um JSON antes de copiar.", "info");
      return;
    }
    const copiou = await copiarTexto([notaDoLeiaute.textContent, ...ultimosAchados.map(textoDoAchado)].filter(Boolean).join("\n\n"));
    mostrarAviso(copiou ? "Achados copiados." : "Não foi possível copiar.", copiou ? "success" : "error");
  }
}

function textoDosLeiautes(documento) {
  const notas = Array.isArray(documento) ? documento : [documento];
  const quantidades = new Map();
  notas.map(esquemaDaNota).forEach((esquema) => quantidades.set(esquema, (quantidades.get(esquema) || 0) + 1));
  const partes = [...quantidades].map(([esquema, quantidade]) => {
    const conferidas = notas.length > 1 ? `${quantidade} ${quantidade === 1 ? "nota conferida" : "notas conferidas"}` : "Nota conferida";
    return `${conferidas} no leiaute ${leiauteDoEsquema(esquema)} (${esquema ? `versaoEsquema ${esquema}` : "sem versaoEsquema"})`;
  });
  return partes.length ? `${enumerar(partes)}.` : "";
}

const rotuloDasTags = ({ leiaute }) => (leiaute ? `Tags do XML ${leiaute}:` : "Tags do XML:");

function textoDoAchado(item) {
  const daNt009 = itemPorId(item.item);
  return [
    `[${rotuloSeveridade[item.severidade]}] ${item.titulo}`,
    `Campo: ${item.campo}`,
    item.detalhe,
    daNt009 ? `${nomeDoItem(daNt009)}. ${textoDaSituacao(daNt009)}` : "",
    item.escopo,
    `Fonte: ${item.fonte}`,
    item.tags.length ? `${rotuloDasTags(item)} ${item.tags.map((chave) => chave.split("/").pop()).join(", ")}` : ""
  ].filter(Boolean).join("\n");
}

function montarAchado(item, leiautes) {
  const tags = item.tags.map((chave) => chipDaTag(leiautes[item.leiaute], chave));
  const daNt009 = itemPorId(item.item);
  return criar("article", { class: `finding finding-${item.severidade}` }, [
    criar("header", {}, [
      criar("span", { class: `badge ${classeSeveridade[item.severidade]}`, texto: rotuloSeveridade[item.severidade] }),
      criar("strong", { texto: item.titulo })
    ]),
    criar("code", { texto: item.campo }),
    criar("p", { texto: item.detalhe }),
    daNt009 ? criar("p", { class: "situacao" }, [distintivoDoItem(daNt009), iconeDaSituacao(daNt009)]) : null,
    criar("p", { class: "finding-fonte", texto: [item.escopo, `Fonte: ${item.fonte}`].filter(Boolean).join(" ") }),
    tags.length ? criar("div", { class: "finding-tags" }, [criar("span", { class: "field-hint", texto: rotuloDasTags(item) }), ...tags]) : null
  ]);
}
