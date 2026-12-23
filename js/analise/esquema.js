import { achado, ESCOPO_NACIONAL } from "./achado.js";
import { preenchido } from "./caminhos.js";
import { ESQUEMAS_ACEITOS, fonteDaDocumentacao } from "./contexto.js";

const ESQUEMA_DA_HOMOLOGACAO = "RTC009";

export function analisarEsquema(nota, contexto, registrar) {
  avisarValorForaDaLista(nota?.versaoEsquema, contexto, registrar);
  if (contexto.ambiente !== "homologacao" || contexto.esquema === ESQUEMA_DA_HOMOLOGACAO) return;
  registrar({
    ...achado("erro", `Homologação sem versaoEsquema ${ESQUEMA_DA_HOMOLOGACAO}`, "versaoEsquema",
      `Pela documentação da API, na homologação a nota sem ${ESQUEMA_DA_HOMOLOGACAO} sai no leiaute anterior, e a Sefin rejeita com E1235. As demais conferências seguiram o leiaute ${contexto.leiaute}.`,
      fonteDaDocumentacao(contexto)),
    escopo: ESCOPO_NACIONAL
  });
}

function avisarValorForaDaLista(informado, contexto, registrar) {
  if (!preenchido(informado) || contexto.esquema) return;
  registrar({
    ...achado("alerta", "versaoEsquema fora dos valores aceitos", "versaoEsquema",
      `Na NFS-e Nacional, a documentação da API aceita ${ESQUEMAS_ACEITOS.join(" e ")} e não diz o que acontece com outro valor. Valor informado: ${informado}. As conferências seguiram o leiaute ${contexto.leiaute}, como na nota sem o campo.`,
      fonteDaDocumentacao(contexto)),
    escopo: ESCOPO_NACIONAL
  });
}
