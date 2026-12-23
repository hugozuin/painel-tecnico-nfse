import { achado, ESCOPO_NACIONAL } from "./achado.js";
import { preenchido } from "./caminhos.js";
import { ESQUEMAS_ACEITOS, fonteDaDocumentacao } from "./contexto.js";

export function analisarEsquema(nota, contexto, registrar) {
  const informado = nota?.versaoEsquema;
  if (!preenchido(informado) || contexto.esquema) return;
  registrar({
    ...achado("alerta", "versaoEsquema fora dos valores aceitos", "versaoEsquema",
      `Na NFS-e Nacional, a documentação da API aceita ${ESQUEMAS_ACEITOS.join(" e ")} e não diz o que acontece com outro valor. Valor informado: ${informado}. As conferências seguiram o leiaute ${contexto.leiaute}, como na nota sem o campo.`,
      fonteDaDocumentacao(contexto)),
    escopo: ESCOPO_NACIONAL
  });
}
