import https from "node:https";

export const DOMINIOS_LIBERADOS = [
  "adn.nfse.gov.br",
  "adn.producaorestrita.nfse.gov.br",
  "sefin.nfse.gov.br",
  "sefin.producaorestrita.nfse.gov.br"
];

export const CAMINHOS_LIBERADOS = {
  adn: [
    "/parametrizacao/{item}/convenio",
    "/parametrizacao/{item}/{codigoTributacao}/{competencia}/aliquota",
    "/parametrizacao/{item}/{inscricaoFederal}/{competencia}/beneficio",
    "/cnc/consulta/cad",
    "/danfse/{item}"
  ],
  sefin: [
    "/SefinNacional/nfse/{item}",
    "/SefinNacional/dps/{item}"
  ]
};

export const CONSULTAS_LIBERADAS = {
  "/cnc/consulta/cad": ["codMunicipio", "inscricaoFederal"]
};

export const TEMPO_LIMITE_MS = 30000;
const LIMITE_CORPO_BYTES = 64 * 1024;
const LIMITE_RESPOSTA_BYTES = 4 * 1024 * 1024;
const MAXIMO_CERTIFICADOS_NA_CADEIA = 10;
const VERSAO_MINIMA_TLS = "TLSv1.2";

const TRECHO_LIBERADO = /^[0-9A-Za-z._~-]{1,100}$/;
const VALOR_DE_CONSULTA_LIBERADO = /^[0-9A-Za-z./-]{1,100}$/;
const SITES_ACEITOS = ["same-origin", "none"];
const CORPO_EM_JSON = /^application\/json\s*(?:;|$)/i;

const LINHAS_BASE64 = "(?:[A-Za-z0-9+/=]{1,76}\\r?\\n)+";
const PEM_CHAVE = new RegExp(`^-----BEGIN ((?:RSA |EC )?)PRIVATE KEY-----\\r?\\n${LINHAS_BASE64}-----END \\1PRIVATE KEY-----(?:\\r?\\n)?$`);
const PEM_CADEIA = new RegExp(`^(?:-----BEGIN CERTIFICATE-----\\r?\\n${LINHAS_BASE64}-----END CERTIFICATE-----(?:\\r?\\n)?){1,${MAXIMO_CERTIFICADOS_NA_CADEIA}}$`);

const CABECALHOS_DO_REPASSE = {
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'; sandbox",
  "X-Content-Type-Options": "nosniff",
  "Cache-Control": "no-store",
  "Cross-Origin-Resource-Policy": "same-origin"
};

const TIPOS_QUE_O_NAVEGADOR_EXECUTA = /^\s*(?:text\/html|application\/xhtml\+xml|image\/svg\+xml)\s*(?:;|$)/i;

export function cabecalhosDaResposta(tipo = "") {
  return TIPOS_QUE_O_NAVEGADOR_EXECUTA.test(tipo)
    ? { ...CABECALHOS_DO_REPASSE, "Content-Disposition": "attachment" }
    : { ...CABECALHOS_DO_REPASSE };
}

function aplicarCabecalhos(resposta, tipo) {
  Object.entries(cabecalhosDaResposta(tipo)).forEach(([nome, valor]) => resposta.setHeader(nome, valor));
}

function erroComCodigo(mensagem, codigo) {
  const erro = new Error(mensagem);
  erro.code = codigo;
  return erro;
}

export function consultarNacional(endereco, certificado) {
  return new Promise((resolve, reject) => {
    let pedido = null;
    let prazo = null;
    let encerrado = false;
    const encerrar = (erro, retorno) => {
      if (encerrado) return;
      encerrado = true;
      clearTimeout(prazo);
      if (erro) {
        pedido?.destroy();
        reject(erro);
      } else {
        resolve(retorno);
      }
    };

    const opcoes = {
      method: "GET",
      minVersion: VERSAO_MINIMA_TLS,
      headers: { Accept: "application/json, application/xml, application/pdf, */*" }
    };
    if (certificado) {
      opcoes.key = certificado.chave;
      opcoes.cert = certificado.certificado;
      opcoes.agent = false;
    }
    pedido = https.request(endereco, opcoes, (resposta) => {
      const partes = [];
      let recebidos = 0;
      resposta.on("data", (parte) => {
        recebidos += parte.length;
        if (recebidos > LIMITE_RESPOSTA_BYTES) {
          encerrar(erroComCodigo(`Resposta do Nacional acima de ${LIMITE_RESPOSTA_BYTES / 1024 / 1024} MB`, "ERESPOSTAGRANDE"));
          return;
        }
        partes.push(parte);
      });
      resposta.on("end", () => encerrar(null, {
        status: resposta.statusCode,
        tipo: resposta.headers["content-type"] || "application/octet-stream",
        corpo: Buffer.concat(partes)
      }));
      resposta.on("error", encerrar);
    });
    prazo = setTimeout(() => encerrar(erroComCodigo(`Tempo limite de ${TEMPO_LIMITE_MS / 1000}s excedido`, "ETIMEDOUT")), TEMPO_LIMITE_MS);
    pedido.on("error", encerrar);
    pedido.end();
  });
}

