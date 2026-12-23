import { enumerar } from "../textos-nt009.js";
import { achado, FONTES } from "./achado.js";
import { codigoCompleto } from "./condicoes.js";
import { apontarRegra, fonteDoAnexo, RAIZ_DA_DPS, regraDoAnexo } from "./contexto.js";
import { codigoGravado, fonteDaConversao, valoresQueGravam } from "./conversoes.js";

const TRIB_ISSQN = `${RAIZ_DA_DPS}valores/trib/tribMun/tribISSQN`;
const NAO_INCIDENCIA = "4";
const SERVICO_SEM_ISSQN = { "1.01": "990101", "1.02": "99" };

export function analisarIss(servico, caminhoServico, contexto, registrar) {
  const iss = servico?.iss;
  if (!iss) {
    registrar(achado("informacao", "Serviço sem o grupo iss", `${caminhoServico}.iss`, "O serviço não tem o grupo iss.", FONTES.estrutura));
    return;
  }
  const aliquota = Number(iss.aliquota || 0);
  const { pAliq } = contexto.chaves;
  const entrada = contexto.porChave.get(pAliq);
  const ligada = entrada?.plugnotas?.json?.includes("servico[].iss.aliquota");

  if (aliquota > 0 && aliquota < 1 && entrada && ligada) {
    registrar(achado("alerta", "Alíquota de ISS possivelmente em fração", `${caminhoServico}.iss.aliquota`,
      `O campo iss.aliquota chega a pAliq, que o Anexo I descreve como "${entrada.titulo}". O valor ${aliquota} nesse campo corresponde a ${aliquota}%.`,
      `${fonteDoAnexo(contexto, "pAliq")} e lib do PlugNotas`, [pAliq]));
  }

  const limite = regraDoAnexo(contexto, pAliq, "E0595");
  if (aliquota > 5 && limite && ligada) {
    registrar(achado("erro", "Alíquota de ISS acima do permitido pelo Anexo I", `${caminhoServico}.iss.aliquota`,
      `${limite.detalhe} Valor informado: ${aliquota}.`, limite.fonte, [pAliq]));
  }
  conferirServicoSemIssqn(servico, caminhoServico, contexto, registrar);
}

function conferirServicoSemIssqn({ codigo, iss }, caminhoServico, contexto, registrar) {
  const tributacao = codigoGravado(contexto, TRIB_ISSQN, iss.tipoTributacao);
  if (!tributacao || tributacao === NAO_INCIDENCIA || !codigoCompleto(codigo ?? "").startsWith(SERVICO_SEM_ISSQN[contexto.leiaute])) return;
  apontarRegra(contexto, registrar, {
    codigo: "E0532", chave: TRIB_ISSQN, severidade: "erro", titulo: "Tributação do ISSQN em serviço do item 99", campo: `${caminhoServico}.iss.tipoTributacao`,
    complemento: `Com iss.tipoTributacao = ${iss.tipoTributacao}, a lib grava tribISSQN = ${tributacao}. Os valores que ela grava como ${NAO_INCIDENCIA} são ${enumerar(valoresQueGravam(contexto, TRIB_ISSQN, NAO_INCIDENCIA))}.`,
    fonte: fonteDaConversao(contexto, TRIB_ISSQN)
  });
}
