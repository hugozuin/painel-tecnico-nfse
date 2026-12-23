import { achado } from "./achado.js";
import { grupoInformado, informado, preenchido, resolverCaminho } from "./caminhos.js";
import { comparavel } from "./condicoes.js";
import { apontarRegra, fonteDaDocumentacao, fonteDoXsd, RAIZ_DA_DPS } from "./contexto.js";
import { codigoGravado, fonteDaConversao } from "./conversoes.js";
import { cidadeNoExterior, doBrasil, noExterior } from "./endereco.js";

export const PRESTADOR = "1";
const TRIB_ISSQN = `${RAIZ_DA_DPS}valores/trib/tribMun/tribISSQN`;
const EXPORTACAO = "3";
const DIGITOS_DO_CNPJ = 14;
const LIMITE_DO_CEP = 11;
const SEM_INFORMACAO_NA_ORIGEM = "0";
const CAMPOS_DO_NIF = ["nif", "codigoEstrangeiro"];
const CAMPOS_DO_MOTIVO = ["naoNif", "codigoNif"];

const comNif = ({ semDocumento, nif }) => semDocumento && nif;
const comNifOuMotivo = ({ semDocumento, nif, motivo }) => semDocumento && Boolean(nif || motivo);
const comNifEEmitenteCnpj = (pessoa) => comNif(pessoa) && pessoa.emitenteComCnpj;
const sempre = () => true;

const PAPEIS = [
  {
    emitente: PRESTADOR, caminho: "prestador", nome: "Prestador", grupo: "prest", campoDoNif: "nif",
    regras: { endereco: "E0142", pais: "E0146", identificacao: "E0113" }, exigeEndereco: { "1.01": comNifEEmitenteCnpj, "1.02": sempre }
  },
  {
    emitente: "2", caminho: "tomador", nome: "Tomador", grupo: "toma", campoDoNif: "codigoEstrangeiro",
    regras: { endereco: "E0242", pais: "E0246", identificacao: "E0223", motivo: "E0226" }, exigeEndereco: { "1.01": comNifEEmitenteCnpj, "1.02": comNifOuMotivo }
  },
  {
    emitente: "3", caminho: "intermediario", nome: "Intermediário", grupo: "interm", campoDoNif: "nif",
    regras: { endereco: "E0298", pais: "E0299", identificacao: "E0281", motivo: "E0286" },
    exigeEndereco: { "1.01": comNifEEmitenteCnpj, "1.02": comNifEEmitenteCnpj }
  },
  { caminho: "servico[].ibscbs.destinatario", nome: "Destinatário", grupo: "dest", regras: { endereco: "E0923" }, exigeEndereco: { "1.02": comNifOuMotivo } },
  {
    soComRtc009: true, caminho: "servico[].ibscbs.ajusteBC[].fornecedor", nome: "Fornecedor",
    grupo: "valores/vAjusteBC/documentos/docAjusteBC/fornec", campoDoNif: "nif",
    regras: { endereco: "E0498", pais: "E0499", identificacao: "E1538", motivo: "E0490" }, exigeEndereco: { "1.02": comNif }
  }
];

const CAMPOS_DO_ENDERECO = [
  { campo: "logradouro", tag: "xLgr", exigido: true },
  { campo: "numero", tag: "nro", exigido: true },
  { campo: "bairro", tag: "xBairro", exigido: true },
  { campo: "cep", tag: "endExt/cEndPost", exigido: true },
  { campo: "codigoPais", tag: "endExt/cPais" },
  { campo: "descricaoCidade", tag: "endExt/xCidade" },
  { campo: "estado", tag: "endExt/xEstProvReg" }
];

export const tipoDoEmitente = (nota) => (preenchido(nota?.emitente?.tipo) ? comparavel(nota.emitente.tipo) : PRESTADOR);

export function analisarExterior(nota, contexto, registrar) {
  if (contexto.porChave.size === 0) return;
  const emitente = tipoDoEmitente(nota);
  const documento = nota?.[PAPEIS.find((papel) => papel.emitente === emitente)?.caminho]?.cpfCnpj;
  const emitenteComCnpj = String(documento ?? "").replace(/\W/g, "").length === DIGITOS_DO_CNPJ;
  PAPEIS.filter((papel) => papel.emitente !== emitente && (contexto.comRtc009 || !papel.soComRtc009)).forEach((papel) => {
    pessoasDoPapel(nota, papel).forEach(({ valor, caminho }) => {
      const pessoa = {
        ...papel, valor, caminho, endereco: valor.endereco, emitenteComCnpj, semDocumento: !preenchido(valor.cpfCnpj),
        nif: CAMPOS_DO_NIF.some((campo) => preenchido(valor[campo])), motivo: CAMPOS_DO_MOTIVO.find((campo) => preenchido(valor[campo]))
      };
      conferirMotivoSemNif(pessoa, contexto, registrar);
      (noExterior(valor.endereco) ? conferirEnderecoNoExterior : conferirFaltaDoEndereco)(pessoa, contexto, registrar);
    });
  });
  conferirComercioExterior(nota, emitente === PRESTADOR, contexto, registrar);
}

function pessoasDoPapel(nota, { caminho, emitente }) {
  const pessoas = resolverCaminho(nota, caminho).filter(({ valor }) => grupoInformado(valor));
  return pessoas.length === 0 && emitente === PRESTADOR ? [{ valor: {}, caminho }] : pessoas;
}

