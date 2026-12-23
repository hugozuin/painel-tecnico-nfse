import https from "node:https";
import tls from "node:tls";
import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";

const {
  default: handler, dicaDoErro, rotaSemIdentificadores, CAMINHOS_LIBERADOS, CONSULTAS_LIBERADAS, TEMPO_LIMITE_MS
} = await import("../api/proxy.js");
const registrosDoRepasse = [];
const escreverNoConsole = console.log;
console.log = (...partes) => (String(partes[0]).startsWith('{"evento":"repasse-nacional"') ? registrosDoRepasse.push(JSON.parse(partes[0])) : escreverNoConsole(...partes));
let chamadasAoRepasse = 0;

const pedidosAoNacional = [];
const opcoesAoNacional = [];
https.request = (endereco, opcoes) => {
  pedidosAoNacional.push(String(endereco));
  opcoesAoNacional.push(opcoes);
  const pedido = new EventEmitter();
  pedido.destroy = () => {};
  pedido.end = () => setImmediate(() => pedido.emit("error", Object.assign(new Error("Chamada ao Nacional fora do esperado no teste"), { code: "ETESTE" })));
  return pedido;
};

let falhas = 0;
const conferir = (titulo, condicao, extra = "") => {
  if (condicao) console.log(`  ok   ${titulo}`);
  else { console.log(`  FALHA ${titulo} ${extra}`); falhas++; }
};
const executarCom = async (funcao, requisicao) => {
  const registro = { cabecalhos: {} };
  const resposta = {
    status(codigo) { registro.status = codigo; return this; },
    json(corpo) { registro.corpo = corpo; return this; },
    send(corpo) { registro.corpo = corpo; return this; },
    setHeader(nome, valor) { registro.cabecalhos[nome] = valor; return this; }
  };
  const cabecalhosPadrao = requisicao.method === "POST" ? { "content-type": "application/json" } : {};
  const pedido = Object.defineProperties({ query: {} }, Object.getOwnPropertyDescriptors(requisicao));
  pedido.headers = { ...cabecalhosPadrao, ...requisicao.headers };
  await funcao(pedido, resposta);
  return registro;
};
const executar = (requisicao) => {
  chamadasAoRepasse++;
  return executarCom(handler, requisicao);
};
const pem = { chave: "-----BEGIN RSA PRIVATE KEY-----", certificado: "-----BEGIN CERTIFICATE-----" };
const chaveDeTeste = readFileSync("testes/certificados/servidor.key", "utf8");
const cadeiaDeTeste = readFileSync("testes/certificados/servidor.pem", "utf8");
const certificadoDeTeste = { chave: chaveDeTeste, certificado: cadeiaDeTeste };
const urlLiberada = "https://adn.nfse.gov.br/parametrizacao/4115200/convenio";
const consultar = (url, extra = {}) => executar({ method: "POST", body: { url, certificado: pem }, ...extra });

console.log("\n== controle de acesso do repasse ==");
conferir("recusa método diferente de POST", (await executar({ method: "PUT" })).status === 405);
const porGet = await executar({ method: "GET", query: { url: urlLiberada } });
conferir("recusa GET mesmo para consulta liberada, porque o GET não leva certificado", porGet.status === 405 && porGet.cabecalhos.Allow === "POST", `${porGet.status} ${porGet.cabecalhos.Allow}`);
conferir("POST com corpo que não é JSON", (await executar({ method: "POST", body: "{quebrado" })).status === 400);
conferir("POST sem url", (await executar({ method: "POST", body: {} })).status === 400);
conferir("POST com url inválida", (await consultar("nao-e-url")).status === 400);
conferir("POST para domínio fora da lista", (await consultar("https://exemplo-malicioso.com/x")).status === 403);
conferir("POST sem TLS", (await consultar("http://adn.nfse.gov.br/x")).status === 403);
conferir("POST para domínio parecido", (await consultar("https://adn.nfse.gov.br.invasor.com/x")).status === 403);
conferir("POST com certificado incompleto", (await executar({ method: "POST", body: { url: "https://adn.nfse.gov.br/x", certificado: { chave: 1 } } })).status === 400);
const fora = await consultar("https://exemplo-malicioso.com/x");
conferir("certificado nunca segue para domínio fora da lista", fora.status === 403);
const naoPermitido = await executar({ method: "DELETE" });
conferir("método recusado informa o aceito", naoPermitido.status === 405 && naoPermitido.cabecalhos.Allow === "POST");
conferir("POST para porta diferente da padrão", (await consultar("https://adn.nfse.gov.br:8443/x")).status === 403);
conferir("POST com usuário e senha na URL", (await consultar("https://usuario:segredo@adn.nfse.gov.br/x")).status === 403);
conferir("POST com usuário na URL", (await consultar("https://usuario@sefin.nfse.gov.br/x")).status === 403);
conferir("POST com corpo null em texto", (await executar({ method: "POST", body: "null" })).status === 400);
conferir("POST com corpo em lista", (await executar({ method: "POST", body: [] })).status === 400);
conferir("POST com url que não é texto", (await executar({ method: "POST", body: { url: ["https://adn.nfse.gov.br/x"] } })).status === 400);
const semCertificado = await executar({ method: "POST", body: { url: urlLiberada } });
conferir("consulta liberada sem certificado recebe 400 com orientação, antes de chamar o Nacional",
  semCertificado.status === 400 && /sem certificado/i.test(semCertificado.corpo?.erro) && /certificado A1/.test(semCertificado.corpo?.erro), `${semCertificado.status} ${JSON.stringify(semCertificado.corpo)}`);
