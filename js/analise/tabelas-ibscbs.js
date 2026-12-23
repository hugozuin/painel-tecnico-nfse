import { indicadorDe, POSICAO, relacoesDe } from "../relacao-ibscbs.js";
import { dataBrasileira } from "../textos-nt009.js";
import { achado } from "./achado.js";
import { informado, preenchido } from "./caminhos.js";
import { apontarRegra, CHAVES, fonteDaDocumentacao, RAIZ_DA_DPS } from "./contexto.js";

const GRUPO = `${RAIZ_DA_DPS}IBSCBS/valores/trib/gIBSCBS`;
const CAMPOS_DO_GRUPO = ["codigoCreditoPresumido", "regular", "diferimento"];

const codigoDe = (valor, tamanho) => (preenchido(valor) ? String(valor).replace(/\D/g, "").padStart(tamanho, "0") : "");
const fonteDaTabela = ({ ibscbs, situacao }, papel) => situacao.fontes[ibscbs.fontes[papel]].titulo;
const nomeDaTabela = (contexto, papel) => fonteDaTabela(contexto, papel).split(",")[0];

export function conferirPelasTabelas(grupo, caminho, contexto, registrar) {
  if (!contexto.ibscbs || !contexto.situacao) return;
  const { indOp: indicadores, cst: situacoes, cClassTrib: classificacoes } = contexto.ibscbs;
  const tributacao = grupo.valores?.tributacao || {};
  const [indOp, cst, classificacao] = [[grupo.codigoOperacao, 6], [tributacao.cst, 3], [tributacao.cct, 6]].map(([valor, tamanho]) => codigoDe(valor, tamanho));
  const apontar = (campo, dados) => apontarRegra(contexto, registrar, { severidade: "erro", campo: `${caminho}.${campo}`, ...dados });
  const semTributacao = contexto.comRtc009 && situacoes[cst]?.exigeGrupo === false;

  if (semTributacao) conferirCstSemTributacao(tributacao, { indOp, cst }, contexto, apontar);
  else if (indOp) conferirIndOp(indOp, contexto, apontar);
  else if (situacoes[cst]) {
    apontar("codigoOperacao", { codigo: "E0860", chave: CHAVES.cIndOp, titulo: "indOp do IBS e da CBS ausente",
      complemento: indicadorDoCst(cst, contexto), fonte: fonteDaTabela(contexto, "classificacoes") });
  }
  if (classificacao) conferirClassificacao({ cst, classificacao }, contexto, apontar);
  if (!semTributacao && indicadores[indOp] && classificacoes[classificacao]?.nfse) conferirCorrelacao({ indOp, classificacao }, caminho, contexto, registrar);
}

function indicadorDoCst(cst, { ibscbs }) {
  const { nome, exigeGrupo } = ibscbs.cst[cst];
  return `Na tabela oficial, o CST ${cst} (${nome}) tem ind_gIBSCBS = ${exigeGrupo ? 1 : 0}.`;
}

function conferirCstSemTributacao(tributacao, { indOp, cst }, contexto, apontar) {
  const indicador = indicadorDoCst(cst, contexto);
  const fonte = `${fonteDaTabela(contexto, "classificacoes")}; ${fonteDaDocumentacao(contexto)}`;
  if (indOp) {
    apontar("codigoOperacao", { codigo: "E0859", chave: CHAVES.cIndOp, titulo: "indOp em CST sem tributação do IBS e da CBS", fonte,
      complemento: `${indicador} A documentação da API pede para não informar o campo nesse caso.` });
  }
  CAMPOS_DO_GRUPO.filter((campo) => informado(tributacao[campo])).forEach((campo) => {
    apontar(`valores.tributacao.${campo}`, { codigo: "E0961", chave: GRUPO, titulo: "Grupo gIBSCBS em CST sem tributação do IBS e da CBS", fonte,
      complemento: `${indicador} O campo gera o grupo gIBSCBS, e a documentação da API pede só cst e cct nesse caso.` });
  });
}