export function dicaDoErro(erro, comCertificado) {
  const texto = `${erro?.code || ""} ${erro?.message || ""}`;
  if (/ERESPOSTAGRANDE/.test(texto)) return "O Nacional devolveu um arquivo maior do que o repasse consegue entregar.";
  if (/ETIMEDOUT/.test(texto)) return "O Nacional não respondeu dentro do tempo limite.";
  if (/ENOTFOUND|EAI_AGAIN/.test(texto)) return "O endereço do Nacional não foi encontrado.";
  if (/UNABLE_TO_GET_ISSUER|SELF_SIGNED_CERT|UNABLE_TO_VERIFY_LEAF|CERT_HAS_EXPIRED|CERT_NOT_YET_VALID/.test(texto)) {
    return "A conexão não reconheceu o certificado do servidor do Nacional.";
  }
  if (/KEY_VALUES_MISMATCH|bad decrypt|no start line|PEM|DECODER|ASN1/i.test(texto)) {
    return "A chave e o certificado enviados não formam um par válido. Carregue o certificado de novo.";
  }
  if (/ECONNRESET|socket hang up|ALERT|handshake|EPROTO|BAD_RECORD_MAC|DECRYPTION_FAILED/i.test(texto)) {
    return comCertificado
      ? "O servidor encerrou a conexão TLS mesmo com o certificado enviado. Confira se ele é ICP-Brasil e está dentro da validade."
      : "O servidor encerrou a conexão TLS sem certificado. As consultas do Nacional exigem certificado digital: carregue um certificado A1 na tela.";
  }
  return "";
}

export function problemaNoCertificado({ chave, certificado }) {
  if (!PEM_CHAVE.test(chave)) return "Chave privada fora do formato PEM esperado. Carregue o certificado de novo.";
  if (!PEM_CADEIA.test(certificado)) return "Cadeia de certificados fora do formato PEM esperado. Carregue o certificado de novo.";
  return "";
}

function tamanhoDoCorpo(bruto) {
  if (bruto === undefined || bruto === null) return 0;
  if (typeof bruto === "string" || Buffer.isBuffer(bruto)) return Buffer.byteLength(bruto);
  return Buffer.byteLength(JSON.stringify(bruto));
}

function interpretarCorpo(bruto) {
  if (typeof bruto === "string" || Buffer.isBuffer(bruto)) return JSON.parse(String(bruto) || "{}");
  return bruto ?? {};
}

function lerConsultaGet(requisicao) {
  const destino = requisicao.query?.url || new URL(requisicao.url, "http://local").searchParams.get("url") || "";
  if (typeof destino !== "string") return { status: 400, erro: "Informe uma única URL do Nacional", recusa: "url" };
  return { destino, certificado: null };
}

function lerConsultaPost(requisicao) {
  if (!CORPO_EM_JSON.test(requisicao.headers?.["content-type"] || "")) {
    return { status: 415, erro: "Envie o corpo em JSON, com Content-Type: application/json", recusa: "tipo" };
  }
  const corpoGrande = { status: 413, erro: `Corpo da requisição acima de ${LIMITE_CORPO_BYTES / 1024} KB`, recusa: "tamanho" };
  if (Number(requisicao.headers?.["content-length"]) > LIMITE_CORPO_BYTES) return corpoGrande;

  let corpo;
  try {
    const bruto = requisicao.body;
    if (tamanhoDoCorpo(bruto) > LIMITE_CORPO_BYTES) return corpoGrande;
    corpo = interpretarCorpo(bruto);
  } catch {
    return { status: 400, erro: "Corpo da requisição não é um JSON válido", recusa: "corpo" };
  }

  if (!corpo || typeof corpo !== "object" || Array.isArray(corpo)) return { status: 400, erro: "Corpo da requisição deve ser um objeto JSON", recusa: "corpo" };
  if (corpo.url !== undefined && typeof corpo.url !== "string") return { status: 400, erro: "Informe uma única URL do Nacional", recusa: "url" };
  if (!corpo.certificado) return { destino: corpo.url || "", certificado: null };

  const { chave, certificado } = corpo.certificado;
  if (typeof chave !== "string" || typeof certificado !== "string") {
    return { status: 400, erro: "Certificado incompleto: envie chave e certificado em PEM", recusa: "certificado" };
  }
  return { destino: corpo.url || "", certificado: { chave, certificado } };
}

function conferirOrigem(requisicao) {
  const site = requisicao.headers?.["sec-fetch-site"];
  if (site && !SITES_ACEITOS.includes(site)) return { status: 403, erro: "Pedido vindo de outro site não é aceito", recusa: "origem" };
  return null;
}

