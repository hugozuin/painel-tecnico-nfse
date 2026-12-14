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

console.log("\n== controle de acesso do repasse ==");
conferir("recusa método diferente de GET e POST", (await executar({ method: "PUT" })).status === 405);
conferir("GET sem url", (await executar({ method: "GET" })).status === 400);
conferir("GET com url inválida", (await executar({ method: "GET", query: { url: "nao-e-url" } })).status === 400);
conferir("GET para domínio fora da lista", (await executar({ method: "GET", query: { url: "https://exemplo-malicioso.com/x" } })).status === 403);
conferir("GET sem TLS", (await executar({ method: "GET", query: { url: "http://adn.nfse.gov.br/x" } })).status === 403);
conferir("GET para domínio parecido", (await executar({ method: "GET", query: { url: "https://adn.nfse.gov.br.invasor.com/x" } })).status === 403);
conferir("POST com corpo que não é JSON", (await executar({ method: "POST", body: "{quebrado" })).status === 400);
conferir("POST sem url", (await executar({ method: "POST", body: {} })).status === 400);
conferir("POST com certificado incompleto", (await executar({ method: "POST", body: { url: "https://adn.nfse.gov.br/x", certificado: { chave: 1 } } })).status === 400);
const fora = await executar({ method: "POST", body: { url: "https://exemplo-malicioso.com/x", certificado: pem } });
conferir("certificado nunca segue para domínio fora da lista", fora.status === 403);
const naoPermitido = await executar({ method: "DELETE" });
conferir("método recusado informa os aceitos", naoPermitido.status === 405 && naoPermitido.cabecalhos.Allow === "GET, POST");
conferir("GET para porta diferente da padrão", (await executar({ method: "GET", query: { url: "https://adn.nfse.gov.br:8443/x" } })).status === 403);
conferir("GET com usuário e senha na URL", (await executar({ method: "GET", query: { url: "https://usuario:segredo@adn.nfse.gov.br/x" } })).status === 403);
conferir("POST com usuário na URL", (await executar({ method: "POST", body: { url: "https://usuario@sefin.nfse.gov.br/x", certificado: pem } })).status === 403);
conferir("GET com url repetida", (await executar({ method: "GET", query: { url: ["https://adn.nfse.gov.br/x", "https://adn.nfse.gov.br/y"] } })).status === 400);
conferir("POST com corpo null em texto", (await executar({ method: "POST", body: "null" })).status === 400);
conferir("POST com corpo em lista", (await executar({ method: "POST", body: [] })).status === 400);
conferir("POST com url que não é texto", (await executar({ method: "POST", body: { url: ["https://adn.nfse.gov.br/x"] } })).status === 400);
conferir("nenhuma recusa chegou a chamar o Nacional", pedidosAoNacional.length === 0, pedidosAoNacional.join(", "));

