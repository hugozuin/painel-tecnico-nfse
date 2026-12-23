import { achado, FONTES } from "./achado.js";
import { fonteDoAnexo, regraDoAnexo } from "./contexto.js";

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
      `Regra E0595: "${limite.regra}" Valor informado: ${aliquota}.`, fonteDoAnexo(contexto, "regra E0595 de pAliq"), [pAliq]));
  }
}