function conferirIndOp(codigo, contexto, apontar) {
  const problema = problemaDoIndOp(codigo, contexto);
  if (!problema) return;
  apontar("codigoOperacao", { codigo: "E0901", chave: CHAVES.cIndOp, fonte: fonteDaTabela(contexto, contexto.comRtc009 ? "indOp" : "indOpDaProducao"), ...problema });
}

function problemaDoIndOp(codigo, contexto) {
  const { ibscbs: tabelas, comRtc009 } = contexto;
  const [anexoVII, anexoC, anexoI, anexoVIII] = ["indOp", "indOpDaProducao", "trocaDoIndOp", "correlacao"].map((papel) => nomeDaTabela(contexto, papel));
  const indicador = indicadorDe(tabelas, codigo);
  if (!indicador) return { titulo: "indOp fora da tabela", complemento: `O código ${codigo} não consta no ${anexoVII} nem no ${anexoC}.` };
  if (!comRtc009) {
    return indicador.noAnexoC ? null : {
      severidade: "alerta", titulo: "indOp fora do Anexo C",
      complemento: `O código ${codigo} só consta no ${anexoVII}, e não há confirmação de que o ambiente 1 já use essa tabela.`
    };
  }
  if (!tabelas.indOp[codigo]) {
    const corte = tabelas.trocaDoIndOpEm ? `em ${dataBrasileira(tabelas.trocaDoIndOpEm)}` : "com a data de corte em branco";
    return { severidade: "alerta", titulo: "indOp fora do Anexo VII", complemento: `O código ${codigo} só consta no ${anexoC}. O ${anexoI} prevê a saída dele, ${corte}.` };
  }
  if (indicador.indNFSe) return null;
  const naCorrelacao = relacoesDe(tabelas, "indOp", codigo).length > 0 ? ` O ${anexoVIII}, porém, relaciona o código a serviços.` : "";
  return {
    severidade: "alerta", titulo: "indOp sem a marca de NFS-e",
    complemento: `No ${anexoVII}, o código ${codigo} não tem a marca indNFSe${indicador.indNFSeVia ? ", só a indNFSe Via" : ""}.${naCorrelacao}`
  };
}

function conferirClassificacao({ cst, classificacao }, contexto, apontar) {
  const dados = contexto.ibscbs.cClassTrib[classificacao];
  if (!dados?.nfse) {
    apontar("valores.tributacao.cct", { codigo: "E0958", chave: CHAVES.cClassTrib, titulo: "cClassTrib que não vale para a NFS-e", fonte: fonteDaTabela(contexto, "classificacoes"),
      complemento: dados ? `Na tabela oficial, o código ${classificacao} não tem a marca de NFS-e.` : `O código ${classificacao} não consta na tabela oficial.` });
  }
  if (cst && cst !== classificacao.slice(0, 3)) {
    apontar("valores.tributacao.cct", { codigo: "E0959", chave: CHAVES.cClassTrib, titulo: "cClassTrib de outro CST",
      complemento: `O JSON traz o cClassTrib ${classificacao} com o CST ${cst}.` });
  }
}

function conferirCorrelacao({ indOp, classificacao }, caminho, contexto, registrar) {
  if (relacoesDe(contexto.ibscbs, "indOp", indOp).some((relacao) => relacao[POSICAO.classificacao] === classificacao)) return;
  registrar(achado("informacao", "Combinação de indOp e cClassTrib fora da correlação", caminho,
    `A combinação do indOp ${indOp} com o cClassTrib ${classificacao} não aparece no ${nomeDaTabela(contexto, "correlacao")}. ${contexto.avisoDaCorrelacao}`.trim(),
    fonteDaTabela(contexto, "correlacao"), [contexto.chaves.cIndOp, contexto.chaves.cClassTrib]));
}
