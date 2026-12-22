import { criar, CHAVES_ARMAZENAMENTO, registrarLog } from "../shared.js";
import { definicoes, carregarDefinicao } from "../definicoes.js";
import { montar as montarRota } from "./lote.js";
import { certificadoAtual, montarCartaoCertificado } from "../certificado.js";
import { montarCartao } from "../componentes.js";
import { iconeDaSituacao, itensDaRota, seloDaSituacao } from "../situacao.js";

export const AVISO_SEM_CERTIFICADO = "Carregue o certificado A1 antes de consultar: o Nacional exige certificado digital em todas as consultas.";

function montarSituacaoDaRota(rota) {
  const area = criar("div", { class: "situacao-legenda", hidden: true });
  carregarDefinicao("situacao-nt009").then(() => {
    const itens = itensDaRota(rota.id);
    itens.forEach((item) => area.appendChild(criar("p", { class: "situacao" }, [
      seloDaSituacao(item.situacao), criar("span", { texto: item.assunto }), iconeDaSituacao(item)
    ])));
    area.hidden = itens.length === 0;
  });
  return area;
}

export function montar(container, rota, contexto) {
  const ambientes = definicoes.rotasNacional?.ambientes || [];
  const seletor = criar("select", { class: "text-input select-input" },
    ambientes.map((ambiente) => criar("option", { value: ambiente.id, texto: ambiente.rotulo })));
  seletor.value = localStorage.getItem(CHAVES_ARMAZENAMENTO.ambienteNacional) || ambientes[0]?.id;

  seletor.addEventListener("change", () => {
    localStorage.setItem(CHAVES_ARMAZENAMENTO.ambienteNacional, seletor.value);
    registrarLog(`Ambiente do Nacional alterado para ${seletor.value}.`);
  });

  container.appendChild(montarCartao({ titulo: "Ambiente do Nacional", classe: "card-credencial" }, [
      criar("div", { class: "config-row" }, [
        criar("div", { class: "config-field" }, [criar("label", { class: "field-label", texto: "Servidor usado nas consultas" }), seletor])
      ]),
      criar("p", { class: "field-hint", texto: "As consultas do Nacional não usam a API Key do PlugNotas. Elas passam pelo repasse da própria aplicação, porque os servidores do gov.br não aceitam chamadas direto do navegador." }),
      montarSituacaoDaRota(rota)
  ]));

  montarCartaoCertificado(container);

  return montarRota(container, rota, {
    ...contexto,
    base: () => {
      const ambiente = ambientes.find((item) => item.id === seletor.value) || ambientes[0];
      return ambiente?.[rota.servidor] || "";
    },
    travarControles: (executando) => { seletor.disabled = executando; },
    impedimento: () => (certificadoAtual() ? "" : AVISO_SEM_CERTIFICADO),
    prepararPedido: (alvo) => {
      const certificado = certificadoAtual();
      return {
        url: "api/proxy",
        metodo: "POST",
        corpo: certificado
          ? { url: alvo.url, certificado: { chave: certificado.chave, certificado: certificado.certificado } }
          : { url: alvo.url }
      };
    }
  });
}