const pemForaDoFormato = await consultar(urlLiberada);
conferir("consulta liberada com PEM fora do formato recebe 400", pemForaDoFormato.status === 400 && /formato PEM/.test(pemForaDoFormato.corpo?.erro), JSON.stringify(pemForaDoFormato.corpo));
conferir("nenhuma recusa chegou a chamar o Nacional", pedidosAoNacional.length === 0, pedidosAoNacional.join(", "));

console.log("\n== caminhos liberados: só as consultas do catálogo do Nacional ==");
const catalogoNacional = JSON.parse(readFileSync("definicoes/rotas-nacional.json", "utf8"));
const consultasPorAmbiente = catalogoNacional.ambientes.flatMap((ambiente) => catalogoNacional.rotas
  .flatMap((rota) => ambiente[rota.servidor].map(({ endereco }) => ({ ambiente, rota, endereco }))));
const caminhosDoCatalogo = consultasPorAmbiente.map(({ rota, endereco }) => `${endereco.slice("https://".length)}${rota.caminho}`).sort();
const caminhosDoRepasse = Object.entries(CAMINHOS_LIBERADOS).flatMap(([dominio, caminhos]) => caminhos.map((caminho) => `${dominio}${caminho}`)).sort();
conferir("lista do repasse igual aos domínios e caminhos do rotas-nacional.json", JSON.stringify(caminhosDoRepasse) === JSON.stringify(caminhosDoCatalogo),
  `repasse: ${caminhosDoRepasse.join(", ")} | catálogo: ${caminhosDoCatalogo.join(", ")}`);
const consultasDoCatalogo = Object.fromEntries(catalogoNacional.rotas
  .map((rota) => [rota.caminho, [...(rota.campos || []).map((campo) => campo.destino), rota.parametroItem || ""]
    .filter((destino) => destino.startsWith("consulta.")).map((destino) => destino.slice("consulta.".length)).sort()])
  .filter(([, chaves]) => chaves.length > 0));
conferir("parâmetros de consulta liberados iguais aos do catálogo",
  JSON.stringify(Object.fromEntries(Object.entries(CONSULTAS_LIBERADAS).map(([caminho, chaves]) => [caminho, [...chaves].sort()]))) === JSON.stringify(consultasDoCatalogo),
  JSON.stringify(consultasDoCatalogo));