function lerConsulta(requisicao) {
  if (requisicao.method !== "GET" && requisicao.method !== "POST") return { status: 405, erro: "Este endpoint aceita GET ou POST", recusa: "metodo" };
  const origemRecusada = conferirOrigem(requisicao);
  if (origemRecusada) return origemRecusada;
  return requisicao.method === "GET" ? lerConsultaGet(requisicao) : lerConsultaPost(requisicao);
}

function trechosConferem(modelo, caminho) {
  const partesDoModelo = modelo.split("/");
  const partesDoCaminho = caminho.split("/");
  return partesDoModelo.length === partesDoCaminho.length && partesDoModelo.every((parte, indice) =>
    (/^\{\w+\}$/.test(parte) ? TRECHO_LIBERADO.test(partesDoCaminho[indice]) : parte === partesDoCaminho[indice]));
}

export function caminhoLiberado(endereco) {
  const servidor = endereco.hostname.split(".")[0];
  const modelo = (CAMINHOS_LIBERADOS[servidor] || []).find((caminho) => trechosConferem(caminho, endereco.pathname));
  if (!modelo) return false;
  const chaves = [...endereco.searchParams.keys()];
  const aceitas = CONSULTAS_LIBERADAS[modelo] || [];
  return new Set(chaves).size === chaves.length
    && [...endereco.searchParams].every(([chave, valor]) => aceitas.includes(chave) && VALOR_DE_CONSULTA_LIBERADO.test(valor));
}

function conferirDestino(destino) {
  if (!destino) return { status: 400, erro: "Informe a URL do Nacional", recusa: "url" };
  let endereco;
  try {
    endereco = new URL(destino);
  } catch {
    return { status: 400, erro: "URL inválida", recusa: "url" };
  }
  if (endereco.protocol !== "https:" || !DOMINIOS_LIBERADOS.includes(endereco.hostname)) {
    return { status: 403, erro: `Domínio não liberado: ${endereco.hostname}`, recusa: "dominio" };
  }
  if (endereco.port) return { status: 403, erro: `Porta não liberada: ${endereco.port}`, recusa: "porta" };
  if (endereco.username || endereco.password) return { status: 403, erro: "Endereço com usuário ou senha não é aceito", recusa: "credencial-na-url" };
  if (!caminhoLiberado(endereco)) {
    return { endereco, status: 403, erro: `Caminho ou parâmetros fora das consultas do painel: ${endereco.pathname}`, recusa: "caminho" };
  }
  return { endereco };
}

function recusar(resposta, { status, erro, recusa }) {
  if (status === 405) resposta.setHeader("Allow", "GET, POST");
  resposta.status(status).json({ erro });
  return { status, recusa };
}

export function rotaSemIdentificadores(caminho) {
  return caminho.split("/").map((trecho) => (/\d/.test(trecho) ? "{id}" : trecho)).join("/").slice(0, 200);
}

function registrarConsulta(resumo) {
  console.log(JSON.stringify({ evento: "repasse-nacional", horario: new Date().toISOString(), ...resumo }));
}

async function atender(requisicao, resposta) {
  const consulta = lerConsulta(requisicao);
  if (consulta.erro) return recusar(resposta, consulta);

  const alvo = conferirDestino(consulta.destino);
  const { certificado } = consulta;
  const destino = alvo.endereco
    ? { dominio: alvo.endereco.hostname, rota: rotaSemIdentificadores(alvo.endereco.pathname), certificado: Boolean(certificado) }
    : {};
  if (alvo.erro) return { ...destino, ...recusar(resposta, alvo) };

  const problema = certificado ? problemaNoCertificado(certificado) : "";
  if (problema) return { ...destino, ...recusar(resposta, { status: 400, erro: problema, recusa: "certificado" }) };

  try {
    const retorno = await consultarNacional(alvo.endereco.toString(), certificado);
    resposta.status(retorno.status);
    resposta.setHeader("Content-Type", retorno.tipo);
    aplicarCabecalhos(resposta, retorno.tipo);
    resposta.send(retorno.corpo);
    return { ...destino, status: retorno.status };
  } catch (erro) {
    resposta.status(502).json({
      erro: `Falha ao consultar o Nacional: ${erro.message}`,
      codigo: erro.code || "",
      dica: dicaDoErro(erro, Boolean(certificado)),
      certificadoEnviado: Boolean(certificado)
    });
    return { ...destino, status: 502, codigo: erro.code || "" };
  }
}

export default async function handler(requisicao, resposta) {
  const inicio = Date.now();
  aplicarCabecalhos(resposta);
  const resumo = await atender(requisicao, resposta);
  registrarConsulta({ metodo: requisicao.method, ...resumo, duracaoMs: Date.now() - inicio });
}
