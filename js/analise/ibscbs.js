import { achado } from "./achado.js";
import { grupoInformado, preenchido } from "./caminhos.js";
import { fonteDaDocumentacao, fonteDoAnexo, fonteDoXsd } from "./contexto.js";
import { conferirPelasTabelas } from "./tabelas-ibscbs.js";

function gruposDaNota(nota) {
  const servicos = Array.isArray(nota?.servico)
    ? nota.servico.map((servico, posicao) => [servico, `servico[${posicao}]`])
    : nota?.servico ? [[nota.servico, "servico"]] : [];
  return {
    primeiro: servicos[0]?.[1] || "servico[0]",
    grupos: servicos.filter(([servico]) => grupoInformado(servico?.ibscbs)).map(([servico, caminho]) => [servico.ibscbs, `${caminho}.ibscbs`])
  };
}

export function analisarIbsCbs(nota, contexto, registrar) {
  const { primeiro, grupos } = gruposDaNota(nota);
  if (grupoInformado(nota?.ibscbs)) {
    registrar(achado("alerta", "Grupo ibscbs fora do lugar documentado", "ibscbs",
      "A documentação da API do PlugNotas traz o grupo ibscbs dentro de cada serviço (servico[].ibscbs), e é de lá que a lib do Nacional lê o grupo.",
      fonteDaDocumentacao(contexto), [contexto.chaves.grupoIbsCbs]));
    if (grupos.length === 0) grupos.push([nota.ibscbs, "ibscbs"]);
  }
  if (grupos.length === 0) {
    avisarAusencia(`${primeiro}.ibscbs`, contexto, registrar);
    return;
  }
  grupos.forEach(([grupo, caminho]) => conferirGrupo(grupo, caminho, contexto, registrar));
}

function avisarAusencia(campo, contexto, registrar) {
  const { grupoIbsCbs } = contexto.chaves;
  const nota = contexto.porChave.get(grupoIbsCbs)?.notas;
  if (!nota) return;
  registrar(achado("alerta", "JSON sem o grupo ibscbs", campo,
    `Nas notas do grupo IBSCBS, o Anexo I registra: "${nota.replace(/\s+/g, " ").trim()}"`, fonteDoAnexo(contexto, "grupo IBSCBS"), [grupoIbsCbs]));
}

function conferirGrupo(grupo, caminho, contexto, registrar) {
  const { cIndOp, cstIbsCbs, cClassTrib } = contexto.chaves;
  const tributacao = grupo.valores?.tributacao;
  [
    { nome: "indOp", campo: "codigoOperacao", valor: grupo.codigoOperacao, chave: cIndOp },
    { nome: "CST", campo: "valores.tributacao.cst", valor: tributacao?.cst, chave: cstIbsCbs },
    { nome: "cClassTrib", campo: "valores.tributacao.cct", valor: tributacao?.cct, chave: cClassTrib }
  ].filter(({ valor, chave }) => !preenchido(valor) && sempreNoGrupo(chave, contexto)).forEach(({ nome, campo, chave }) => {
    const { tag, caminho: grupos, ocorrencia } = contexto.porChave.get(chave);
    registrar(achado("erro", `${nome} do IBS e da CBS ausente`, `${caminho}.${campo}`,
      `No leiaute ${contexto.leiaute}, ${tag} tem ocorrência ${ocorrencia} no grupo ${grupos.split("/").at(-2)}.`, fonteDoXsd(contexto, tag), [chave]));
  });
  conferirPelasTabelas(grupo, caminho, contexto, registrar);
  conferirDestinatario(grupo.destinatario, `${caminho}.destinatario`, contexto, registrar);
}

function sempreNoGrupo(chave, { porChave, chaves }) {
  const partes = chave.slice(chaves.grupoIbsCbs.length + 1).split("/");
  return partes.every((parte, posicao) => porChave.get([chaves.grupoIbsCbs, ...partes.slice(0, posicao + 1)].join("/"))?.ocorrencia.startsWith("1"));
}

function conferirDestinatario(destinatario, campo, contexto, registrar) {
  if (!destinatario || typeof destinatario !== "object") return;
  if (["cpfCnpj", "codigoEstrangeiro", "naoNif"].some((identificacao) => preenchido(destinatario[identificacao]))) return;
  const { destCNPJ, destCPF, destNIF, destNaoNIF } = contexto.chaves;
  registrar(achado("alerta", "Destinatário do IBS e da CBS sem identificação", campo,
    `No leiaute ${contexto.leiaute}, CNPJ, CPF, NIF e cNaoNIF do grupo dest são elementos de escolha com ocorrência 1-1.`,
    fonteDoXsd(contexto, "grupo dest"), [destCNPJ, destCPF, destNIF, destNaoNIF]));
}