const exemplosDoCatalogo = {
  item: "4115200", codigoTributacao: "06.04.01.002", competencia: "2026-01", inscricaoFederal: "12345678000195"
};
const urlDoCatalogo = (rota, endereco) => {
  const caminho = rota.caminho.replace(/\{(\w+)\}/g, (_, nome) => exemplosDoCatalogo[nome] ?? "33".repeat(25));
  const consulta = rota.parametroItem ? "?codMunicipio=4115200&inscricaoFederal=12.345.678%2F0001-95" : "";
  return `${endereco}${caminho}${consulta}`;
};
for (const { ambiente, rota, endereco } of consultasPorAmbiente) {
  const antes = pedidosAoNacional.length;
  const url = urlDoCatalogo(rota, endereco);
  const retorno = await executar({ method: "POST", body: { url, certificado: certificadoDeTeste } });
  conferir(`${rota.id} em ${ambiente.id} segue para ${endereco}`, retorno.status === 502 && pedidosAoNacional.length === antes + 1, `${url} ${retorno.status} ${JSON.stringify(retorno.corpo)}`);
}
const pedidosAntesDosCaminhos = pedidosAoNacional.length;
const caminhosRecusados = [
  ["caminho fora do catálogo no ADN", "https://adn.nfse.gov.br/contribuintes/DFe/0"],
  ["raiz do domínio", "https://adn.nfse.gov.br/"],
  ["caminho da Sefin no domínio do ADN", "https://adn.nfse.gov.br/SefinNacional/nfse/123"],
  ["ambiente 2 no domínio do ADN", "https://adn.nfse.gov.br/v2/nfse/123"],
  ["ambiente 2 na produção restrita, que não tem /v2", "https://sefin.producaorestrita.nfse.gov.br/v2/nfse/123"],
  ["consulta do ambiente 2 fora do catálogo", "https://sefin.nfse.gov.br/v2/nfse/123/eventos"],
  ["outra versão no lugar do /v2", "https://sefin.nfse.gov.br/v3/nfse/123"],
  ["DANFSe, que o Nacional desativou", "https://adn.nfse.gov.br/danfse/123"],
  ["caminho do ADN no domínio da Sefin", "https://sefin.nfse.gov.br/parametrizacao/4115200/convenio"],
  ["barra no fim depois de trecho fixo", "https://adn.nfse.gov.br/parametrizacao/4115200/convenio/"],
  ["barra no fim depois de trecho variável", "https://sefin.nfse.gov.br/SefinNacional/nfse/123/"],
  ["barra codificada no trecho do meio", "https://adn.nfse.gov.br/parametrizacao/123%2F..%2Fcnc/convenio"],
  ["barra codificada no último trecho", "https://sefin.nfse.gov.br/SefinNacional/nfse/123%2F..%2Fdps"],
  ["caractere fora da lista no trecho do meio", "https://adn.nfse.gov.br/parametrizacao/12%253/convenio"],
  ["caractere fora da lista no último trecho", "https://sefin.nfse.gov.br/SefinNacional/nfse/12%253"],
  ["trecho a mais", "https://adn.nfse.gov.br/parametrizacao/4115200/x/convenio"],
  ["maiúsculas trocadas no trecho fixo", "https://sefin.nfse.gov.br/sefinnacional/nfse/123"],
  ["consulta em rota que não usa parâmetros", "https://adn.nfse.gov.br/parametrizacao/4115200/convenio?formato=html"],
  ["parâmetro fora da lista no CNC", "https://adn.nfse.gov.br/cnc/consulta/cad?codMunicipio=4115200&pagina=2"],
  ["parâmetro repetido no CNC", "https://adn.nfse.gov.br/cnc/consulta/cad?codMunicipio=4115200&codMunicipio=3550308"],
  ["valor de parâmetro com caractere fora da lista", "https://adn.nfse.gov.br/cnc/consulta/cad?codMunicipio=4115200%26x%3D1"]
];
for (const [titulo, url] of caminhosRecusados) {
  const recusado = await consultar(url);
  conferir(`recusa ${titulo}`, recusado.status === 403 && /Caminho ou parâmetros/.test(recusado.corpo?.erro), `${recusado.status} ${JSON.stringify(recusado.corpo)}`);
}
conferir("caminho recusado nunca chama o Nacional nem confere o certificado", pedidosAoNacional.length === pedidosAntesDosCaminhos);
const pontosNormalizados = await executar({ method: "POST", body: { url: "https://adn.nfse.gov.br/parametrizacao/../cnc/consulta/cad", certificado: certificadoDeTeste } });
conferir("pontos do caminho são resolvidos antes da conferência, como o Node envia", pontosNormalizados.status === 502 && pedidosAoNacional.at(-1) === "https://adn.nfse.gov.br/cnc/consulta/cad", pedidosAoNacional.at(-1));