function conferirMotivoSemNif({ valor, caminho, grupo, regras, semDocumento, nif, motivo }, contexto, registrar) {
  if (!regras.motivo || !motivo || !semDocumento || nif || comparavel(valor[motivo]) !== SEM_INFORMACAO_NA_ORIGEM) return;
  apontarRegra(contexto, registrar, {
    codigo: regras.motivo, chave: `${RAIZ_DA_DPS}${grupo}/cNaoNIF`, severidade: "erro", titulo: "Motivo da falta do NIF não aceito", campo: `${caminho}.${motivo}`
  });
}

function conferirFaltaDoEndereco(pessoa, contexto, registrar) {
  const { nome, grupo, caminho, regras, exigeEndereco } = pessoa;
  if (!exigeEndereco[contexto.leiaute]?.(pessoa)) return;
  apontarRegra(contexto, registrar, {
    codigo: regras.endereco, chave: `${RAIZ_DA_DPS}${grupo}/end/endExt`, severidade: "erro", titulo: `${nome} do exterior sem endereço no exterior`,
    campo: `${caminho}.endereco`, complemento: "Na API, o endereço fica no exterior quando codigoPais é diferente de BR ou codigoCidade é 9999999.",
    fonte: fonteDaDocumentacao(contexto)
  });
}

function conferirEnderecoNoExterior({ nome, grupo, caminho, endereco, regras, campoDoNif, nif, motivo }, contexto, registrar) {
  const chaveDaTag = (tag) => contexto.traduzir(`${RAIZ_DA_DPS}${grupo}/end/${tag}`);
  const campoDoEndereco = (campo) => `${caminho}.endereco.${campo}`;
  CAMPOS_DO_ENDERECO.filter(({ campo }) => !informado(endereco[campo])).forEach(({ campo, tag, exigido }) => {
    const { tag: nomeDaTag, ocorrencia } = contexto.porChave.get(chaveDaTag(tag));
    registrar(achado(exigido ? "erro" : "alerta", "Endereço no exterior incompleto", campoDoEndereco(campo),
      `No leiaute ${contexto.leiaute}, ${nomeDaTag} tem ocorrência ${ocorrencia} no endereço do exterior. A documentação da API ${exigido ? "também exige" : "não exige"} o campo.`,
      [exigido && fonteDaDocumentacao(contexto), fonteDoXsd(contexto, nomeDaTag)].filter(Boolean).join("; "), [chaveDaTag(tag)]));
  });
  if (String(endereco.cep ?? "").length > LIMITE_DO_CEP) {
    registrar(achado("erro", "Código postal do exterior acima do tamanho", campoDoEndereco("cep"),
      `A documentação da API aceita de 1 a ${LIMITE_DO_CEP} caracteres no código postal do exterior. O valor tem ${String(endereco.cep).length}.`,
      fonteDaDocumentacao(contexto), [chaveDaTag("endExt/cEndPost")]));
  }
  if (doBrasil(endereco.codigoPais) && regras.pais) {
    apontarRegra(contexto, registrar, {
      codigo: regras.pais, chave: `${RAIZ_DA_DPS}${grupo}/end/endExt/cPais`, severidade: "erro", titulo: "Endereço no exterior com o Brasil como país",
      campo: campoDoEndereco("codigoPais"), complemento: `Com codigoCidade ${endereco.codigoCidade}, o endereço fica no exterior, e codigoPais tem ${endereco.codigoPais}.`,
      fonte: fonteDaDocumentacao(contexto)
    });
  }
  if (!nif && !motivo && regras.identificacao) {
    apontarRegra(contexto, registrar, {
      codigo: regras.identificacao, chave: `${RAIZ_DA_DPS}${grupo}/NIF`, severidade: "erro", titulo: `${nome} com endereço no exterior e sem NIF`,
      campo: `${caminho}.${campoDoNif}`
    });
  }
}

function conferirComercioExterior(nota, doPrestador, contexto, registrar) {
  const enderecos = (doPrestador ? ["tomador", "intermediario"] : ["prestador"]).filter((papel) => noExterior(nota[papel]?.endereco));
  const cidade = nota.cidadePrestacao?.codigo;
  resolverCaminho(nota, "servico[]").filter(({ valor }) => valor && !informado(valor.infExterior)).forEach(({ valor: servico, caminho }) => {
    const tributacao = servico.iss?.tipoTributacao;
    const exportacao = doPrestador && codigoGravado(contexto, TRIB_ISSQN, tributacao) === EXPORTACAO;
    const motivos = [
      ...enderecos.map((papel) => `${papel}.endereco fica no exterior.`),
      exportacao && `Com iss.tipoTributacao = ${tributacao}, a lib grava tribISSQN = ${EXPORTACAO}.`
    ].filter(Boolean);
    const soPelaCidade = motivos.length === 0;
    if (soPelaCidade && !cidadeNoExterior(cidade)) return;
    apontarRegra(contexto, registrar, {
      codigo: doPrestador ? "E0330" : "E0331", chave: `${RAIZ_DA_DPS}serv/comExt`, severidade: soPelaCidade ? "alerta" : "erro",
      titulo: "Operação com o exterior sem o grupo infExterior", campo: `${caminho}.infExterior`,
      complemento: soPelaCidade
        ? `cidadePrestacao.codigo = ${cidade} indica prestação no exterior, mas nenhuma fonte confirma que a API preenche cPaisPrestacao com ele.` : motivos.join(" "),
      fonte: [(soPelaCidade || enderecos.length > 0) && fonteDaDocumentacao(contexto), exportacao && fonteDaConversao(contexto, TRIB_ISSQN)].filter(Boolean).join("; ")
    });
  });
}