console.log("\n== caminhos liberados: só as consultas do catálogo do Nacional ==");
const catalogoNacional = JSON.parse(readFileSync("definicoes/rotas-nacional.json", "utf8"));
const caminhosDoCatalogo = catalogoNacional.rotas.map((rota) => `${rota.servidor} ${rota.caminho}`).sort();
const caminhosDoRepasse = Object.entries(CAMINHOS_LIBERADOS).flatMap(([servidor, caminhos]) => caminhos.map((caminho) => `${servidor} ${caminho}`)).sort();
conferir("lista do repasse igual aos caminhos do rotas-nacional.json", JSON.stringify(caminhosDoRepasse) === JSON.stringify(caminhosDoCatalogo),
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
const urlDoCatalogo = (rota, ambiente) => {
  const caminho = rota.caminho.replace(/\{(\w+)\}/g, (_, nome) => exemplosDoCatalogo[nome] ?? "33".repeat(25));
  const consulta = rota.parametroItem ? "?codMunicipio=4115200&inscricaoFederal=12.345.678%2F0001-95" : "";
  return `${ambiente[rota.servidor]}${caminho}${consulta}`;
};
for (const ambiente of catalogoNacional.ambientes) {
  for (const rota of catalogoNacional.rotas) {
    const antes = pedidosAoNacional.length;
    const endereco = urlDoCatalogo(rota, ambiente);
    const retorno = await executar({ method: "POST", body: { url: endereco } });
    conferir(`${rota.id} em ${ambiente.id} segue para o Nacional`, retorno.status === 502 && pedidosAoNacional.length === antes + 1, `${endereco} ${retorno.status} ${JSON.stringify(retorno.corpo)}`);
  }
}
const pedidosAntesDosCaminhos = pedidosAoNacional.length;
const caminhosRecusados = [
  ["caminho fora do catálogo no ADN", "https://adn.nfse.gov.br/contribuintes/DFe/0"],
  ["raiz do domínio", "https://adn.nfse.gov.br/"],
  ["caminho da Sefin no domínio do ADN", "https://adn.nfse.gov.br/SefinNacional/nfse/123"],
  ["caminho do ADN no domínio da Sefin", "https://sefin.nfse.gov.br/danfse/123"],
  ["barra no fim", "https://adn.nfse.gov.br/danfse/123/"],
  ["barra codificada dentro do trecho", "https://adn.nfse.gov.br/danfse/123%2F..%2Fcnc"],
  ["caractere fora da lista no trecho", "https://adn.nfse.gov.br/danfse/12%253"],
  ["trecho a mais", "https://adn.nfse.gov.br/parametrizacao/4115200/x/convenio"],
  ["maiúsculas trocadas no trecho fixo", "https://sefin.nfse.gov.br/sefinnacional/nfse/123"],
  ["consulta em rota que não usa parâmetros", "https://adn.nfse.gov.br/danfse/123?formato=html"],
  ["parâmetro fora da lista no CNC", "https://adn.nfse.gov.br/cnc/consulta/cad?codMunicipio=4115200&pagina=2"],
  ["parâmetro repetido no CNC", "https://adn.nfse.gov.br/cnc/consulta/cad?codMunicipio=4115200&codMunicipio=3550308"],
  ["valor de parâmetro com caractere fora da lista", "https://adn.nfse.gov.br/cnc/consulta/cad?codMunicipio=4115200%26x%3D1"]
];
for (const [titulo, url] of caminhosRecusados) {
  const recusado = await executar({ method: "POST", body: { url, certificado: pem } });
  conferir(`recusa ${titulo}`, recusado.status === 403 && /Caminho ou parâmetros/.test(recusado.corpo?.erro), `${recusado.status} ${JSON.stringify(recusado.corpo)}`);
}
conferir("caminho recusado nunca chama o Nacional nem confere o certificado", pedidosAoNacional.length === pedidosAntesDosCaminhos);
const pontosNormalizados = await executar({ method: "GET", query: { url: "https://adn.nfse.gov.br/danfse/../cnc/consulta/cad" } });
conferir("pontos do caminho são resolvidos antes da conferência, como o Node envia", pontosNormalizados.status === 502 && pedidosAoNacional.at(-1) === "https://adn.nfse.gov.br/cnc/consulta/cad", pedidosAoNacional.at(-1));

console.log("\n== pedidos de outros sites e corpo fora de JSON ==");
const pedidosAntesDaOrigem = pedidosAoNacional.length;
const urlLiberada = "https://adn.nfse.gov.br/parametrizacao/4115200/convenio";
for (const site of ["cross-site", "same-site"]) {
  const porGet = await executar({ method: "GET", headers: { "sec-fetch-site": site }, query: { url: urlLiberada } });
  const porPost = await executar({ method: "POST", headers: { "sec-fetch-site": site }, body: { url: urlLiberada } });
  conferir(`recusa pedido ${site} por GET e por POST`, porGet.status === 403 && porPost.status === 403 && /outro site/.test(porPost.corpo?.erro), `${porGet.status} ${porPost.status}`);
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
  const aceito = await executar({ method: "POST", headers: cabecalhos, body: { url: urlLiberada } });
  conferir(`aceita ${titulo}`, aceito.status === 502 && pedidosAoNacional.length === antes + 1, String(aceito.status));
}

console.log("\n== conexão com o Nacional ==");
const opcoesDaConexao = opcoesAoNacional.at(-1) || {};
conferir("consulta ao Nacional sempre por GET, sem corpo", opcoesAoNacional.every((opcoes) => opcoes.method === "GET" && !("body" in opcoes)));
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
const motivosEsperados = ["metodo", "url", "corpo", "certificado", "dominio", "porta", "credencial-na-url", "caminho", "origem", "tipo"];
conferir("toda recusa registra o motivo em código curto", motivosEsperados.every((motivo) => motivosNoLog.has(motivo)), [...motivosNoLog].join(", "));
const recusaDeCaminho = registrosDoRepasse.find((registro) => registro.recusa === "caminho");
conferir("recusa de caminho registra domínio e rota sem identificadores", recusaDeCaminho?.dominio && !/\d/.test(recusaDeCaminho.rota), JSON.stringify(recusaDeCaminho));
conferir("rota perde os trechos com número", rotaSemIdentificadores("/parametros_municipais/3504107/convenio") === "/parametros_municipais/{id}/convenio"
  && rotaSemIdentificadores("/danfse/NFS35503081234") === "/danfse/{id}" && rotaSemIdentificadores("/") === "/");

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
conferir("tempo esgotado", dicaDoErro({ code: "ETIMEDOUT" }, false).includes("tempo limite"));
conferir("endereço não encontrado", dicaDoErro({ code: "ENOTFOUND" }, false).includes("não foi encontrado"));
conferir("cadeia do servidor", dicaDoErro({ code: "UNABLE_TO_GET_ISSUER_CERT_LOCALLY" }, false).includes("certificado do servidor"));
conferir("par de chave inválido", dicaDoErro({ code: "ERR_OSSL_X509_KEY_VALUES_MISMATCH" }, true).includes("par válido"));
const erroSemCertificadoNoNacional = { code: "ERR_SSL_DECRYPTION_FAILED_OR_BAD_RECORD_MAC", message: "error:0A000119:SSL routines:tls_get_more_records:decryption failed or bad record mac" };
conferir("conexão encerrada pelo Nacional sem certificado pede o A1", dicaDoErro(erroSemCertificadoNoNacional, false).includes("carregue um certificado A1"));
conferir("mesma queda com certificado enviado aponta o certificado", dicaDoErro(erroSemCertificadoNoNacional, true).includes("mesmo com o certificado enviado"));
const erroAoMontarTls = (opcoes) => {
  try {
    tls.createSecureContext(opcoes);
    return null;
  } catch (erro) {
    return erro;
  }
};
const chaveDeTeste = readFileSync("testes/certificados/servidor.key", "utf8");
const cadeiaDeTeste = readFileSync("testes/certificados/servidor.pem", "utf8");
const erroDeChave = erroAoMontarTls({ key: "-----BEGIN RSA PRIVATE KEY-----\nAAAA\n-----END RSA PRIVATE KEY-----\n", cert: cadeiaDeTeste });
const erroDeCadeia = erroAoMontarTls({ key: chaveDeTeste, cert: "-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----\n" });
conferir("chave em PEM com conteúdo inválido explicada", Boolean(erroDeChave) && dicaDoErro(erroDeChave, true).includes("par válido"), erroDeChave?.message);
conferir("cadeia em PEM com conteúdo inválido explicada", Boolean(erroDeCadeia) && dicaDoErro(erroDeCadeia, true).includes("par válido"), erroDeCadeia?.message);
conferir("conexão recusada sem certificado", dicaDoErro({ code: "ECONNRESET" }, false).includes("carregue um certificado A1"));
conferir("conexão recusada com certificado", dicaDoErro({ code: "ECONNRESET" }, true).includes("ICP-Brasil"));

console.log(falhas === 0 ? "\nTeste do repasse passou." : `\n${falhas} teste(s) falharam.`);
process.exit(falhas === 0 ? 0 : 1);