console.log("\n== pedidos de outros sites e corpo fora de JSON ==");
const pedidosAntesDaOrigem = pedidosAoNacional.length;
for (const site of ["cross-site", "same-site"]) {
  const deOutroSite = await executar({ method: "POST", headers: { "sec-fetch-site": site }, body: { url: urlLiberada, certificado: certificadoDeTeste } });
  conferir(`recusa pedido ${site}`, deOutroSite.status === 403 && /outro site/.test(deOutroSite.corpo?.erro), String(deOutroSite.status));
}
let corpoLidoNaOrigem = false;
await executar({ method: "POST", headers: { "sec-fetch-site": "cross-site" }, get body() { corpoLidoNaOrigem = true; return {}; } });
conferir("pedido de outro site é recusado sem ler o corpo", !corpoLidoNaOrigem);
const semTipo = await executar({ method: "POST", headers: { "content-type": "" }, body: JSON.stringify({ url: urlLiberada }) });
const comTexto = await executar({ method: "POST", headers: { "content-type": "text/plain;charset=UTF-8" }, body: JSON.stringify({ url: urlLiberada }) });
const comFormulario = await executar({ method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: "url=x" });
conferir("POST sem Content-Type JSON recebe 415", [semTipo, comTexto, comFormulario].every((retorno) => retorno.status === 415), [semTipo, comTexto, comFormulario].map((retorno) => retorno.status).join(", "));
conferir("nenhum pedido recusado por origem ou tipo chamou o Nacional", pedidosAoNacional.length === pedidosAntesDaOrigem);
for (const [titulo, cabecalhos] of [
  ["pedido da própria página (same-origin)", { "sec-fetch-site": "same-origin" }],
  ["endereço digitado no navegador (none)", { "sec-fetch-site": "none" }],
  ["cliente sem Fetch Metadata", {}],
  ["JSON com charset", { "content-type": "application/json; charset=utf-8" }]
]) {
  const antes = pedidosAoNacional.length;
  const aceito = await executar({ method: "POST", headers: cabecalhos, body: { url: urlLiberada, certificado: certificadoDeTeste } });
  conferir(`aceita ${titulo}`, aceito.status === 502 && pedidosAoNacional.length === antes + 1, String(aceito.status));
}

console.log("\n== conexão com o Nacional ==");
const opcoesDaConexao = opcoesAoNacional.at(-1) || {};
conferir("consulta ao Nacional sempre por GET, sem corpo", opcoesAoNacional.every((opcoes) => opcoes.method === "GET" && !("body" in opcoes)));
conferir("toda consulta ao Nacional leva o certificado, numa conexão só dela",
  opcoesAoNacional.length > 0 && opcoesAoNacional.every((opcoes) => opcoes.key === chaveDeTeste && opcoes.cert === cadeiaDeTeste && opcoes.agent === false), String(opcoesAoNacional.length));
conferir("TLS 1.2 ou superior exigido na conexão", opcoesAoNacional.every((opcoes) => opcoes.minVersion === "TLSv1.2"), opcoesDaConexao.minVersion);
const opcoesQueDesligamValidacao = ["rejectUnauthorized", "ca", "checkServerIdentity", "servername", "secureOptions", "ciphers"];
conferir("validação do certificado do servidor fica no padrão do Node",
  opcoesAoNacional.every((opcoes) => opcoesQueDesligamValidacao.every((nome) => !(nome in opcoes))));
const codigoDoRepasse = readFileSync("api/proxy.js", "utf8");
conferir("código do repasse não desliga a validação do TLS", !/rejectUnauthorized|NODE_TLS_REJECT_UNAUTHORIZED|checkServerIdentity/.test(codigoDoRepasse));
const configuracaoVercel = JSON.parse(readFileSync("vercel.json", "utf8"));
const duracaoDoRepasse = configuracaoVercel.functions?.["api/proxy.js"]?.maxDuration;
conferir("duração máxima do repasse acima do prazo interno e no limite de 60 s",
  Number.isInteger(duracaoDoRepasse) && duracaoDoRepasse > TEMPO_LIMITE_MS / 1000 && duracaoDoRepasse <= 60, String(duracaoDoRepasse));
conferir("duração máxima da saúde curta", configuracaoVercel.functions?.["api/saude.js"]?.maxDuration <= 10);

console.log("\n== log do repasse ==");
conferir("cada chamada ao repasse gera uma linha de log", registrosDoRepasse.length === chamadasAoRepasse, `${registrosDoRepasse.length} de ${chamadasAoRepasse}`);
conferir("recusa antes do destino registra método e status, sem domínio", registrosDoRepasse[0]?.metodo === "PUT" && registrosDoRepasse[0].status === 405 && !("dominio" in registrosDoRepasse[0]));
const motivosNoLog = new Set(registrosDoRepasse.map((registro) => registro.recusa).filter(Boolean));
const motivosEsperados = ["metodo", "url", "corpo", "certificado", "sem-certificado", "dominio", "porta", "credencial-na-url", "caminho", "origem", "tipo"];
conferir("toda recusa registra o motivo em código curto", motivosEsperados.every((motivo) => motivosNoLog.has(motivo)), [...motivosNoLog].join(", "));
const recusaSemCertificado = registrosDoRepasse.find((registro) => registro.recusa === "sem-certificado");
conferir("recusa sem certificado registra domínio, rota e certificado ausente",
  recusaSemCertificado?.status === 400 && recusaSemCertificado.dominio === "adn.nfse.gov.br" && recusaSemCertificado.certificado === false && !/\d/.test(recusaSemCertificado.rota), JSON.stringify(recusaSemCertificado));
