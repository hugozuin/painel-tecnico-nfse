import { achado, FONTES } from "./achado.js";
import { preenchido } from "./caminhos.js";
import { fonteDaDocumentacao, fonteDoAnexo, fonteDoXsd } from "./contexto.js";
import { POSICAO, relacoesDe } from "../relacao-ibscbs.js";

function gruposDaNota(nota) {
  const servicos = Array.isArray(nota?.servico)
    ? nota.servico.map((servico, posicao) => [servico, `servico[${posicao}]`])
    : nota?.servico ? [[nota.servico, "servico"]] : [];
  return {
    primeiro: servicos[0]?.[1] || "servico[0]",
    grupos: servicos.filter(([servico]) => servico?.ibscbs).map(([servico, caminho]) => [servico.ibscbs, `${caminho}.ibscbs`])
  };
}

export function analisarIbsCbs(nota, contexto, registrar) {
  const { primeiro, grupos } = gruposDaNota(nota);
  if (nota?.ibscbs) {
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
  const { cIndOp, cstIbsCbs, cClassTrib, destCNPJ, destCPF, destNIF, destNaoNIF } = contexto.chaves;
  const tributacao = grupo?.valores?.tributacao;
  if (tributacao && typeof tributacao === "object") {
    [["cst", cstIbsCbs], ["cct", cClassTrib]].forEach(([campo, chave]) => {
      const entrada = contexto.porChave.get(chave);
      if (!preenchido(tributacao[campo]) && entrada) {
        registrar(achado("erro", `${entrada.tag} do IBS e da CBS ausente`, `${caminho}.valores.tributacao.${campo}`,
          `No leiaute ${contexto.leiaute}, ${entrada.tag} tem ocorrência ${entrada.ocorrencia} no grupo ${entrada.caminho.split("/").at(-2)}.`, fonteDoXsd(contexto, entrada.tag), [chave]));
      }
    });
  }

  const tabelas = contexto.ibscbs;
  const codigoOperacao = preenchido(grupo.codigoOperacao) ? String(grupo.codigoOperacao).replace(/\D/g, "").padStart(6, "0") : "";
  if (codigoOperacao && tabelas && !tabelas.indOp[codigoOperacao]) {
    registrar(achado("alerta", "indOp fora da tabela do anexo VII", `${caminho}.codigoOperacao`,
      `O código ${codigoOperacao} não consta na tabela de indOp do anexo VII.`, FONTES.anexoVII, [cIndOp]));
  }

  const classificacao = preenchido(tributacao?.cct) ? String(tributacao.cct).padStart(6, "0") : "";
  if (codigoOperacao && classificacao && tabelas?.indOp[codigoOperacao]) {
    const existe = relacoesDe(tabelas, "indOp", codigoOperacao).some((relacao) => relacao[POSICAO.classificacao] === classificacao);
    if (!existe) {
      registrar(achado("informacao", "Combinação de indOp e cClassTrib fora da correlação", caminho,
        `A combinação do indOp ${codigoOperacao} com o cClassTrib ${classificacao} não aparece na tabela de correlação do anexo VIII. ${contexto.avisoDaCorrelacao}`.trim(),
        FONTES.anexoVIII, [cIndOp, cClassTrib]));
    }
  }

  const destinatario = grupo.destinatario;
  if (destinatario && typeof destinatario === "object" && !preenchido(destinatario.cpfCnpj) && !preenchido(destinatario.codigoEstrangeiro)) {
    registrar(achado("alerta", "Destinatário do IBS e da CBS sem identificação", `${caminho}.destinatario`,
      `No leiaute ${contexto.leiaute}, CNPJ, CPF, NIF e cNaoNIF do grupo dest são elementos de escolha com ocorrência 1-1.`,
      fonteDoXsd(contexto, "grupo dest"), [destCNPJ, destCPF, destNIF, destNaoNIF]));
  }
}
