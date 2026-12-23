import { enumerar } from "../textos-nt009.js";
import { informado, preenchido, resolverCaminho } from "./caminhos.js";
import { comparavel } from "./condicoes.js";
import { apontarRegra, fonteDaDocumentacao, RAIZ_DA_DPS, regraDoAnexo } from "./contexto.js";
import { codigoGravado, fonteDaConversao, valoresQueGravam } from "./conversoes.js";
import { PRESTADOR, tipoDoEmitente } from "./exterior.js";

const AJUSTE = `${RAIZ_DA_DPS}valores/vAjusteBC`;
const COMERCIO_EXTERIOR = `${AJUSTE}/vAjusteBCIBSCBSComExt`;
const TRIB_ISSQN = `${RAIZ_DA_DPS}valores/trib/tribMun/tribISSQN`;
const REG_ESP_TRIB = `${RAIZ_DA_DPS}prest/regTrib/regEspTrib`;
const CAMPOS_DO_ISSQN = ["percentualAjusteBCISSQN", "valorAjusteBCISSQN", "ajusteBC"];
const TRIBUTAVEL = "1";
const EXPORTACAO = "3";
const SEM_REGIME_ESPECIAL = "0";

export function analisarAjusteBc(nota, contexto, registrar) {
  if (!contexto.comRtc009) return;
  resolverCaminho(nota, "servico[]").forEach(({ valor: servico, caminho }) => {
    const grupo = servico?.ibscbs;
    if (!grupo) return;
    conferirAjusteDoIssqn(nota, { servico, grupo, caminho }, contexto, registrar);
    conferirComercioExterior(nota, { servico, valor: grupo.valorAjusteBCIBSCBSComExt, campo: `${caminho}.ibscbs.valorAjusteBCIBSCBSComExt` }, contexto, registrar);
  });
}

function conferirAjusteDoIssqn(nota, { servico, grupo, caminho }, contexto, registrar) {
  const campo = CAMPOS_DO_ISSQN.find((nome) => informado(grupo[nome]));
  if (!campo) return;
  const tipos = [grupo.ajusteBC].flat().map((ajuste) => ajuste?.tipoAjuste).filter(preenchido).map(comparavel);
  const conferir = (codigo, titulo, complemento, convertida) => {
    const oficial = regraDoAnexo(contexto, AJUSTE, codigo);
    if (!oficial || tiposDaExcecao(oficial.regra).some((tipo) => tipos.includes(tipo))) return;
    apontarRegra(contexto, registrar, { codigo, chave: AJUSTE, severidade: "erro", titulo, campo: `${caminho}.ibscbs.${campo}`, complemento, fonte: fonteDaConversao(contexto, convertida) });
  };
  const tributacao = codigoGravado(contexto, TRIB_ISSQN, servico.iss?.tipoTributacao);
  if (tributacao && tributacao !== TRIBUTAVEL) {
    conferir("E0435", "Ajuste do ISSQN em operação não tributável", `Com iss.tipoTributacao = ${servico.iss.tipoTributacao}, a lib grava tribISSQN = ${tributacao}.`, TRIB_ISSQN);
  }
  const regime = codigoGravado(contexto, REG_ESP_TRIB, nota.prestador?.regimeTributarioEspecial);
  if (regime && regime !== SEM_REGIME_ESPECIAL) {
    conferir("E0445", "Ajuste do ISSQN com regime especial de tributação", `Com prestador.regimeTributarioEspecial = ${nota.prestador.regimeTributarioEspecial}, a lib grava regEspTrib = ${regime}.`, REG_ESP_TRIB);
  }
}

export const tiposDaExcecao = (regra) => (regra.match(/tpAjusteBC = ([\d, ou]+)/)?.[1].match(/\d+/g) || []).map(comparavel);

function conferirComercioExterior(nota, { servico, valor, campo }, contexto, registrar) {
  if (!preenchido(valor)) return;
  const doPrestador = tipoDoEmitente(nota) === PRESTADOR;
  const esperada = doPrestador ? EXPORTACAO : TRIBUTAVEL;
  const tributacao = codigoGravado(contexto, TRIB_ISSQN, servico.iss?.tipoTributacao);
  if (tributacao ? tributacao !== esperada : doPrestador) {
    apontarRegra(contexto, registrar, {
      codigo: "E0500", chave: COMERCIO_EXTERIOR, severidade: "erro", titulo: "Ajuste de importação ou exportação fora da operação", campo,
      complemento: `Com emitente.tipo ${doPrestador ? "1 ou ausente" : "2 ou 3"}, iss.tipoTributacao precisa ser ${enumerar(valoresQueGravam(contexto, TRIB_ISSQN, esperada), "ou")}.`,
      fonte: `${fonteDaDocumentacao(contexto)}; ${fonteDaConversao(contexto, TRIB_ISSQN)}`
    });
  }
  if (Number(valor) < 0 && Math.abs(Number(valor)) > Number(servico.valor?.servico)) {
    apontarRegra(contexto, registrar, {
      codigo: "E0501", chave: COMERCIO_EXTERIOR, severidade: "erro", titulo: "Ajuste negativo acima do valor do serviço", campo,
      complemento: `Valor informado: ${Number(valor).toFixed(2)}. Valor do serviço: ${Number(servico.valor.servico).toFixed(2)}.`
    });
  }
}