const recusaDeCaminho = registrosDoRepasse.find((registro) => registro.recusa === "caminho");
conferir("recusa de caminho registra domínio e rota sem identificadores", recusaDeCaminho?.dominio && !/\d/.test(recusaDeCaminho.rota), JSON.stringify(recusaDeCaminho));
conferir("rota perde os trechos com número", rotaSemIdentificadores("/parametros_municipais/3504107/convenio") === "/parametros_municipais/{id}/convenio"
  && rotaSemIdentificadores("/SefinNacional/dps/DPS35503081234") === "/SefinNacional/dps/{id}" && rotaSemIdentificadores("/") === "/");
conferir("rota mostra o ambiente 2 no log e continua sem o identificador", rotaSemIdentificadores("/v2/nfse/3504107") === "/v2/nfse/{id}"
  && rotaSemIdentificadores("/v2/dps/V2") === "/v2/dps/{id}" && rotaSemIdentificadores("/v2026/nfse") === "/{id}/nfse");

console.log("\n== verificação de saúde ==");
const { default: responderSaude, VERSAO } = await import("../api/saude.js");
const saude = await executarCom(responderSaude, { method: "GET" });
const versaoDoPacote = JSON.parse(readFileSync("package.json", "utf8")).version;
conferir("GET /api/saude responde 200 com situação e versão", saude.status === 200 && saude.corpo.situacao === "ok" && saude.corpo.versao === versaoDoPacote, JSON.stringify(saude.corpo));
conferir("versão da saúde acompanha o package.json", VERSAO === versaoDoPacote, `${VERSAO} e ${versaoDoPacote}`);
conferir("saúde sai sem cache e com nosniff", saude.cabecalhos["Cache-Control"] === "no-store" && saude.cabecalhos["X-Content-Type-Options"] === "nosniff");
conferir("saúde sai com CSP sandbox, sem moldura e só para a própria origem",
  saude.cabecalhos["Content-Security-Policy"] === "default-src 'none'; frame-ancestors 'none'; sandbox"
  && saude.cabecalhos["Cross-Origin-Resource-Policy"] === "same-origin", JSON.stringify(saude.cabecalhos));
const saudePorPost = await executarCom(responderSaude, { method: "POST" });
conferir("saúde recusa outros métodos e informa os aceitos", saudePorPost.status === 405 && saudePorPost.cabecalhos.Allow === "GET, HEAD");

console.log("\n== dicas de erro ==");
conferir("tempo esgotado", dicaDoErro({ code: "ETIMEDOUT" }).includes("tempo limite"));
conferir("endereço não encontrado", dicaDoErro({ code: "ENOTFOUND" }).includes("não foi encontrado"));
conferir("cadeia do servidor", dicaDoErro({ code: "UNABLE_TO_GET_ISSUER_CERT_LOCALLY" }).includes("certificado do servidor"));
conferir("par de chave inválido", dicaDoErro({ code: "ERR_OSSL_X509_KEY_VALUES_MISMATCH" }).includes("par válido"));
const erroDeConexaoNoNacional = { code: "ERR_SSL_DECRYPTION_FAILED_OR_BAD_RECORD_MAC", message: "error:0A000119:SSL routines:tls_get_more_records:decryption failed or bad record mac" };
conferir("conexão encerrada pelo Nacional aponta o certificado enviado", dicaDoErro(erroDeConexaoNoNacional).includes("mesmo com o certificado enviado"));
const erroAoMontarTls = (opcoes) => {
  try {
    tls.createSecureContext(opcoes);
    return null;
  } catch (erro) {
    return erro;
  }
};
const erroDeChave = erroAoMontarTls({ key: "-----BEGIN RSA PRIVATE KEY-----\nAAAA\n-----END RSA PRIVATE KEY-----\n", cert: cadeiaDeTeste });
const erroDeCadeia = erroAoMontarTls({ key: chaveDeTeste, cert: "-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----\n" });
conferir("chave em PEM com conteúdo inválido explicada", Boolean(erroDeChave) && dicaDoErro(erroDeChave).includes("par válido"), erroDeChave?.message);
conferir("cadeia em PEM com conteúdo inválido explicada", Boolean(erroDeCadeia) && dicaDoErro(erroDeCadeia).includes("par válido"), erroDeCadeia?.message);
conferir("conexão recusada pelo Nacional aponta a validade do certificado", dicaDoErro({ code: "ECONNRESET" }).includes("ICP-Brasil"));

console.log(falhas === 0 ? "\nTeste do repasse passou." : `\n${falhas} teste(s) falharam.`);
process.exit(falhas === 0 ? 0 : 1);
