import { dataBrasileira } from "../textos-nt009.js";
import { achado, ESCOPO_NACIONAL } from "./achado.js";
import { preenchido } from "./caminhos.js";
import { regraDoAnexo } from "./contexto.js";

const TITULO = "JSON sem o grupo ibscbs";
const FORA_DO_REGIME_REGULAR = "optante do Simples Nacional fora do regime regular do IBS e da CBS";

export const dataDaRegra = (regra) => (regra.match(/(\d{2})\/(\d{2})\/(\d{4})/) || []).slice(1).reverse().join("-");

function competenciaDa(nota) {
  const informada = [nota?.rps?.competencia, nota?.rps?.dataEmissao].find(preenchido);
  return /^\d{4}-\d{2}-\d{2}/.exec(String(informada ?? ""))?.[0] || "";
}

function subitemDo(servico) {
  const codigo = String(servico?.codigo ?? "").replace(/\D/g, "").padStart(6, "0");
  return /^\d{6}$/.test(codigo) && Number(codigo) > 0 ? codigo.slice(0, 4) : "";
}

export function avisarAusencia({ nota, servico, campo }, contexto, registrar) {
  const { prazoDoIbsCbs, chaves: { grupoIbsCbs } } = contexto;
  if (!prazoDoIbsCbs) return;
  const { fonte, orientacao } = prazoDoIbsCbs;
  const competencia = competenciaDa(nota);
  const optante = { true: true, false: false }[nota?.prestador?.simplesNacional];
  const doAto = prazoDoAto(subitemDo(servico), optante, prazoDoIbsCbs);
  const regra = regraDoAnexo(contexto, grupoIbsCbs, "E0855");
  const chegou = (data) => !competencia || competencia >= data;
  const doAnexo = regra && chegou(dataDaRegra(regra.regra)) ? regra : null;
  const vencido = Boolean(doAnexo) || chegou(doAto.data);
  const partes = [
    doAnexo && { texto: doAnexo.detalhe, fonte: doAnexo.fonte },
    doAnexo && optante && { texto: notaDosOptantes(contexto) },
    { texto: doAto.texto, fonte },
    vencido && orientacao,
    doAnexo && { texto: `Não há confirmação de que isso valha no leiaute ${contexto.leiaute}, que entrou em produção depois.` },
    { texto: competencia ? `A competência da nota é ${dataBrasileira(competencia)}.` : "O JSON não traz rps.competencia nem rps.dataEmissao." }
  ].filter(Boolean);
  registrar({
    ...achado(vencido ? "alerta" : "informacao", TITULO, campo, partes.map(({ texto }) => texto).filter(Boolean).join(" "),
      partes.map((parte) => parte.fonte).filter(Boolean).join("; "), [grupoIbsCbs]),
    ...(doAnexo ? { escopo: ESCOPO_NACIONAL } : {})
  });
}

function notaDosOptantes(contexto) {
  const nota = contexto.porChave.get(contexto.chaves.grupoIbsCbs)?.notas;
  return nota ? `Nas notas do grupo, o mesmo Anexo I registra: "${nota.replace(/\s+/g, " ").trim()}"` : "";
}

function prazoDoAto(subitem, optante, { ato, prazos, plataformaDigital }) {
  const datas = prazos.flatMap(({ desde, simplesNacional }) => [desde, simplesNacional]).concat(plataformaDigital).sort();
  const prazo = subitem && prazos.find(({ servicos }) => servicos.some((prefixo) => subitem.startsWith(prefixo)));
  if (!prazo) {
    return { data: datas[0], texto: `Pelo ${ato}, o destaque do IBS e da CBS começa entre ${dataBrasileira(datas[0])} e ${dataBrasileira(datas.at(-1))}, conforme o serviço.` };
  }
  const data = optante ? prazo.simplesNacional : prazo.desde;
  const outros = [["no regime regular", prazo.desde], [FORA_DO_REGIME_REGULAR, optante === undefined ? prazo.simplesNacional : data], ["plataforma digital", plataformaDigital]]
    .filter(([, outra]) => outra !== data).map(([quem, outra]) => `${quem}: ${dataBrasileira(outra)}`);
  return {
    data,
    texto: `Pelo ${ato}, o destaque do IBS e da CBS no subitem ${subitem.slice(0, 2)}.${subitem.slice(2)} é obrigatório a partir de ${dataBrasileira(data)}${
      data === prazo.desde ? "" : ` para ${FORA_DO_REGIME_REGULAR}`}${outros.length ? ` (${outros.join("; ")})` : ""}.`
  };
}
