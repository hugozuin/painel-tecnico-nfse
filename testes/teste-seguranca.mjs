import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { EventEmitter } from "node:events";
import https from "node:https";
import path from "node:path";
import { JSDOM } from "jsdom";

let falhas = 0;
const conferir = (titulo, condicao, extra = "") => {
  if (condicao) console.log(`  ok   ${titulo}`);
  else { console.log(`  FALHA ${titulo} ${extra}`); falhas++; }
};

const listarArquivos = (pasta, extensoes) => readdirSync(pasta).flatMap((nome) => {
  const caminho = path.join(pasta, nome).replaceAll("\\", "/");
  if (statSync(caminho).isDirectory()) return listarArquivos(caminho, extensoes);
  return extensoes.some((extensao) => caminho.endsWith(extensao)) ? [caminho] : [];
});

const procurar = (arquivos, padrao) => arquivos.flatMap((arquivo) =>
  readFileSync(arquivo, "utf8").split("\n").flatMap((linha, indice) =>
    padrao.test(linha) ? [`${arquivo}:${indice + 1}`] : []));

const codigoDoSite = [...listarArquivos("js", [".js"]), ...listarArquivos("api", [".js"])];

console.log("\n== DOM: nada de marcação montada por texto ==");
const SINKS_PROIBIDOS = {
  innerHTML: /\binnerHTML\b/,
  outerHTML: /\bouterHTML\b/,
  insertAdjacentHTML: /\binsertAdjacentHTML\b/,
  "document.write": /\bdocument\.write(?:ln)?\s*\(/,
  eval: /\beval\b/,
  "new Function": /\bFunction\b/,
  "setTimeout ou setInterval com texto": /\bset(?:Timeout|Interval)\s*\(\s*["'`]/,
  "setAttribute de estilo ou evento": /\bsetAttribute\s*\(\s*["'`](?:style|on\w+)["'`]/i,
  "javascript:": /javascript:/i,
  srcdoc: /\bsrcdoc\b/,
  createContextualFragment: /\bcreateContextualFragment\b/
};
const exemplosProibidos = {
  innerHTML: 'caixa.innerHTML = valor;',
  outerHTML: "const x = no.outerHTML;",
  insertAdjacentHTML: 'no.insertAdjacentHTML("beforeend", x);',
  "document.write": "document.write(x);",
  eval: "globalThis.eval(x);",
  "new Function": 'const f = new window.Function("return 1");',
  "setTimeout ou setInterval com texto": 'setTimeout("alerta()", 10);',
  "setAttribute de estilo ou evento": 'no.setAttribute("onclick", x);',
  "javascript:": 'link.href = "javascript:void(0)";',
  srcdoc: "quadro.srcdoc = x;",
  createContextualFragment: "faixa.createContextualFragment(x);"
};
conferir("cada padrão proibido reconhece o próprio exemplo",
  Object.entries(SINKS_PROIBIDOS).every(([nome, padrao]) => padrao.test(exemplosProibidos[nome])));
conferir("padrões não confundem uso legítimo",
  !Object.values(SINKS_PROIBIDOS).some((padrao) => padrao.test('alvo.textContent = valor; setTimeout(() => acao(), 10); no.setAttribute("aria-label", x);')));
for (const [nome, padrao] of Object.entries(SINKS_PROIBIDOS)) {
  const ocorrencias = procurar(codigoDoSite, padrao);
  conferir(`sem ${nome} em js/ e api/`, ocorrencias.length === 0, ocorrencias.join(", "));
}

console.log("\n== integridade do forge ==");
const SHA256_FORGE = "e64fd9dd00bb88575756b497d7426019e4eb4a9c20422f7ea122c09466b31ab8";
const domCertificado = new JSDOM('<!DOCTYPE html><div id="tela"></div>', { url: "https://painel.local/" });
global.window = domCertificado.window;
global.document = domCertificado.window.document;
const { BIBLIOTECA_FORGE, montarCartaoCertificado } = await import("../js/certificado.js");
const versaoForgeDosTestes = JSON.parse(readFileSync("testes/package.json", "utf8")).devDependencies["node-forge"];
conferir("forge existe no caminho que a tela carrega", existsSync(BIBLIOTECA_FORGE.endereco), BIBLIOTECA_FORGE.endereco);
conferir("nenhuma cópia sem versão no nome", !existsSync("assets/vendor/forge.min.js"));
conferir("nome do arquivo traz a versão do node-forge dos testes", BIBLIOTECA_FORGE.endereco.endsWith(`forge-${versaoForgeDosTestes}.min.js`), versaoForgeDosTestes);
const FORGE_SEM_AVISOS_CONHECIDOS = "1.4.4";
const compararVersoes = (a, b) => {
  const partesA = a.split(".").map(Number);
  const partesB = b.split(".").map(Number);
  for (let indice = 0; indice < 3; indice++) if (partesA[indice] !== partesB[indice]) return partesA[indice] - partesB[indice];
  return 0;
};
conferir(`forge na ${FORGE_SEM_AVISOS_CONHECIDOS} ou superior (avisos de segurança até a 1.4.3 corrigidos)`,
  compararVersoes(versaoForgeDosTestes, FORGE_SEM_AVISOS_CONHECIDOS) >= 0, versaoForgeDosTestes);
const licencaForge = `assets/vendor/forge-${versaoForgeDosTestes}-LICENSE.txt`;
conferir("licença do forge ao lado do arquivo, com a mesma versão no nome", existsSync(licencaForge), licencaForge);
const licencaForgeDoNpm = "testes/node_modules/node-forge/LICENSE";
if (existsSync(licencaForge) && existsSync(licencaForgeDoNpm)) {
  conferir("licença do forge igual à distribuída no npm", Buffer.compare(readFileSync(licencaForge), readFileSync(licencaForgeDoNpm)) === 0);
}
const versoesNaPasta = readdirSync("assets/vendor").filter((nome) => /^forge-/.test(nome));
conferir("só uma versão do forge em assets/vendor", versoesNaPasta.every((nome) => nome.startsWith(`forge-${versaoForgeDosTestes}`)), versoesNaPasta.join(", "));
const bytesForge = existsSync(BIBLIOTECA_FORGE.endereco) ? readFileSync(BIBLIOTECA_FORGE.endereco) : Buffer.alloc(0);
conferir("SHA-256 do forge igual ao registrado", createHash("sha256").update(bytesForge).digest("hex") === SHA256_FORGE);
conferir("SRI do carregamento igual ao do arquivo", `sha384-${createHash("sha384").update(bytesForge).digest("base64")}` === BIBLIOTECA_FORGE.integridade);
const forgeDoNpm = "testes/node_modules/node-forge/dist/forge.min.js";
if (existsSync(forgeDoNpm)) {
  conferir("idêntico ao forge.min.js distribuído no npm", Buffer.compare(bytesForge, readFileSync(forgeDoNpm)) === 0);
}
const telaCertificado = document.getElementById("tela");
montarCartaoCertificado(telaCertificado);
Object.defineProperty(telaCertificado.querySelector('input[type="file"]'), "files", {
  value: [new domCertificado.window.File(["pfx"], "certificado.pfx")]
});
const integridadeNaInsercao = [];
const anexarNoCabecalho = document.head.appendChild.bind(document.head);
document.head.appendChild = (no) => {
  integridadeNaInsercao.push(no.integrity);
  return anexarNoCabecalho(no);
};
[...telaCertificado.querySelectorAll("button")].find((botao) => botao.textContent === "Carregar certificado").click();
await new Promise((pronto) => setTimeout(pronto, 20));
const scriptForge = document.head.querySelector("script");
conferir("tela carrega o forge pelo caminho versionado", scriptForge?.getAttribute("src") === BIBLIOTECA_FORGE.endereco, scriptForge?.getAttribute("src"));
conferir("tela exige a integridade (SRI) do forge antes de inserir o script",
  integridadeNaInsercao.length === 1 && integridadeNaInsercao[0] === BIBLIOTECA_FORGE.integridade, JSON.stringify(integridadeNaInsercao));

console.log("\n== mensagens da API no log da sessão ==");
const mensagensDaApiNoLog = codigoDoSite.flatMap((arquivo) => readFileSync(arquivo, "utf8").split("\n").flatMap((linha, indice) => {
  if (!/\bregistrarLog\s*\(/.test(linha)) return [];
  const citacoes = (linha.match(/\bresposta\??\.mensagem\b/g) || []).length;
  const mascaradas = (linha.match(/\bmascararDadosPessoais\(resposta\??\.mensagem\)/g) || []).length;
  return citacoes > mascaradas ? [`${arquivo}:${indice + 1}`] : [];
}));
conferir("toda mensagem da API registrada no log passa por mascararDadosPessoais (CPF e e-mail)", mensagensDaApiNoLog.length === 0,
  mensagensDaApiNoLog.join(", "));
const linhasComMensagemDaApi = codigoDoSite.flatMap((arquivo) => readFileSync(arquivo, "utf8").split("\n")
  .filter((linha) => /\bregistrarLog\s*\(/.test(linha) && /mascararDadosPessoais\(resposta\.mensagem\)/.test(linha)));
conferir("controle: a conferência encontra as linhas do Resolve e dos eventos que registram a mensagem da API", linhasComMensagemDaApi.length === 3,
  String(linhasComMensagemDaApi.length));
const logsDoTitular = readFileSync("js/certificado.js", "utf8").split("\n").filter((linha) => /\bregistrarLog\s*\(/.test(linha) && /\btitular\b/.test(linha));
conferir("o titular do certificado só vai para o log por titularParaLog, que mascara o CPF do e-CPF",
  logsDoTitular.length === 1 && logsDoTitular.every((linha) => linha.includes("${titularParaLog(carregado.titular)}")), logsDoTitular.join(" | "));

console.log("\n== CSV sem fórmula (OWASP, CSV Injection) ==");
const { montarCsv, textoSeguroParaPlanilha } = await import("../js/shared.js");
const iniciosDeFormula = ["=1+1", "+1+1", "-1+1", "@SOMA(1)", "\t=1", "\r=1", "＝1+1", "＋1", "－1", "＠SOMA(1)"];
conferir("todo início de fórmula ganha apóstrofo", iniciosDeFormula.every((valor) => textoSeguroParaPlanilha(valor) === `'${valor}`),
  iniciosDeFormula.filter((valor) => textoSeguroParaPlanilha(valor) !== `'${valor}`).map((valor) => JSON.stringify(valor)).join(", "));
conferir("texto comum, vazio e número (inclusive negativo) ficam como estão",
  textoSeguroParaPlanilha("Nota rejeitada: 1+1") === "Nota rejeitada: 1+1" && textoSeguroParaPlanilha("") === ""
  && textoSeguroParaPlanilha(null) === "" && textoSeguroParaPlanilha(-5) === "-5" && textoSeguroParaPlanilha(200) === "200");
conferir("CSV montado com apóstrofo antes da fórmula e aspas escapadas",
  montarCsv(["Item", "Mensagem"], [["N1", '=HIPERLINK("x")']]) === '﻿"Item";"Mensagem"\n"N1";"\'=HIPERLINK(""x"")"');

console.log("\n== API Key só para a API PlugNotas ==");
const { requisitar, ORIGEM_PLUGNOTAS } = await import("../js/plugnotas.js");
const enviados = [];
global.fetch = async (url, opcoes = {}) => {
  enviados.push({ url: String(url), chave: opcoes.headers?.["x-api-key"] ?? null });
  return { ok: true, status: 200, headers: { get: () => null }, text: async () => '{"message":"ok"}' };
};
const pedirComChave = async (url) => {
  enviados.length = 0;
  return requisitar({ url, apiKey: "chave-de-teste" });
};
for (const url of [`${ORIGEM_PLUGNOTAS}/nfse/consultar/X1`, "https://API.PLUGNOTAS.COM.BR:443/nfse/X1"]) {
  const resposta = await pedirComChave(url);
  conferir(`chave segue para ${url}`, resposta.ok && enviados.length === 1 && enviados[0].chave === "chave-de-teste");
}
const destinosRecusados = [
  "https://exemplo.invalid/nfse/X1",
  "https://api.plugnotas.com.br.exemplo.invalid/nfse/X1",
  "https://api.plugnotas.com.br@exemplo.invalid/nfse/X1",
  "http://api.plugnotas.com.br/nfse/X1",
  "https://api.plugnotas.com.br:8443/nfse/X1",
  "//exemplo.invalid/nfse/X1",
  "api/proxy?url=https%3A%2F%2Fadn.nfse.gov.br%2Fx"
];
for (const [contexto, localizacao] of [["sem location", undefined], ["na página", domCertificado.window.location]]) {
  global.location = localizacao;
  for (const url of destinosRecusados) {
    const resposta = await pedirComChave(url);
    conferir(`recusa ${url} com chave (${contexto})`, enviados.length === 0 && resposta.falhaLocal && resposta.recusada && !resposta.ok, JSON.stringify(enviados));
  }
}
enviados.length = 0;
const semChave = await requisitar({ url: "api/proxy?url=x" });
conferir("repasse sem chave segue normalmente", semChave.ok && enviados.length === 1 && enviados[0].chave === null);
delete global.location;

console.log("\n== cabeçalhos das respostas do repasse ==");
const { default: repasse, cabecalhosDaResposta } = await import("../api/proxy.js");
const registrosDoRepasse = [];
const escreverNoConsole = console.log;
console.log = (...partes) => (String(partes[0]).startsWith('{"evento":"repasse-nacional"') ? registrosDoRepasse.push(partes[0]) : escreverNoConsole(...partes));
const chamarRepasse = async (requisicao) => {
  const registro = { cabecalhos: {} };
  const resposta = {
    status(codigo) { registro.status = codigo; return this; },
    json(corpo) { registro.corpo = corpo; return this; },
    send(corpo) { registro.corpo = corpo; return this; },
    setHeader(nome, valor) { registro.cabecalhos[nome] = valor; return this; }
  };
  const pedido = Object.defineProperties({ query: {} }, Object.getOwnPropertyDescriptors(requisicao));
  pedido.headers = { ...(requisicao.method === "POST" ? { "content-type": "application/json" } : {}), ...requisicao.headers };
  await repasse(pedido, resposta);
  return registro;
};
const protegeResposta = (cabecalhos) =>
  cabecalhos["Content-Security-Policy"] === "default-src 'none'; frame-ancestors 'none'; sandbox"
  && cabecalhos["X-Content-Type-Options"] === "nosniff"
  && cabecalhos["Cache-Control"] === "no-store"
  && cabecalhos["Cross-Origin-Resource-Policy"] === "same-origin";
const consultaLiberada = "https://adn.nfse.gov.br/parametrizacao/4115200/convenio";
const certificadoDoServidorDeTeste = {
  chave: readFileSync("testes/certificados/servidor.key", "utf8"),
  certificado: readFileSync("testes/certificados/servidor.pem", "utf8")
};
const consultarComCertificado = (url) => chamarRepasse({ method: "POST", body: { url, certificado: certificadoDoServidorDeTeste } });
const respostasDeErro = {
  "405": await chamarRepasse({ method: "GET", query: { url: consultaLiberada } }),
  "400": await chamarRepasse({ method: "POST", body: { url: consultaLiberada } }),
  "403": await consultarComCertificado("https://exemplo.invalid/x"),
  "415": await chamarRepasse({ method: "POST", headers: { "content-type": "text/plain" }, body: "{}" })
};
for (const [codigo, registro] of Object.entries(respostasDeErro)) {
  conferir(`resposta ${codigo} do repasse sai com CSP sandbox, nosniff, no-store e CORP`, registro.status === Number(codigo) && protegeResposta(registro.cabecalhos), JSON.stringify(registro.cabecalhos));
}
const requestOriginal = https.request;
const simularNacional = ({ status = 200, tipo, partes }) => {
  const pedidosAoNacional = [];
  https.request = (endereco, opcoes, aoResponder) => {
    const pedido = new EventEmitter();
    pedidosAoNacional.push({ endereco: String(endereco), opcoes });
    pedido.destroy = () => { pedido.destruido = true; };
    pedido.end = () => setImmediate(() => {
      const resposta = new EventEmitter();
      resposta.statusCode = status;
      resposta.headers = { "content-type": tipo };
      aoResponder(resposta);
      for (const parte of partes) {
        if (pedido.destruido) return;
        resposta.emit("data", parte);
      }
      resposta.emit("end");
    });
    return pedido;
  };
  return pedidosAoNacional;
};
simularNacional({ tipo: "text/html; charset=utf-8", partes: [Buffer.from("<p>pagina</p>")] });
const sucessoHtml = await consultarComCertificado(consultaLiberada);
conferir("resposta HTML do Nacional sai protegida e como download",
  sucessoHtml.status === 200 && protegeResposta(sucessoHtml.cabecalhos) && sucessoHtml.cabecalhos["Content-Disposition"] === "attachment" && sucessoHtml.cabecalhos["Content-Type"] === "text/html; charset=utf-8",
  JSON.stringify(sucessoHtml.cabecalhos));
simularNacional({ tipo: "application/json", partes: [Buffer.from('{"ok":true}')] });
const sucessoJson = await consultarComCertificado(consultaLiberada);
conferir("resposta JSON do Nacional sai protegida e sem download forçado",
  sucessoJson.status === 200 && protegeResposta(sucessoJson.cabecalhos) && !sucessoJson.cabecalhos["Content-Disposition"] && String(sucessoJson.corpo) === '{"ok":true}');
const pedidosPorta443 = simularNacional({ tipo: "application/json", partes: [Buffer.from("{}")] });
const porta443 = await consultarComCertificado("https://adn.nfse.gov.br:443/parametrizacao/4115200/convenio");
conferir("porta 443 explícita em domínio liberado segue para o Nacional",
  porta443.status === 200 && pedidosPorta443.length === 1 && pedidosPorta443[0].endereco === consultaLiberada, JSON.stringify(porta443.corpo));
for (const tipo of ["text/html", "TEXT/HTML; charset=utf-8", "application/xhtml+xml", "image/svg+xml"]) {
  const cabecalhos = cabecalhosDaResposta(tipo);
  conferir(`${tipo} do Nacional vira download`, cabecalhos["Content-Disposition"] === "attachment" && protegeResposta(cabecalhos));
}
for (const tipo of ["application/json", "application/pdf", "application/xml", "text/plain", "text/htmlx", ""]) {
  const cabecalhos = cabecalhosDaResposta(tipo);
  conferir(`${tipo || "tipo vazio"} segue sem download forçado e protegido`, !cabecalhos["Content-Disposition"] && protegeResposta(cabecalhos));
}

console.log("\n== entrada do repasse: tamanho e certificado ==");
const { problemaNoCertificado } = await import("../api/proxy.js");
const { lerCertificado } = await import("../js/certificado.js");
const forge = (await import("node-forge")).default;
const LIMITE_CORPO = 64 * 1024;
const destinoLiberado = "https://adn.nfse.gov.br/cnc/consulta/cad";
let corpoLido = false;
const porCabecalho = await chamarRepasse({
  method: "POST",
  headers: { "content-length": String(LIMITE_CORPO + 1) },
  get body() { corpoLido = true; return {}; }
});
conferir("413 pelo content-length, sem ler o corpo", porCabecalho.status === 413 && !corpoLido && protegeResposta(porCabecalho.cabecalhos), JSON.stringify(porCabecalho));
conferir("413 por corpo em texto acima de 64 KB sem content-length",
  (await chamarRepasse({ method: "POST", body: JSON.stringify({ url: destinoLiberado, sobra: "x".repeat(LIMITE_CORPO) }) })).status === 413);
conferir("413 por corpo já interpretado acima de 64 KB",
  (await chamarRepasse({ method: "POST", body: { url: destinoLiberado, sobra: "x".repeat(LIMITE_CORPO) } })).status === 413);

const certificadosDeTeste = ["cliente-legado.pfx", "cliente-moderno.pfx"].map((arquivo) =>
  lerCertificado(readFileSync(`testes/certificados/${arquivo}`), "senha123", forge));
const pemDeArquivo = (arquivo) => readFileSync(`testes/certificados/${arquivo}`, "utf8");
for (const [indice, lido] of certificadosDeTeste.entries()) {
  const corpo = JSON.stringify({ url: destinoLiberado, certificado: { chave: lido.chave, certificado: lido.certificado } });
  conferir(`PEM gerado pela tela é aceito (PFX ${indice + 1}, ${Buffer.byteLength(corpo)} bytes)`, problemaNoCertificado(lido) === "" && Buffer.byteLength(corpo) < LIMITE_CORPO / 8);
}
const [legado] = certificadosDeTeste;
const cadeiaComFimLf = legado.certificado.replaceAll("\r\n", "\n");
const casosDePem = [
  ["chave e cadeia com fim de linha LF", { chave: legado.chave.replaceAll("\r\n", "\n"), certificado: cadeiaComFimLf }, true],
  ["chave PKCS#8 (PRIVATE KEY)", { chave: pemDeArquivo("servidor.key"), certificado: pemDeArquivo("servidor.pem") + pemDeArquivo("ca.pem") }, true],
  ["chave EC PRIVATE KEY", { chave: legado.chave.replaceAll("RSA PRIVATE KEY", "EC PRIVATE KEY"), certificado: cadeiaComFimLf }, true],
  ["chave cifrada (ENCRYPTED PRIVATE KEY)", { chave: legado.chave.replaceAll("RSA PRIVATE KEY", "ENCRYPTED PRIVATE KEY"), certificado: cadeiaComFimLf }, false],
  ["chave com Proc-Type cifrado", { chave: legado.chave.replace("-----\r\n", "-----\r\nProc-Type: 4,ENCRYPTED\r\n"), certificado: cadeiaComFimLf }, false],
  ["marcadores BEGIN e END diferentes", { chave: legado.chave.replace("END RSA PRIVATE KEY", "END PRIVATE KEY"), certificado: cadeiaComFimLf }, false],
  ["texto antes da chave", { chave: `extra\n${legado.chave}`, certificado: cadeiaComFimLf }, false],
  ["só o cabeçalho da chave", { chave: "-----BEGIN RSA PRIVATE KEY-----", certificado: cadeiaComFimLf }, false],
  ["cadeia vazia", { chave: legado.chave, certificado: "" }, false],
  ["chave dentro da cadeia", { chave: legado.chave, certificado: cadeiaComFimLf + legado.chave }, false],
  ["texto depois da cadeia", { chave: legado.chave, certificado: `${cadeiaComFimLf}fim` }, false],
  ["cadeia com 11 certificados", { chave: legado.chave, certificado: pemDeArquivo("ca.pem").repeat(11) }, false]
];
for (const [titulo, certificado, aceito] of casosDePem) {
  const problema = problemaNoCertificado(certificado);
  conferir(`${aceito ? "aceita" : "recusa"} ${titulo}`, aceito ? problema === "" : problema !== "", problema);
}
const inicioPatologico = performance.now();
problemaNoCertificado({ chave: `-----BEGIN RSA PRIVATE KEY-----\n${"A".repeat(LIMITE_CORPO)}`, certificado: "" });
problemaNoCertificado({ chave: legado.chave, certificado: `-----BEGIN CERTIFICATE-----\n${"A\n".repeat(LIMITE_CORPO / 2)}` });
conferir("validação de PEM rápida mesmo com 64 KB malformados", performance.now() - inicioPatologico < 50, `${Math.round(performance.now() - inicioPatologico)} ms`);

const pedidosPemInvalido = simularNacional({ tipo: "application/json", partes: [Buffer.from("{}")] });
const pemInvalido = await chamarRepasse({ method: "POST", body: { url: destinoLiberado, certificado: { chave: "-----BEGIN RSA PRIVATE KEY-----", certificado: "x" } } });
conferir("PEM inválido recusado com 400 antes de chamar o Nacional", pemInvalido.status === 400 && pedidosPemInvalido.length === 0, JSON.stringify(pemInvalido.corpo));
const pedidosPemValido = simularNacional({ tipo: "application/json", partes: [Buffer.from('{"contribuinte":{}}')] });
const pemValido = await chamarRepasse({ method: "POST", body: { url: destinoLiberado, certificado: { chave: legado.chave, certificado: legado.certificado } } });
conferir("PEM válido segue para o Nacional na conexão TLS",
  pemValido.status === 200 && pedidosPemValido.length === 1 && pedidosPemValido[0].opcoes.key === legado.chave && pedidosPemValido[0].opcoes.cert === legado.certificado);
conferir("conexão com certificado não entra no pool de conexões reaproveitadas", pedidosPemValido[0]?.opcoes.agent === false);
conferir("toda consulta abre conexão própria com o certificado, fora do pool",
  pedidosPorta443[0]?.opcoes.agent === false && pedidosPorta443[0].opcoes.key === certificadoDoServidorDeTeste.chave && pedidosPorta443[0].opcoes.cert === certificadoDoServidorDeTeste.certificado);

console.log("\n== saída do repasse: tamanho e prazo ==");
const megabyte = Buffer.alloc(1024 * 1024, 65);
simularNacional({ tipo: "application/pdf", partes: [megabyte, megabyte, megabyte, megabyte, megabyte] });
const respostaGrande = await consultarComCertificado("https://adn.nfse.gov.br/danfse/x");
conferir("resposta acima de 4 MB vira 502 explicado", respostaGrande.status === 502 && respostaGrande.corpo?.codigo === "ERESPOSTAGRANDE" && respostaGrande.corpo?.dica !== "" && protegeResposta(respostaGrande.cabecalhos), JSON.stringify(respostaGrande.corpo));
simularNacional({ tipo: "application/pdf", partes: [megabyte, megabyte, megabyte, megabyte] });
const respostaNoLimite = await consultarComCertificado("https://adn.nfse.gov.br/danfse/x");
conferir("resposta de 4 MB ainda é entregue", respostaNoLimite.status === 200 && respostaNoLimite.corpo.length === 4 * 1024 * 1024);

const { mock } = await import("node:test");
let pedidoLento = null;
let responderLento = null;
https.request = (endereco, opcoes, aoResponder) => {
  const pedido = new EventEmitter();
  pedido.end = () => {};
  pedido.destroy = () => { pedido.destruido = true; };
  pedidoLento = pedido;
  responderLento = aoResponder;
  return pedido;
};
mock.timers.enable({ apis: ["setTimeout"] });
const consultaLenta = consultarComCertificado(consultaLiberada);
mock.timers.tick(20000);
const respostaAosPoucos = new EventEmitter();
respostaAosPoucos.statusCode = 200;
respostaAosPoucos.headers = { "content-type": "application/pdf" };
responderLento(respostaAosPoucos);
respostaAosPoucos.emit("data", Buffer.from("x"));
mock.timers.tick(9999);
await Promise.resolve();
const aindaAberta = !pedidoLento?.destruido;
mock.timers.tick(1);
const respostaLenta = await Promise.race([consultaLenta, new Promise((pronto) => setImmediate(() => pronto(null)))]);
mock.timers.reset();
conferir("prazo total de 30 s conta desde o início, mesmo com dados chegando aos poucos",
  aindaAberta && pedidoLento?.destruido && respostaLenta?.status === 502 && respostaLenta?.corpo?.codigo === "ETIMEDOUT", JSON.stringify(respostaLenta?.corpo ?? "sem resposta no prazo"));

console.log("\n== log estruturado do repasse ==");
const CAMPOS_DO_LOG = ["evento", "horario", "metodo", "status", "dominio", "rota", "certificado", "codigo", "recusa", "duracaoMs"];
const chaveDeAcessoFicticia = "3".repeat(50);
const enderecoComIdentificadores = `https://sefin.nfse.gov.br/SefinNacional/nfse/${chaveDeAcessoFicticia}`;
const consultaComIdentificadores = "https://adn.nfse.gov.br/cnc/consulta/cad?codMunicipio=4115200&inscricaoFederal=12345678000195";
registrosDoRepasse.length = 0;
simularNacional({ tipo: "application/json", partes: [Buffer.from("{}")] });
await chamarRepasse({ method: "POST", body: { url: enderecoComIdentificadores, certificado: { chave: legado.chave, certificado: legado.certificado } } });
simularNacional({ tipo: "application/json", partes: [Buffer.from("{}")] });
await chamarRepasse({ method: "POST", body: { url: consultaComIdentificadores, certificado: { chave: legado.chave, certificado: legado.certificado } } });
await chamarRepasse({ method: "POST", body: { url: enderecoComIdentificadores, certificado: { chave: "x", certificado: "y" } } });
await chamarRepasse({ method: "POST", body: { url: enderecoComIdentificadores } });
await chamarRepasse({ method: "PUT" });
https.request = requestOriginal;
const registrosLidos = registrosDoRepasse.map((linha) => JSON.parse(linha));
conferir("uma linha JSON por consulta, só com os campos previstos",
  registrosLidos.length === 5 && registrosLidos.every((registro) => Object.keys(registro).every((campo) => CAMPOS_DO_LOG.includes(campo))), registrosDoRepasse.join(" | "));
const textoDosRegistros = registrosDoRepasse.join("\n");
const vestigiosNoLog = [chaveDeAcessoFicticia, "12345678000195", "inscricaoFederal", "BEGIN", legado.chave.slice(40, 80), legado.certificado.slice(40, 80)]
  .filter((vestigio) => textoDosRegistros.includes(vestigio));
conferir("log sem chave de acesso, CNPJ, consulta da URL, chave ou certificado", vestigiosNoLog.length === 0, vestigiosNoLog.join(", "));
const [registroSefin, registroCnc, registroPemInvalido, registroSemCertificado, registroRecusa] = registrosLidos;
conferir("log traz domínio, rota sem identificadores, status, método e se levou certificado",
  registroSefin?.dominio === "sefin.nfse.gov.br" && registroSefin.rota === "/SefinNacional/nfse/{id}" && registroSefin.status === 200
  && registroSefin.certificado === true && registroSefin.metodo === "POST" && registroCnc?.certificado === true && registroCnc.rota === "/cnc/consulta/cad"
  && Number.isInteger(registroSefin.duracaoMs),
  JSON.stringify(registrosLidos));
conferir("recusas também ficam no log, com o motivo", registroPemInvalido?.status === 400 && registroPemInvalido.recusa === "certificado"
  && registroSemCertificado?.status === 400 && registroSemCertificado.recusa === "sem-certificado" && registroSemCertificado.certificado === false
  && registroRecusa?.status === 405 && registroRecusa.metodo === "PUT" && registroRecusa.recusa === "metodo");
const registrosNoRepasse = procurar(["api/proxy.js"], /\bconsole\.|process\.std(?:out|err)/);
conferir("repasse só escreve o log estruturado",
  registrosNoRepasse.length === 1 && readFileSync("api/proxy.js", "utf8").includes('console.log(JSON.stringify({ evento: "repasse-nacional"'), registrosNoRepasse.join(", "));

console.log("\n== certificado A1 sem vestígio no navegador ==");
const domApp = new JSDOM(readFileSync("index.html", "utf8"), { url: "https://painel.local/" });
Object.assign(global, {
  window: domApp.window,
  document: domApp.window.document,
  localStorage: domApp.window.localStorage,
  sessionStorage: domApp.window.sessionStorage,
  location: domApp.window.location,
  history: domApp.window.history,
  Blob: domApp.window.Blob,
  FileReader: domApp.window.FileReader
});
Object.defineProperty(global, "navigator", { value: domApp.window.navigator, configurable: true });
const copiados = [];
Object.defineProperty(domApp.window.navigator, "clipboard", { value: { writeText: async (texto) => { copiados.push(String(texto)); } }, configurable: true });
const arquivosBaixados = [];
URL.createObjectURL = (blob) => { arquivosBaixados.push(blob); return "blob:teste"; };
URL.revokeObjectURL = () => {};
globalThis.forge = forge;
const pedidosDoApp = [];
global.fetch = async (url, opcoes = {}) => {
  const endereco = String(url);
  pedidosDoApp.push({ url: endereco, metodo: opcoes.method || "GET", corpo: opcoes.body ? JSON.parse(opcoes.body) : null });
  const definicao = endereco.match(/^definicoes\/(.+)\.json$/);
  if (definicao) return { ok: true, status: 200, json: async () => JSON.parse(readFileSync(`definicoes/${definicao[1]}.json`, "utf8")) };
  return { ok: true, status: 200, headers: { get: () => "application/json" }, text: async () => '{"contribuinte":{"situacao":"Ativo"}}' };
};
const esperar = (ms) => new Promise((pronto) => setTimeout(pronto, ms));
const { textoDosLogs } = await import("../js/shared.js");
const { certificadoAtual } = await import("../js/certificado.js");
await import("../js/app.js");
document.dispatchEvent(new domApp.window.Event("DOMContentLoaded"));
await esperar(400);

document.querySelector('.menu-item[data-rota="cnc"]').click();
await esperar(80);
const cartaoA1 = [...document.querySelectorAll(".card")].find((cartao) => cartao.textContent.includes("Certificado digital"));
const campoSenha = cartaoA1.querySelector('input[type="password"]');
const pfxLegado = readFileSync("testes/certificados/cliente-legado.pfx");
const SENHA_DO_TESTE = "senha123";
const carregarA1 = async (senha) => {
  Object.defineProperty(cartaoA1.querySelector('input[type="file"]'), "files", { value: [new domApp.window.File([pfxLegado], "certificado.pfx")], configurable: true });
  campoSenha.value = senha;
  [...cartaoA1.querySelectorAll("button")].find((botao) => botao.textContent === "Carregar certificado").click();
  await esperar(400);
};
await carregarA1("senha-errada-do-teste");
conferir("senha errada é apagada do campo", campoSenha.value === "" && certificadoAtual() === null);
await carregarA1(SENHA_DO_TESTE);
conferir("certificado carregado e senha apagada do campo", certificadoAtual() !== null && campoSenha.value === "");

const listaContribuintes = document.querySelector(".tela textarea");
listaContribuintes.value = "12345678000195";
listaContribuintes.dispatchEvent(new domApp.window.Event("input"));
await esperar(300);
[...document.querySelectorAll(".config-field")].find((bloco) => bloco.textContent.includes("Código IBGE do município")).querySelector("input").value = "3504107";
[...document.querySelectorAll("button")].find((botao) => botao.textContent.trim() === "Consultar").click();
await esperar(500);
const envioAoRepasse = pedidosDoApp.filter((pedido) => pedido.url === "api/proxy" && pedido.metodo === "POST").pop();
conferir("consulta usou o certificado pelo repasse", Boolean(envioAoRepasse?.corpo?.certificado?.chave));

for (const botao of document.querySelectorAll("button")) if (botao.textContent === "Copiar retorno") botao.click();
document.getElementById("exportLogsBtn").click();
await esperar(80);
const textosBaixados = await Promise.all(arquivosBaixados.map((blob) => blob.text()));

const miolo = (pem) => pem.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
const trechos = (texto, tamanho, passo) => {
  const lista = [];
  for (let inicio = 0; inicio + tamanho <= texto.length; inicio += passo) lista.push(texto.slice(inicio, inicio + tamanho));
  return lista;
};
const vestigios = {
  senha: [SENHA_DO_TESTE, "senha-errada-do-teste"],
  "marcador PEM": ["PRIVATE KEY", "BEGIN CERTIFICATE"],
  "base64 da chave": trechos(miolo(envioAoRepasse?.corpo?.certificado?.chave || ""), 40, 97),
  "base64 da cadeia": trechos(miolo(envioAoRepasse?.corpo?.certificado?.certificado || ""), 40, 97),
  "base64 do PFX": trechos(pfxLegado.toString("base64"), 40, 97),
  "bytes do PFX": trechos(pfxLegado.toString("latin1"), 24, 131)
};
const encontrarVestigios = (texto) => Object.entries(vestigios).filter(([, agulhas]) => agulhas.some((agulha) => texto.includes(agulha))).map(([nome]) => nome);
conferir("controle: os padrões acham a chave no corpo enviado ao repasse",
  ["marcador PEM", "base64 da chave", "base64 da cadeia"].every((nome) => encontrarVestigios(JSON.stringify(envioAoRepasse?.corpo || {})).includes(nome)));
const conteudoDoArmazenamento = (armazenamento) => Array.from({ length: armazenamento.length }, (_, indice) => {
  const chave = armazenamento.key(indice);
  return `${chave}=${armazenamento.getItem(chave)}`;
}).join("\n");
const lugaresDoNavegador = {
  localStorage: conteudoDoArmazenamento(localStorage),
  sessionStorage: conteudoDoArmazenamento(sessionStorage),
  "document.cookie": document.cookie,
  "logs da sessão": textoDosLogs(),
  "painel de logs": document.getElementById("logsPanel").textContent,
  "DOM": document.documentElement.outerHTML,
  "valores dos campos": [...document.querySelectorAll("input, textarea, select")].map((campo) => campo.value).join("\n"),
  "área de transferência": copiados.join("\n"),
  "arquivos baixados": textosBaixados.join("\n"),
  "window.name e history.state": `${domApp.window.name}|${JSON.stringify(history.state)}`
};
conferir("houve cópia do retorno e exportação de logs para varrer", copiados.length > 0 && textosBaixados.some((texto) => texto.includes("Logs da sessao")));
for (const [lugar, texto] of Object.entries(lugaresDoNavegador)) {
  const achados = encontrarVestigios(texto);
  conferir(`sem senha, PEM ou PFX em ${lugar}`, achados.length === 0, achados.join(", "));
}
[...cartaoA1.querySelectorAll("button")].find((botao) => botao.textContent === "Remover").click();
conferir("Remover descarta o certificado da memória", certificadoAtual() === null);

const armazenamentosSemTeste = procurar(codigoDoSite, /\bindexedDB\b|\bcaches\.|\bdocument\.cookie\b|\bcookieStore\b|\bsendBeacon\b/);
conferir("código não usa IndexedDB, CacheStorage, cookie nem sendBeacon, que o jsdom não cobre", armazenamentosSemTeste.length === 0, armazenamentosSemTeste.join(", "));

console.log("\n== perfis e guarda da API Key ==");
const { CHAVES_ARMAZENAMENTO, chaveDaVariante, levarDadosSensiveisParaAba } = await import("../js/shared.js");
const CHAVES_GRAVADAS_NOS_NAVEGADORES = [
  "apiKey", "lembrarApiKey", "perfis", "cofrePerfis", "perfilAtivo", "ids", "modo", "tentativas", "intervalo", "nacional", "esperaEvento",
  "verificar", "verificacoes", "intervaloVerificacao", "ambienteNacional", "variantes", "usuario", "tema"
].map((sufixo) => `resolve-tools:${sufixo}`);
conferir("chaves do navegador são as conhecidas, porque trocar alguma exige migração",
  JSON.stringify(Object.values(CHAVES_ARMAZENAMENTO)) === JSON.stringify(CHAVES_GRAVADAS_NOS_NAVEGADORES) && chaveDaVariante("consulta") === "resolve-tools:variantes:consulta",
  JSON.stringify(Object.values(CHAVES_ARMAZENAMENTO)));
document.querySelector('.menu-item[data-rota="consulta"]').click();
await esperar(120);
const campoApiKey = document.getElementById("apiKeyInput");
const seletorDePerfis = document.getElementById("perfilSelect");
const botaoApagarPerfis = document.getElementById("apagarPerfisBtn");
const iconeDaGuarda = document.querySelector('#rotuloPerfis [data-info="guarda-api-key"]');
conferir("explicação da guarda fica atrás do ícone ao lado de Perfis salvos, sem caixa sempre visível",
  iconeDaGuarda?.textContent === "?" && document.getElementById("rotuloPerfis").textContent.includes("Perfis salvos")
  && !document.getElementById("avisoGuardaChave") && !document.querySelector("#conteudo .aviso-caixa"));
iconeDaGuarda?.dispatchEvent(new domApp.window.MouseEvent("mouseover", { bubbles: true }));
const avisoDeGuarda = document.querySelector(".info-popup:not([hidden]) .info-popup-corpo")?.textContent.replace(/\s+/g, " ") || "";
document.dispatchEvent(new domApp.window.KeyboardEvent("keydown", { key: "Escape" }));
conferir("aviso explica que os perfis ficam cifrados no navegador com a senha do cofre, a chave do perfil só na memória, a digitada só na aba e nada passa pelo servidor",
  ["cifrados neste navegador (localStorage)", "senha do cofre, que não é gravada", "limpeza dos dados do navegador", "computador compartilhado",
    "Abre os perfis só nesta aba", "pelo menos 15 caracteres", "Se esquecer, apague todos os perfis", "Chave de um perfil", "fica só na memória desta aba, sem ser gravada",
    "Bloquear o cofre ou recarregar a página tira a chave do campo", "Chave digitada sem perfil", "só nesta aba (sessionStorage)",
    "nunca passa pelo servidor desta ferramenta"].every((trecho) => avisoDeGuarda.includes(trecho)) && !/Manter a chave/.test(avisoDeGuarda), avisoDeGuarda);
conferir("sem opção de manter a chave gravada no navegador", !document.getElementById("rememberApiKey") && !document.body.textContent.includes("Manter a chave"));
conferir("aviso sem travessão", !/[–—]/.test(avisoDeGuarda));
conferir("botão de apagar perfis desabilitado sem perfis", botaoApagarPerfis.disabled);
const digitarChave = (chave) => {
  campoApiKey.value = chave;
  campoApiKey.dispatchEvent(new domApp.window.Event("input"));
};
const salvarPerfil = (apelido, chave) => {
  digitarChave(chave);
  document.getElementById("perfilNomeInput").value = apelido;
  document.getElementById("salvarPerfilBtn").click();
};
const escolherPerfil = (apelido) => {
  seletorDePerfis.value = apelido;
  seletorDePerfis.dispatchEvent(new domApp.window.Event("change"));
};
const aguardarAte = async (condicao, limiteMs = 10000) => {
  const fim = Date.now() + limiteMs;
  while (!condicao() && Date.now() < fim) await esperar(10);
  return condicao();
};
const modalAberto = () => !document.getElementById("confirmModal").hidden;
const confirmarModal = async () => {
  await aguardarAte(modalAberto);
  document.getElementById("confirmOk").click();
  await aguardarAte(() => !modalAberto());
};
const { abrirCofre, criarCofre, lerConteudoGuardado } = await import("../js/cofre.js");
const SENHA_DO_COFRE = "frase longa do cofre usada no teste";
const OUTRA_SENHA_DO_COFRE = "outra frase longa para trocar a senha";
const SENHA_ERRADA_DO_COFRE = "frase errada que nao abre o cofre";
const doCartao = (id) => document.getElementById(id);
const formularioDoCofreVisivel = () => !doCartao("cofrePerfis").hidden;
const textoDoCofre = () => doCartao("cofreTexto").textContent;
const botaoPrincipalDoCofre = () => doCartao("cofrePrincipalBtn");
const distintivoDoPerfil = () => doCartao("perfilAtivoBadge").textContent;
const avisosNaTela = () => document.getElementById("toastContainer").textContent;
const enviarSenhaDoCofre = (senha, confirmacao = senha) => {
  doCartao("senhaCofreInput").value = senha;
  doCartao("confirmacaoSenhaCofreInput").value = confirmacao;
  botaoPrincipalDoCofre().click();
};
const gravadoNosPerfis = () => localStorage.getItem(CHAVES_ARMAZENAMENTO.cofrePerfis) || "";
const gravadoSemCifra = () => localStorage.getItem(CHAVES_ARMAZENAMENTO.perfisSemCifra);
const perfisDoCofre = async (senha = SENHA_DO_COFRE) => {
  const guardado = lerConteudoGuardado(localStorage.getItem(CHAVES_ARMAZENAMENTO.cofrePerfis));
  if (guardado.tipo !== "cofre") return guardado.tipo;
  try {
    return (await abrirCofre(guardado.cofre, senha)).perfis.map(({ nome, chave }) => `${nome}=${chave}`).join();
  } catch (erro) {
    return erro.constructor.name;
  }
};
const chaveGuardada = () => [sessionStorage.getItem(CHAVES_ARMAZENAMENTO.apiKey)];
const chavesDePerfilNaAba = () => Object.keys(sessionStorage).filter((chave) => /chave-do-perfil/.test(sessionStorage.getItem(chave)));
const CREDENCIAIS_NO_NAVEGADOR = ["apiKey", "lembrarApiKey", "perfilAtivo", "idsResolve"].map((nome) => CHAVES_ARMAZENAMENTO[nome]);
const credenciaisGravadasNoNavegador = () => CREDENCIAIS_NO_NAVEGADOR.filter((chave) => localStorage.getItem(chave) !== null)
  .concat(Object.keys(localStorage).filter((chave) => chave !== CHAVES_ARMAZENAMENTO.cofrePerfis && /chave-do-perfil|chave-digitada/.test(localStorage.getItem(chave))))
  .concat(/chave-digitada/.test(gravadoNosPerfis()) ? ["chave digitada dentro dos perfis"] : []);
const limparAvisos = () => document.getElementById("toastContainer").replaceChildren();

conferir("sem cofre, o formulário da senha fica escondido", !formularioDoCofreVisivel());
salvarPerfil("Perfil A", "chave-do-perfil-a");
await aguardarAte(formularioDoCofreVisivel);
conferir("sem cofre, salvar pede a criação da senha antes de gravar o perfil",
  botaoPrincipalDoCofre().textContent === "Criar cofre" && !doCartao("campoConfirmacaoCofre").hidden && !doCartao("cofreCancelarBtn").hidden
  && doCartao("senhaCofreInput").getAttribute("autocomplete") === "new-password" && gravadoNosPerfis() === "" && avisosNaTela().includes("Crie a senha do cofre"),
  textoDoCofre());
enviarSenhaDoCofre("senha curta");
await aguardarAte(() => avisosNaTela().includes("pelo menos 15 caracteres"));
conferir("senha curta é recusada, nada é gravado e os campos de senha ficam vazios",
  avisosNaTela().includes("pelo menos 15 caracteres") && gravadoNosPerfis() === ""
  && doCartao("senhaCofreInput").value === "" && doCartao("confirmacaoSenhaCofreInput").value === "");
enviarSenhaDoCofre("plugnotas 123456789");
await aguardarAte(() => avisosNaTela().includes("fácil de adivinhar"));
conferir("senha fácil de adivinhar é recusada", avisosNaTela().includes("fácil de adivinhar") && gravadoNosPerfis() === "");
enviarSenhaDoCofre(SENHA_DO_COFRE, `${SENHA_DO_COFRE} diferente`);
await aguardarAte(() => avisosNaTela().includes("A confirmação não confere"));
conferir("confirmação diferente da senha é recusada", avisosNaTela().includes("A confirmação não confere") && gravadoNosPerfis() === "");
enviarSenhaDoCofre(SENHA_DO_COFRE);
await aguardarAte(() => distintivoDoPerfil() === "Perfil ativo: Perfil A");
conferir("criar o cofre grava o perfil pendente cifrado, sem apelido nem chave legíveis, e tira da aba a chave digitada que virou perfil",
  lerConteudoGuardado(gravadoNosPerfis()).tipo === "cofre" && !/Perfil A|chave-do-perfil-a/.test(gravadoNosPerfis())
  && (await perfisDoCofre()) === "Perfil A=chave-do-perfil-a" && campoApiKey.value === "chave-do-perfil-a" && chavesDePerfilNaAba().length === 0
  && textoDosLogs().includes("Cofre de perfis criado neste navegador."), gravadoNosPerfis().slice(0, 80));
conferir("cofre aberto mostra bloquear e trocar a senha, sem campos de senha",
  textoDoCofre().includes("Cofre aberto nesta aba") && !doCartao("bloquearCofreBtn").hidden && !doCartao("trocarSenhaCofreBtn").hidden
  && doCartao("cofreCampos").hidden && botaoPrincipalDoCofre().hidden, textoDoCofre());
salvarPerfil("Perfil B", "chave-do-perfil-b");
await aguardarAte(() => distintivoDoPerfil() === "Perfil ativo: Perfil B");
conferir("botão de apagar perfis habilitado com perfis no cofre",
  !botaoApagarPerfis.disabled && (await perfisDoCofre()) === "Perfil A=chave-do-perfil-a,Perfil B=chave-do-perfil-b");
escolherPerfil("Perfil A");
await aguardarAte(() => campoApiKey.value === "chave-do-perfil-a");
conferir("perfil escolhido leva a chave ao campo, só na memória: nada da chave vai para o armazenamento da aba",
  campoApiKey.value === "chave-do-perfil-a" && chaveGuardada()[0] === null && chavesDePerfilNaAba().length === 0, chavesDePerfilNaAba().join(", "));
conferir("perfis ficam cifrados no navegador, e não na aba, para durar depois de fechar o site",
  lerConteudoGuardado(gravadoNosPerfis()).tipo === "cofre" && sessionStorage.getItem(CHAVES_ARMAZENAMENTO.cofrePerfis) === null);
conferir("perfil ativo e chave do campo ficam só na aba", credenciaisGravadasNoNavegador().length === 0 && sessionStorage.getItem(CHAVES_ARMAZENAMENTO.perfilAtivo) === "Perfil A",
  credenciaisGravadasNoNavegador().join(", "));

doCartao("bloquearCofreBtn").click();
await aguardarAte(() => seletorDePerfis.disabled);
conferir("bloquear fecha o cofre na aba: os perfis ficam indisponíveis e a chave do perfil sai do campo",
  seletorDePerfis.disabled && botaoPrincipalDoCofre().textContent === "Desbloquear" && doCartao("campoConfirmacaoCofre").hidden
  && doCartao("senhaCofreInput").getAttribute("autocomplete") === "current-password" && distintivoDoPerfil() === "Perfil ativo: Perfil A"
  && campoApiKey.value === "" && chavesDePerfilNaAba().length === 0 && avisosNaTela().includes("A chave do perfil saiu do campo")
  && textoDosLogs().includes("Cofre de perfis bloqueado nesta aba."), textoDoCofre());
enviarSenhaDoCofre(SENHA_ERRADA_DO_COFRE);
await aguardarAte(() => textoDosLogs().includes("Senha do cofre de perfis incorreta."));
conferir("senha errada não abre o cofre, fica no log e sai do campo",
  seletorDePerfis.disabled && avisosNaTela().includes("Senha do cofre incorreta.") && doCartao("senhaCofreInput").value === "" && campoApiKey.value === "");
enviarSenhaDoCofre(SENHA_DO_COFRE);
await aguardarAte(() => !seletorDePerfis.disabled);
conferir("senha certa abre o cofre na aba e devolve ao campo a chave do perfil ativo, sem gravá-la na aba",
  [...seletorDePerfis.options].map((opcao) => opcao.value).join() === ",Perfil A,Perfil B" && seletorDePerfis.value === "Perfil A"
  && campoApiKey.value === "chave-do-perfil-a" && chavesDePerfilNaAba().length === 0
  && textoDosLogs().includes("Cofre de perfis desbloqueado nesta aba."), campoApiKey.value);
let decifracaoAtrasada = false;
const decifrarDeVerdade = crypto.subtle.decrypt;
crypto.subtle.decrypt = async function (...argumentos) {
  delete crypto.subtle.decrypt;
  await esperar(150);
  decifracaoAtrasada = true;
  return decifrarDeVerdade.apply(this, argumentos);
};
limparAvisos();
escolherPerfil("Perfil B");
doCartao("bloquearCofreBtn").click();
await aguardarAte(() => decifracaoAtrasada && seletorDePerfis.disabled);
await esperar(100);
conferir("bloquear enquanto o perfil escolhido ainda é decifrado não deixa a chave no campo",
  campoApiKey.value === "" && seletorDePerfis.disabled && !avisosNaTela().includes("Perfil Perfil B carregado."), `${campoApiKey.value} | ${avisosNaTela()}`);
enviarSenhaDoCofre(SENHA_DO_COFRE);
await aguardarAte(() => !seletorDePerfis.disabled && !doCartao("bloquearCofreBtn").disabled);

doCartao("bloquearCofreBtn").click();
await aguardarAte(() => seletorDePerfis.disabled);
salvarPerfil("Perfil Z", "chave-do-perfil-z");
await aguardarAte(() => avisosNaTela().includes("Desbloqueie o cofre") && distintivoDoPerfil() === "Cofre bloqueado");
conferir("com o cofre bloqueado, salvar não grava nada",
  avisosNaTela().includes("Desbloqueie o cofre") && (await perfisDoCofre()) === "Perfil A=chave-do-perfil-a,Perfil B=chave-do-perfil-b");
conferir("digitar no campo troca o perfil ativo pela chave digitada, que fica na aba",
  sessionStorage.getItem(CHAVES_ARMAZENAMENTO.perfilAtivo) === null && distintivoDoPerfil() === "Cofre bloqueado" && chaveGuardada()[0] === "chave-do-perfil-z",
  distintivoDoPerfil());
document.getElementById("perfilNomeInput").value = "";
digitarChave("");
enviarSenhaDoCofre(SENHA_DO_COFRE);
await aguardarAte(() => !seletorDePerfis.disabled);
escolherPerfil("Perfil A");
await aguardarAte(() => campoApiKey.value === "chave-do-perfil-a");

document.getElementById("removerPerfilBtn").click();
await confirmarModal();
await aguardarAte(() => textoDosLogs().includes('Perfil de credencial "Perfil A" removido.'));
conferir("Remover apaga o perfil e a chave dele do campo e do armazenamento",
  (await perfisDoCofre()) === "Perfil B=chave-do-perfil-b" && campoApiKey.value === "" && !chaveGuardada().includes("chave-do-perfil-a"));

const cofreSoComPerfilB = gravadoNosPerfis();
const gravadoPelaOutraAba = JSON.stringify((await criarCofre(OUTRA_SENHA_DO_COFRE, [{ nome: "Perfil da outra aba", chave: "chave-do-perfil-da-outra-aba" }])).cofre);
const mudarNaOutraAbaDuranteACifra = () => {
  const cifrarDeVerdade = crypto.subtle.encrypt;
  crypto.subtle.encrypt = async function (...argumentos) {
    delete crypto.subtle.encrypt;
    localStorage.setItem(CHAVES_ARMAZENAMENTO.cofrePerfis, gravadoPelaOutraAba);
    return cifrarDeVerdade.apply(this, argumentos);
  };
};
const vezesNoLog = (trecho) => textoDosLogs().split(trecho).length - 1;
const bloquearQuandoLivre = async () => {
  await aguardarAte(() => !doCartao("bloquearCofreBtn").disabled && !doCartao("bloquearCofreBtn").hidden);
  doCartao("bloquearCofreBtn").click();
};
const voltarAoCofre = async (conteudo) => {
  await aguardarAte(() => seletorDePerfis.disabled && !botaoPrincipalDoCofre().disabled);
  localStorage.setItem(CHAVES_ARMAZENAMENTO.cofrePerfis, conteudo);
  const desbloqueiosAntes = vezesNoLog("Cofre de perfis desbloqueado nesta aba.");
  enviarSenhaDoCofre(SENHA_DO_COFRE);
  await aguardarAte(() => vezesNoLog("Cofre de perfis desbloqueado nesta aba.") > desbloqueiosAntes && !doCartao("bloquearCofreBtn").disabled);
};
limparAvisos();
mudarNaOutraAbaDuranteACifra();
salvarPerfil("Perfil E", "chave-do-perfil-e");
await aguardarAte(() => avisosNaTela().includes("Os perfis mudaram em outra aba") && seletorDePerfis.disabled);
conferir("salvar não sobrescreve o cofre que outra aba gravou durante a cifra e avisa",
  gravadoNosPerfis() === gravadoPelaOutraAba && avisosNaTela().includes("Os perfis mudaram em outra aba") && !textoDosLogs().includes('"Perfil E" salvo'), avisosNaTela());
document.getElementById("perfilNomeInput").value = "";
digitarChave("");
await voltarAoCofre(cofreSoComPerfilB);
escolherPerfil("Perfil B");
await aguardarAte(() => campoApiKey.value === "chave-do-perfil-b");
limparAvisos();
mudarNaOutraAbaDuranteACifra();
document.getElementById("removerPerfilBtn").click();
await confirmarModal();
await aguardarAte(() => avisosNaTela().includes("Os perfis mudaram em outra aba") && seletorDePerfis.disabled);
conferir("remover não sobrescreve o cofre que outra aba gravou durante a cifra e avisa",
  gravadoNosPerfis() === gravadoPelaOutraAba && avisosNaTela().includes("Os perfis mudaram em outra aba") && !textoDosLogs().includes('"Perfil B" removido'), avisosNaTela());
await voltarAoCofre(cofreSoComPerfilB);
limparAvisos();
digitarChave("k".repeat(9000));
document.getElementById("perfilNomeInput").value = "Perfil grande";
document.getElementById("salvarPerfilBtn").click();
await aguardarAte(() => avisosNaTela().includes("A API Key do perfil pode ter até 512 caracteres."));
conferir("API Key grande demais é recusada antes de cifrar, e o cofre continua legível",
  avisosNaTela().includes("A API Key do perfil pode ter até 512 caracteres.") && (await perfisDoCofre()) === "Perfil B=chave-do-perfil-b", avisosNaTela());
const cofreCheio = JSON.stringify((await criarCofre(SENHA_DO_COFRE,
  Array.from({ length: 500 }, (_, indice) => ({ nome: `Perfil ${indice + 1}`, chave: `chave-do-perfil-${indice + 1}` })))).cofre);
await bloquearQuandoLivre();
await voltarAoCofre(cofreCheio);
limparAvisos();
salvarPerfil("Perfil 501", "chave-do-perfil-501");
await aguardarAte(() => avisosNaTela().includes("O cofre guarda até 500 perfis."));
conferir("o perfil 501 é recusado com aviso e o cofre cheio continua legível",
  avisosNaTela().includes("O cofre guarda até 500 perfis. Nada foi gravado.") && gravadoNosPerfis() === cofreCheio, avisosNaTela());
document.getElementById("perfilNomeInput").value = "";
digitarChave("");
await bloquearQuandoLivre();
await voltarAoCofre(cofreSoComPerfilB);

escolherPerfil("Perfil B");
await aguardarAte(() => campoApiKey.value === "chave-do-perfil-b");
botaoApagarPerfis.click();
await aguardarAte(modalAberto);
const mensagemDeConfirmacao = document.getElementById("confirmMessage").textContent;
document.getElementById("confirmCancel").click();
await aguardarAte(() => !modalAberto());
conferir("cancelar a confirmação não apaga nada", (await perfisDoCofre()) === "Perfil B=chave-do-perfil-b" && campoApiKey.value === "chave-do-perfil-b",
  `${await perfisDoCofre()} | ${campoApiKey.value.slice(0, 40)}`);
conferir("confirmação diz quantos perfis e o que acontece com a chave do campo",
  mensagemDeConfirmacao.includes("O perfil deste navegador será apagado") && mensagemDeConfirmacao.includes("chave no campo"), mensagemDeConfirmacao);
botaoApagarPerfis.click();
await confirmarModal();
await aguardarAte(() => gravadoNosPerfis() === "" && botaoApagarPerfis.disabled);
conferir("Apagar todos os perfis limpa o cofre, o perfil ativo, o campo e a chave guardada",
  localStorage.getItem(CHAVES_ARMAZENAMENTO.cofrePerfis) === null && gravadoSemCifra() === null && sessionStorage.getItem(CHAVES_ARMAZENAMENTO.perfilAtivo) === null
  && campoApiKey.value === "" && !chaveGuardada().includes("chave-do-perfil-b") && botaoApagarPerfis.disabled && !formularioDoCofreVisivel());

salvarPerfil("Perfil F", "chave-do-perfil-f");
await aguardarAte(() => formularioDoCofreVisivel() && !botaoPrincipalDoCofre().disabled);
limparAvisos();
mudarNaOutraAbaDuranteACifra();
enviarSenhaDoCofre(SENHA_DO_COFRE);
await aguardarAte(() => avisosNaTela().includes("Os perfis mudaram em outra aba") && seletorDePerfis.disabled && !botaoApagarPerfis.disabled);
conferir("criar não sobrescreve o cofre que outra aba gravou durante a cifra e avisa",
  gravadoNosPerfis() === gravadoPelaOutraAba && avisosNaTela().includes("Os perfis mudaram em outra aba") && !textoDosLogs().includes('"Perfil F" salvo'), avisosNaTela());
document.getElementById("perfilNomeInput").value = "";
digitarChave("");
botaoApagarPerfis.click();
await confirmarModal();
await aguardarAte(() => gravadoNosPerfis() === "" && botaoApagarPerfis.disabled && !formularioDoCofreVisivel());

salvarPerfil("Perfil C", "chave-do-perfil-c");
await aguardarAte(formularioDoCofreVisivel);
enviarSenhaDoCofre(SENHA_DO_COFRE);
await aguardarAte(() => distintivoDoPerfil() === "Perfil ativo: Perfil C");
digitarChave("chave-digitada-sem-perfil");
botaoApagarPerfis.click();
await confirmarModal();
await aguardarAte(() => gravadoNosPerfis() === "");
conferir("chave digitada que não é de perfil continua no campo e guardada",
  gravadoNosPerfis() === "" && campoApiKey.value === "chave-digitada-sem-perfil" && chaveGuardada().includes("chave-digitada-sem-perfil"));

salvarPerfil("Perfil D", "chave-do-perfil-d");
await aguardarAte(formularioDoCofreVisivel);
enviarSenhaDoCofre(SENHA_DO_COFRE);
await aguardarAte(() => distintivoDoPerfil() === "Perfil ativo: Perfil D");
const pedirTrocaDaSenha = async () => {
  await aguardarAte(() => !doCartao("trocarSenhaCofreBtn").disabled && !doCartao("trocarSenhaCofreBtn").hidden);
  doCartao("trocarSenhaCofreBtn").click();
  await aguardarAte(() => botaoPrincipalDoCofre().textContent === "Trocar a senha" && !botaoPrincipalDoCofre().hidden && !botaoPrincipalDoCofre().disabled);
};
await pedirTrocaDaSenha();
doCartao("senhaCofreInput").value = OUTRA_SENHA_DO_COFRE;
doCartao("confirmacaoSenhaCofreInput").value = OUTRA_SENHA_DO_COFRE;
botaoApagarPerfis.click();
await confirmarModal();
await aguardarAte(() => gravadoNosPerfis() === "" && botaoApagarPerfis.disabled && !formularioDoCofreVisivel());
salvarPerfil("Perfil D", "chave-do-perfil-d");
await aguardarAte(() => formularioDoCofreVisivel() && !botaoPrincipalDoCofre().disabled);
conferir("senha digitada e não enviada sai dos campos quando o formulário do cofre muda de modo",
  botaoPrincipalDoCofre().textContent === "Criar cofre" && doCartao("senhaCofreInput").value === "" && doCartao("confirmacaoSenhaCofreInput").value === "");
enviarSenhaDoCofre(SENHA_DO_COFRE);
await aguardarAte(() => distintivoDoPerfil() === "Perfil ativo: Perfil D");
const cofreComPerfilD = gravadoNosPerfis();
await pedirTrocaDaSenha();
limparAvisos();
mudarNaOutraAbaDuranteACifra();
enviarSenhaDoCofre(OUTRA_SENHA_DO_COFRE);
await aguardarAte(() => avisosNaTela().includes("Os perfis mudaram em outra aba") && seletorDePerfis.disabled);
conferir("trocar a senha não sobrescreve o cofre que outra aba gravou durante a cifra e avisa",
  gravadoNosPerfis() === gravadoPelaOutraAba && avisosNaTela().includes("Os perfis mudaram em outra aba")
  && !textoDosLogs().includes("Senha do cofre de perfis trocada."), avisosNaTela());
await voltarAoCofre(cofreComPerfilD);
await pedirTrocaDaSenha();
enviarSenhaDoCofre(OUTRA_SENHA_DO_COFRE);
await aguardarAte(() => textoDosLogs().includes("Senha do cofre de perfis trocada."));
conferir("trocar a senha cifra de novo: a senha antiga deixa de abrir e a nova abre",
  (await perfisDoCofre(SENHA_DO_COFRE)) === "ErroSenhaDoCofre" && (await perfisDoCofre(OUTRA_SENHA_DO_COFRE)) === "Perfil D=chave-do-perfil-d");
const salvarComoVersaoAnterior = (nome, chave) => {
  let lista = [];
  try {
    lista = JSON.parse(localStorage.getItem("resolve-tools:perfis") || "[]");
  } catch {
    lista = [];
  }
  const restantes = (Array.isArray(lista) ? lista : []).filter((item) => item.nome !== nome);
  localStorage.setItem("resolve-tools:perfis", JSON.stringify([...restantes, { nome, chave }]));
};
salvarComoVersaoAnterior("Da aba antiga", "chave-do-perfil-da-aba-antiga");
conferir("a versão anterior, aberta em outra aba, grava na lista antiga sem apagar o cofre",
  (await perfisDoCofre(OUTRA_SENHA_DO_COFRE)) === "Perfil D=chave-do-perfil-d" && JSON.parse(gravadoSemCifra() || "[]").length === 1);
doCartao("bloquearCofreBtn").click();
await aguardarAte(() => seletorDePerfis.disabled);
conferir("bloqueado, o cofre avisa que o perfil sem cifra entra nele ao desbloquear",
  textoDoCofre().includes("1 perfil salvo sem cifra por versão anterior entra no cofre ao desbloquear"), textoDoCofre());
const cofreComPendente = gravadoNosPerfis();
const desbloqueiosAntesDaMudanca = vezesNoLog("Cofre de perfis desbloqueado nesta aba.");
await aguardarAte(() => !botaoPrincipalDoCofre().disabled);
limparAvisos();
mudarNaOutraAbaDuranteACifra();
enviarSenhaDoCofre(OUTRA_SENHA_DO_COFRE);
await aguardarAte(() => avisosNaTela().includes("Os perfis mudaram em outra aba") && !botaoPrincipalDoCofre().disabled);
conferir("desbloquear com perfil pendente não sobrescreve o cofre que outra aba gravou, não abre e mantém a lista antiga",
  gravadoNosPerfis() === gravadoPelaOutraAba && gravadoSemCifra() !== null && seletorDePerfis.disabled
  && vezesNoLog("Cofre de perfis desbloqueado nesta aba.") === desbloqueiosAntesDaMudanca, avisosNaTela());
localStorage.setItem(CHAVES_ARMAZENAMENTO.cofrePerfis, cofreComPendente);
enviarSenhaDoCofre(OUTRA_SENHA_DO_COFRE);
await aguardarAte(() => !seletorDePerfis.disabled);
conferir("ao desbloquear, o perfil da versão anterior é cifrado no cofre e a lista sem cifra sai do navegador",
  (await perfisDoCofre(OUTRA_SENHA_DO_COFRE)) === "Perfil D=chave-do-perfil-d,Da aba antiga=chave-do-perfil-da-aba-antiga" && gravadoSemCifra() === null
  && textoDosLogs().includes("Perfis salvos sem cifra por versão anterior incluídos no cofre (1)."), gravadoSemCifra());

const COFRE_ANTES_DA_TROCA = "Perfil D=chave-do-perfil-d,Da aba antiga=chave-do-perfil-da-aba-antiga";
const CHAVE_GRAVADA_POR_FORA = "chave-do-perfil-d-gravada-por-fora";
const COFRE_DEPOIS_DA_TROCA = COFRE_ANTES_DA_TROCA.replace("chave-do-perfil-d,", `${CHAVE_GRAVADA_POR_FORA},`);
const cofreAntesDaTroca = gravadoNosPerfis();
const perguntaDaTroca = () => (modalAberto() ? document.getElementById("confirmMessage").textContent : "");
const responderTroca = async (idDoBotao) => {
  document.getElementById(idDoBotao).click();
  await aguardarAte(() => !modalAberto());
};
const cofreBloqueadoELivre = () => seletorDePerfis.disabled && !botaoPrincipalDoCofre().disabled && !botaoPrincipalDoCofre().hidden;
const cofreAbertoELivre = () => !seletorDePerfis.disabled && !doCartao("bloquearCofreBtn").disabled;
const bloquearECompletar = async (acao) => {
  await bloquearQuandoLivre();
  await aguardarAte(cofreBloqueadoELivre);
  acao();
  limparAvisos();
  enviarSenhaDoCofre(OUTRA_SENHA_DO_COFRE);
  await aguardarAte(() => modalAberto() || cofreAbertoELivre());
};
await aguardarAte(cofreAbertoELivre);
limparAvisos();
salvarComoVersaoAnterior("Perfil D", CHAVE_GRAVADA_POR_FORA);
escolherPerfil("Perfil D");
await aguardarAte(cofreBloqueadoELivre);
conferir("com o cofre aberto, outra chave gravada fora dele para o mesmo apelido não é usada: a aba bloqueia e avisa",
  seletorDePerfis.disabled && campoApiKey.value === "" && avisosNaTela().includes("há perfil com outra API Key gravada fora dele")
  && gravadoNosPerfis() === cofreAntesDaTroca && gravadoSemCifra() !== null
  && textoDosLogs().includes("Cofre de perfis bloqueado nesta aba: há perfil com outra API Key gravada fora dele."), `${campoApiKey.value} | ${avisosNaTela()}`);
limparAvisos();
enviarSenhaDoCofre(OUTRA_SENHA_DO_COFRE);
await aguardarAte(modalAberto);
conferir("ao desbloquear, a troca pede confirmação com o apelido, sem mostrar a chave, com o foco em Cancelar e nada gravado antes da resposta",
  perguntaDaTroca().includes("O perfil Perfil D tem outra API Key") && !/chave-do-perfil|[–—]/.test(perguntaDaTroca()) && document.activeElement.id === "confirmCancel"
  && seletorDePerfis.disabled && campoApiKey.value === "" && gravadoNosPerfis() === cofreAntesDaTroca && gravadoSemCifra() !== null, perguntaDaTroca());
await responderTroca("confirmCancel");
await aguardarAte(cofreAbertoELivre);
conferir("recusar a troca mantém a chave do cofre e apaga a gravada fora dele",
  (await perfisDoCofre(OUTRA_SENHA_DO_COFRE)) === COFRE_ANTES_DA_TROCA && gravadoSemCifra() === null && campoApiKey.value === "chave-do-perfil-d"
  && textoDosLogs().includes("API Key do cofre mantida e a gravada fora dele apagada: Perfil D.") && avisosNaTela().includes("API Key do cofre mantida"), await perfisDoCofre(OUTRA_SENHA_DO_COFRE));

await bloquearECompletar(() => salvarComoVersaoAnterior("Perfil D", CHAVE_GRAVADA_POR_FORA));
const cofreDuranteAPergunta = gravadoNosPerfis();
localStorage.setItem(CHAVES_ARMAZENAMENTO.cofrePerfis, gravadoPelaOutraAba);
await responderTroca("confirmOk");
await aguardarAte(() => avisosNaTela().includes("Os perfis mudaram em outra aba") && cofreBloqueadoELivre());
conferir("confirmar a troca depois de outra aba mudar o cofre não grava nada nem abre",
  gravadoNosPerfis() === gravadoPelaOutraAba && gravadoSemCifra() !== null && seletorDePerfis.disabled && avisosNaTela().includes("Os perfis mudaram em outra aba")
  && !textoDosLogs().includes("API Key do cofre trocada"), avisosNaTela());
localStorage.setItem(CHAVES_ARMAZENAMENTO.cofrePerfis, cofreDuranteAPergunta);
enviarSenhaDoCofre(OUTRA_SENHA_DO_COFRE);
await aguardarAte(modalAberto);
await responderTroca("confirmOk");
await aguardarAte(cofreAbertoELivre);
conferir("confirmar troca a chave no cofre, apaga a lista sem cifra e leva a chave nova ao campo do perfil ativo",
  (await perfisDoCofre(OUTRA_SENHA_DO_COFRE)) === COFRE_DEPOIS_DA_TROCA && gravadoSemCifra() === null && campoApiKey.value === CHAVE_GRAVADA_POR_FORA
  && textoDosLogs().includes("API Key do cofre trocada pela gravada fora dele: Perfil D."), await perfisDoCofre(OUTRA_SENHA_DO_COFRE));

const inclusoesAntesDaMesmaChave = vezesNoLog("incluídos no cofre");
await bloquearECompletar(() => salvarComoVersaoAnterior("Perfil D", CHAVE_GRAVADA_POR_FORA));
conferir("a mesma chave gravada fora do cofre não pergunta nada, sai do navegador e não conta como perfil incluído",
  !modalAberto() && cofreAbertoELivre() && gravadoSemCifra() === null && vezesNoLog("incluídos no cofre") === inclusoesAntesDaMesmaChave, perguntaDaTroca());
await bloquearECompletar(() => localStorage.setItem("resolve-tools:perfis",
  JSON.stringify([{ nome: "Perfil D", chave: "chave-do-perfil-d-outra" }, { nome: "Fora do limite", chave: "k".repeat(600) }])));
limparAvisos();
escolherPerfil("Perfil D");
await aguardarAte(() => avisosNaTela().includes("Perfil Perfil D carregado.") || seletorDePerfis.disabled);
conferir("lista fora dos limites do cofre não pergunta, não troca chave nenhuma e não impede o uso do cofre",
  !modalAberto() && cofreAbertoELivre() && campoApiKey.value === CHAVE_GRAVADA_POR_FORA && gravadoSemCifra() !== null
  && textoDosLogs().includes("ficaram fora do cofre: A API Key do perfil pode ter até 512 caracteres."), `${campoApiKey.value} | ${perguntaDaTroca()}`);
localStorage.removeItem(CHAVES_ARMAZENAMENTO.perfisSemCifra);

const DOZE_PERFIS = Array.from({ length: 12 }, (_, indice) => ({ nome: `Cliente ${indice + 1}`, chave: `chave-do-perfil-${indice + 1}` }));
const cofreComDozePerfis = JSON.stringify((await criarCofre(OUTRA_SENHA_DO_COFRE, DOZE_PERFIS)).cofre);
const cofreComPerfilDTrocado = gravadoNosPerfis();
await bloquearECompletar(() => {
  localStorage.setItem(CHAVES_ARMAZENAMENTO.cofrePerfis, cofreComDozePerfis);
  localStorage.setItem("resolve-tools:perfis", JSON.stringify(DOZE_PERFIS.map(({ nome }) => ({ nome, chave: "chave-do-perfil-por-fora" }))));
});
conferir("com várias chaves diferentes, uma pergunta só lista até 10 apelidos e diz quantos faltam",
  perguntaDaTroca().includes("Os perfis Cliente 1, Cliente 2,") && perguntaDaTroca().includes("Cliente 10 e mais 2 têm outra API Key") && !perguntaDaTroca().includes("Cliente 11"), perguntaDaTroca());
await responderTroca("confirmCancel");
await aguardarAte(cofreAbertoELivre);
conferir("recusar mantém as chaves de todos os perfis",
  (await perfisDoCofre(OUTRA_SENHA_DO_COFRE)) === DOZE_PERFIS.map(({ nome, chave }) => `${nome}=${chave}`).join() && gravadoSemCifra() === null);
await bloquearECompletar(() => localStorage.setItem(CHAVES_ARMAZENAMENTO.cofrePerfis, cofreComPerfilDTrocado));

doCartao("bloquearCofreBtn").click();
await aguardarAte(() => seletorDePerfis.disabled);
botaoApagarPerfis.click();
await aguardarAte(modalAberto);
const confirmacaoComCofreBloqueado = document.getElementById("confirmMessage").textContent;
document.getElementById("confirmOk").click();
await aguardarAte(() => gravadoNosPerfis() === "" && botaoApagarPerfis.disabled);
conferir("com o cofre bloqueado, apagar todos funciona sem a senha e tira do campo a chave do perfil ativo",
  confirmacaoComCofreBloqueado.includes("esqueceu a senha") && gravadoNosPerfis() === "" && campoApiKey.value === ""
  && !chaveGuardada().includes("chave-do-perfil-d") && sessionStorage.getItem(CHAVES_ARMAZENAMENTO.perfilAtivo) === null, confirmacaoComCofreBloqueado);
conferir("nenhuma chave de perfil foi para o log", !/chave-do-perfil|chave-digitada-sem-perfil/.test(textoDosLogs()));
digitarChave("");
conferir("fora dos perfis, nada da credencial foi gravado no navegador durante o uso", credenciaisGravadasNoNavegador().length === 0, credenciaisGravadasNoNavegador().join(", "));
const gravacoesDeCredencial = procurar(codigoDoSite, /localStorage\.setItem\(CHAVES_ARMAZENAMENTO\.(?:apiKey|lembrarApiKey|perfilAtivo|idsResolve)\b/);
conferir("nenhum código grava a chave digitada, o perfil ativo ou a lista do Resolve no localStorage", gravacoesDeCredencial.length === 0, gravacoesDeCredencial.join(", "));
const gravacoesDePerfis = procurar(codigoDoSite, /localStorage\.setItem\(CHAVES_ARMAZENAMENTO\.cofrePerfis\b/);
conferir("só a credencial grava o cofre dos perfis no localStorage", gravacoesDePerfis.length === 1 && gravacoesDePerfis[0].includes("credencial.js"), gravacoesDePerfis.join(", "));
const gravacoesSemCifra = procurar(codigoDoSite, /setItem\(CHAVES_ARMAZENAMENTO\.perfisSemCifra\b|resolve-tools:perfis\b/);
conferir("nenhum código grava perfis sem cifra: a lista das versões anteriores só é lida e apagada", gravacoesSemCifra.length === 0, gravacoesSemCifra.join(", "));
const sessaoAntes = Object.fromEntries(CREDENCIAIS_NO_NAVEGADOR.map((chave) => [chave, sessionStorage.getItem(chave)]));
CREDENCIAIS_NO_NAVEGADOR.forEach((chave) => sessionStorage.removeItem(chave));
localStorage.setItem(CHAVES_ARMAZENAMENTO.apiKey, "chave-antiga-mantida");
localStorage.setItem(CHAVES_ARMAZENAMENTO.lembrarApiKey, "true");
localStorage.setItem(CHAVES_ARMAZENAMENTO.perfisSemCifra, JSON.stringify([{ nome: "Antigo", chave: "chave-antiga-do-perfil" }]));
localStorage.setItem(CHAVES_ARMAZENAMENTO.idsResolve, "id-antigo");
const levados = levarDadosSensiveisParaAba();
conferir("chave e lista do Resolve gravadas por versão anterior vão para a aba e saem do navegador",
  levados === 2 && CREDENCIAIS_NO_NAVEGADOR.every((chave) => localStorage.getItem(chave) === null)
  && sessionStorage.getItem(CHAVES_ARMAZENAMENTO.apiKey) === "chave-antiga-mantida" && sessionStorage.getItem(CHAVES_ARMAZENAMENTO.idsResolve) === "id-antigo");
conferir("perfis gravados no navegador continuam lá na abertura",
  JSON.parse(gravadoSemCifra() || "[]")[0]?.chave === "chave-antiga-do-perfil" && sessionStorage.getItem(CHAVES_ARMAZENAMENTO.perfisSemCifra) === null);
localStorage.removeItem(CHAVES_ARMAZENAMENTO.perfisSemCifra);
conferir("sem nada gravado, a migração não faz nada", levarDadosSensiveisParaAba() === 0);
conferir("a abertura do app faz a migração", /levarDadosSensiveisParaAba\(\)/.test(readFileSync("js/app.js", "utf8")));
Object.entries(sessaoAntes).forEach(([chave, valor]) => (valor === null ? sessionStorage.removeItem(chave) : sessionStorage.setItem(chave, valor)));

const reabrirCredencial = async () => {
  document.querySelector('.menu-item[data-rota="xml"]').click();
  await aguardarAte(() => document.querySelector('.tela[data-rota="xml"]') !== null);
  document.querySelector('.menu-item[data-rota="consulta"]').click();
  await aguardarAte(() => document.querySelector('.tela[data-rota="consulta"]') !== null);
};
localStorage.setItem(CHAVES_ARMAZENAMENTO.perfisSemCifra, JSON.stringify([{ nome: "Antigo", chave: "chave-antiga-do-perfil" }]));
await reabrirCredencial();
await aguardarAte(formularioDoCofreVisivel);
conferir("perfis sem cifra de versão anterior ficam indisponíveis até a criação da senha do cofre",
  botaoPrincipalDoCofre().textContent === "Proteger perfis" && doCartao("cofreCancelarBtn").hidden && doCartao("perfilSelect").disabled
  && distintivoDoPerfil() === "Perfis sem proteção" && textoDoCofre().includes("1 perfil salvo por versão anterior está sem proteção"), textoDoCofre());
limparAvisos();
mudarNaOutraAbaDuranteACifra();
enviarSenhaDoCofre(SENHA_DO_COFRE);
await aguardarAte(() => avisosNaTela().includes("Os perfis mudaram em outra aba") && !botaoPrincipalDoCofre().disabled);
conferir("proteger não sobrescreve o cofre que outra aba gravou durante a cifra e mantém a lista antiga",
  gravadoNosPerfis() === gravadoPelaOutraAba && gravadoSemCifra() !== null && !textoDosLogs().includes("Perfis antigos cifrados no cofre"), avisosNaTela());
localStorage.removeItem(CHAVES_ARMAZENAMENTO.cofrePerfis);
await reabrirCredencial();
await aguardarAte(() => botaoPrincipalDoCofre().textContent === "Proteger perfis" && !botaoPrincipalDoCofre().disabled);
enviarSenhaDoCofre(SENHA_DO_COFRE);
await aguardarAte(() => !doCartao("perfilSelect").disabled);
conferir("proteger cifra os perfis antigos no cofre e apaga a lista sem cifra",
  !gravadoNosPerfis().includes("chave-antiga-do-perfil") && gravadoSemCifra() === null && (await perfisDoCofre()) === "Antigo=chave-antiga-do-perfil"
  && textoDosLogs().includes("Perfis antigos cifrados no cofre deste navegador (1)."), gravadoNosPerfis().slice(0, 80));
localStorage.setItem(CHAVES_ARMAZENAMENTO.perfisSemCifra, "{");
await reabrirCredencial();
await aguardarAte(() => distintivoDoPerfil() === "1 perfil no cofre");
conferir("lista sem cifra ilegível ao lado do cofre não atrapalha o cofre",
  !doCartao("perfilSelect").disabled && distintivoDoPerfil() === "1 perfil no cofre", distintivoDoPerfil());
localStorage.setItem(CHAVES_ARMAZENAMENTO.cofrePerfis, JSON.stringify({ versao: 1, perfis: "alterado" }));
await reabrirCredencial();
await aguardarAte(() => distintivoDoPerfil() === "Perfis ilegíveis");
conferir("conteúdo ilegível no cofre não quebra a tela: só oferece apagar",
  doCartao("perfilSelect").disabled && !doCartao("apagarPerfisBtn").disabled && doCartao("cofreCampos").hidden
  && textoDoCofre().includes("não puderam ser lidos"), textoDoCofre());
[CHAVES_ARMAZENAMENTO.cofrePerfis, CHAVES_ARMAZENAMENTO.perfisSemCifra].forEach((chave) => localStorage.removeItem(chave));
const SENHAS_DO_COFRE_NO_TESTE = [SENHA_DO_COFRE, OUTRA_SENHA_DO_COFRE, SENHA_ERRADA_DO_COFRE];
const lugaresComSenhaDoCofre = Object.entries({
  localStorage: conteudoDoArmazenamento(localStorage),
  sessionStorage: conteudoDoArmazenamento(sessionStorage),
  "logs da sessão": textoDosLogs(),
  "painel de logs": document.getElementById("logsPanel").textContent,
  DOM: document.documentElement.outerHTML,
  "valores dos campos": [...document.querySelectorAll("input, textarea, select")].map((campo) => campo.value).join("\n")
}).filter(([, texto]) => SENHAS_DO_COFRE_NO_TESTE.some((senha) => texto.includes(senha))).map(([lugar]) => lugar);
conferir("a senha do cofre não fica em armazenamento, log, DOM nem campo", lugaresComSenhaDoCofre.length === 0, lugaresComSenhaDoCofre.join(", "));

console.log("\n== dados sensíveis no que é publicado e versionado ==");
const { varrerSigilo, acharDadosSensiveis, cnpjValido, cpfValido, textosDoConteudo, arquivosDeChave } = await import("./sigilo.mjs");
const permitidosDoForge = new Map([
  [SHA256_FORGE, "SHA-256 do forge vendorizado"],
  [BIBLIOTECA_FORGE.integridade, "SRI do forge vendorizado"]
]);
const PASTA_DOS_WORKFLOWS = ".github/workflows";
const PIN_DE_ACTION = /^\s*(?:-\s+)?uses: ([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)@([0-9a-f]{40})\s*$/gm;
const workflows = existsSync(PASTA_DOS_WORKFLOWS)
  ? readdirSync(PASTA_DOS_WORKFLOWS).filter((nome) => /\.ya?ml$/.test(nome)).map((nome) => `${PASTA_DOS_WORKFLOWS}/${nome}`)
  : [];
const permitidosDoPipeline = new Map(workflows.flatMap((arquivo) => [...readFileSync(arquivo, "utf8").matchAll(PIN_DE_ACTION)]
  .map(([, action, sha]) => [sha, `commit fixado de ${action} em ${arquivo}`])));
const permitidosPublicos = new Map([...permitidosDoForge, ...permitidosDoPipeline]);
const completarDocumento = (base, valido) => Array.from({ length: 100 }, (_, dv) => `${base}${String(dv).padStart(2, "0")}`).find(valido);
const cnpjSintetico = completarDocumento("112223330001", cnpjValido);
const cnpjAlfanumericoSintetico = completarDocumento(["12ABC", "34501DE"].join(""), cnpjValido);
const cpfSintetico = completarDocumento("111444777", cpfValido);
const digitosEmZigueZague = (quantidade) => Array.from({ length: quantidade }, (_, indice) => (indice * 7) % 10).join("");
const aleatorio = createHash("sha256").update("controle-da-varredura");
const base64Sintetico = aleatorio.copy().digest("base64");
const exemplosSensiveis = {
  "ID do Mongo": `id ${["5f1a2b3c4d5e", "6f7a8b9c0d1e"].join("")}`,
  UUID: ["8f14e45f", "ceea", "467a", "9b7d", "8c1f3e2a9b10"].join("-"),
  "chave de acesso de 44 dígitos": digitosEmZigueZague(44),
  "chave de acesso com separadores": digitosEmZigueZague(44).match(/.{4}/g).join(" "),
  "chave da NFS-e de 50 dígitos": digitosEmZigueZague(50),
  "sequência de 15 ou mais dígitos": digitosEmZigueZague(18),
  CNPJ: `/empresa/${cnpjSintetico}/webhook`,
  "CNPJ formatado": cnpjSintetico.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5"),
  CPF: `"cpfCnpj": "${cpfSintetico}"`,
  "CPF formatado": cpfSintetico.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4"),
  JWT: ["eyJhbGciOiJIUzI1NiJ9", "eyJzdWIiOiIxMjM0In0", "c2lnbmF0dXJh"].join("."),
  "token Bearer": `Authorization: ${"Bearer"} ${base64Sintetico}`,
  "x-api-key com valor": `"x-api-key": "${"k3yVal0r"}${"Secreto9"}"`,
  "token de serviço": `${"ghp"}_${"a1".repeat(18)}`,
  "hexadecimal longo": aleatorio.copy().digest("hex"),
  "base64 longo": `chave ${base64Sintetico}`,
  "segredo atribuído": `senha = "${"Abc12345"}${"xyz"}"`,
  "e-mail": `contato: ${"consultor"}@${"empresa-real.com.br"}`,
  "chave privada PEM": `${"-----BEGIN RSA "}${"PRIVATE KEY-----"}\n${aleatorio.copy().digest("base64")}${base64Sintetico}`
};
for (const [padrao, texto] of Object.entries(exemplosSensiveis)) {
  const achados = acharDadosSensiveis(texto);
  conferir(`controle: detecta ${padrao}`, achados.some((achado) => achado.padrao === padrao), JSON.stringify(achados));
}
const CNPJ_ALFANUMERICO_OU_PARCIAL = "CNPJ alfanumérico ou com separadores parciais";
const formasParciaisDoCnpj = [
  `"cpfCnpj": "${cnpjAlfanumericoSintetico}"`,
  cnpjAlfanumericoSintetico.replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, "$1.$2.$3/$4-$5"),
  cnpjSintetico.replace(/^(.{8})(.{4})(.{2})$/, "$1/$2-$3"),
  cnpjSintetico.replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, "$1 $2 $3 $4 $5")
];
for (const texto of formasParciaisDoCnpj) {
  const achados = acharDadosSensiveis(texto);
  conferir(`controle: detecta ${CNPJ_ALFANUMERICO_OU_PARCIAL} (${texto.length} caracteres)`, achados.some((achado) => achado.padrao === CNPJ_ALFANUMERICO_OU_PARCIAL), JSON.stringify(achados));
}
const linhasDoPdfSimulado = textosDoConteudo(`BT 1 0 0 1 72 720 Tm (versao 2) Tj T* (${cpfSintetico} para o cliente) Tj ET`);
conferir("controle: extração do PDF quebra a linha no operador T*",
  linhasDoPdfSimulado.length === 2 && acharDadosSensiveis(linhasDoPdfSimulado.join("\n")).some((achado) => achado.padrao === "CPF"), JSON.stringify(linhasDoPdfSimulado.length));
const cnpjComDigitoErrado = `${cnpjSintetico.slice(0, 13)}${(Number(cnpjSintetico.at(-1)) + 1) % 10}`;
const cnpjAlfanumericoComDigitoErrado = `${cnpjAlfanumericoSintetico.slice(0, 13)}${(Number(cnpjAlfanumericoSintetico.at(-1)) + 1) % 10}`;
const exemplosPublicos = [
  "12345678000195", "29.062.609/0001-77", "12345678909", cnpjComDigitoErrado, cnpjAlfanumericoComDigitoErrado, "9".repeat(15), "0".repeat(13),
  "cliente@exemplo.com.br", "https://usuario:segredo@adn.nfse.gov.br/x", "https://api.plugnotas.com.br@exemplo.invalid/x",
  "codMunicipio=3504107", "1.1502.10.00", "cClassTrib 000001", "ID da nota, um por linha",
  "NFSe/infNFSe/DPS/infDPS/prest/regTrib/opSimpNac/regApTribSN", "-----BEGIN RSA PRIVATE KEY-----"
];
for (const texto of exemplosPublicos) {
  const achados = acharDadosSensiveis(texto);
  conferir(`controle: não acusa ${texto.length > 40 ? `${texto.slice(0, 40)}…` : texto}`, achados.length === 0, JSON.stringify(achados));
}
conferir("pins das actions do pipeline entram como permitidos, um por action fixada", workflows.length === 0 || permitidosDoPipeline.size > 0, workflows.join(", "));
conferir("controle: hashes do forge só passam como permitidos",
  acharDadosSensiveis(`${SHA256_FORGE} ${BIBLIOTECA_FORGE.integridade}`).length === 2
  && acharDadosSensiveis(`${SHA256_FORGE} ${BIBLIOTECA_FORGE.integridade}`, permitidosDoForge).length === 0);

const varredura = varrerSigilo(permitidosPublicos);
const essenciais = [
  "js/telas/resolve.js", "api/proxy.js", "definicoes/de-para-nacional.json", "definicoes/ibscbs.json", "index.html",
  "CLAUDE.md", "README.md", "vercel.json", ".vercelignore", "ferramentas/gerar_manual.py", "testes/teste.mjs", "testes/sigilo.mjs",
  "CHANGELOG.md", "docs/governanca/README.md", "docs/governanca/dados-e-lgpd.md"
];
conferir("varredura cobre tudo o que o Git versiona ou vai versionar, inclusive a raiz", essenciais.every((arquivo) => varredura.arquivos.includes(arquivo)), essenciais.filter((arquivo) => !varredura.arquivos.includes(arquivo)).join(", "));
const foraDoDeploy = readFileSync(".vercelignore", "utf8").split(/\r?\n/).map((linha) => linha.trim()).filter(Boolean);
const internosNoDeploy = ["docs", "CHANGELOG.md", "CLAUDE.md", "README.md", "ferramentas", "fontes", "testes", ".githooks", ".github", ".gitlab-ci.yml", ".claude"].filter((caminho) => !foraDoDeploy.includes(caminho));
conferir("documentação interna, ferramentas, testes, pipelines e configuração do agente fora do deploy", internosNoDeploy.length === 0, internosNoDeploy.join(", "));
conferir("varredura fica fora só do forge e das dependências",
  !varredura.arquivos.some((arquivo) => arquivo === BIBLIOTECA_FORGE.endereco || /^testes\/node_modules\/|package-lock/.test(arquivo))
  && varredura.arquivos.includes(licencaForge));
const chavesNoRepositorio = arquivosDeChave();
conferir("nenhum .pfx, .p12, .key ou .pem no repositório", chavesNoRepositorio.length === 0, chavesNoRepositorio.join(", "));
const certificadosIgnorados = ["ca.pem", "servidor.key", "cliente-legado.pfx"]
  .every((arquivo) => spawnSync("git", ["check-ignore", "-q", `testes/certificados/${arquivo}`]).status === 0);
conferir("certificados de teste gerados na execução ficam fora do Git", certificadosIgnorados);
conferir("texto do manual em PDF extraído para a varredura", varredura.manual.fluxos > 0 && varredura.manual.texto.includes("Painel T"));
conferir("nenhum ID, chave, token, CNPJ, CPF ou e-mail fora da lista de permitidos",
  varredura.achados.length === 0,
  varredura.achados.map((achado) => `${achado.arquivo}:${achado.linha}:${achado.coluna} ${achado.padrao} ${achado.valor}`).join("; "));

console.log("\n== cabeçalhos do site e CSP (vercel.json) ==");
const configuracaoDoVercel = JSON.parse(readFileSync("vercel.json", "utf8"));
conferir("função do repasse em São Paulo (gru1), perto do gov.br", JSON.stringify(configuracaoDoVercel.regions) === '["gru1"]', JSON.stringify(configuracaoDoVercel.regions));
const regrasDoVercel = new Map(configuracaoDoVercel.headers
  .map((regra) => [regra.source, Object.fromEntries(regra.headers.map(({ key, value }) => [key, value]))]));
const REGRA_GLOBAL = "/(.*)";
const REGRA_DAS_PAGINAS = "/((?!api/).*)";
const globais = regrasDoVercel.get(REGRA_GLOBAL) || {};
const dasPaginas = regrasDoVercel.get(REGRA_DAS_PAGINAS) || {};
conferir("nosniff, Referrer-Policy e X-Robots-Tag valem para tudo",
  globais["X-Content-Type-Options"] === "nosniff" && globais["Referrer-Policy"] === "same-origin" && globais["X-Robots-Tag"] === "noindex, nofollow");
conferir("CSP, COOP e Permissions-Policy só na regra das páginas", !globais["Content-Security-Policy"] && !globais["Cross-Origin-Opener-Policy"] && Boolean(dasPaginas["Content-Security-Policy"]));
const casaRegraDasPaginas = new RegExp(`^${REGRA_DAS_PAGINAS}$`);
conferir("regra das páginas cobre site e manual e deixa o repasse com a própria CSP",
  ["/", "/index.html", "/js/app.js", `/${BIBLIOTECA_FORGE.endereco}`, "/documentacao.pdf", "/definicoes/rotas.json"].every((caminho) => casaRegraDasPaginas.test(caminho))
  && !["/api/proxy", "/api/proxy.js"].some((caminho) => casaRegraDasPaginas.test(caminho)));
const CSP_APROVADA = {
  "default-src": ["'self'"],
  "script-src": ["'self'"],
  "style-src": ["'self'"],
  "font-src": ["'self'"],
  "img-src": ["'self'"],
  "connect-src": ["'self'", ORIGEM_PLUGNOTAS],
  "object-src": ["'none'"],
  "base-uri": ["'none'"],
  "frame-ancestors": ["'none'"],
  "form-action": ["'none'"]
};
const diretivas = Object.fromEntries((dasPaginas["Content-Security-Policy"] || "").split(";").map((trecho) => trecho.trim()).filter(Boolean)
  .map((trecho) => { const [nome, ...valores] = trecho.split(/\s+/); return [nome, valores]; }));
const ordenar = (politica) => JSON.stringify(Object.entries(politica).sort(([a], [b]) => a.localeCompare(b)));
conferir("CSP com exatamente as diretivas aprovadas", ordenar(diretivas) === ordenar(CSP_APROVADA), dasPaginas["Content-Security-Policy"]);
conferir("CSP sem unsafe, curinga, data: nem blob:", !Object.values(diretivas).flat().some((valor) => /unsafe|^\*$|^data:$|^blob:$/.test(valor)));
const REGRA_DO_VENDOR = "/assets/vendor/(.*)";
const regrasComCache = [...regrasDoVercel].filter(([, cabecalhos]) => cabecalhos["Cache-Control"]).map(([fonte]) => fonte);
conferir("cache imutável de um ano só em assets/vendor",
  regrasDoVercel.get(REGRA_DO_VENDOR)?.["Cache-Control"] === "public, max-age=31536000, immutable" && JSON.stringify(regrasComCache) === JSON.stringify([REGRA_DO_VENDOR]),
  JSON.stringify(regrasComCache));
const arquivosSemVersao = readdirSync("assets/vendor").filter((nome) => !/-(?:\d+\.\d+\.\d+|v\d+)[-.]/.test(nome));
conferir("todo arquivo de assets/vendor traz a versão no nome, porque sai com cache imutável", arquivosSemVersao.length === 0, arquivosSemVersao.join(", "));
conferir("Permissions-Policy e COOP aprovadas",
  dasPaginas["Permissions-Policy"] === "camera=(), microphone=(), geolocation=()" && dasPaginas["Cross-Origin-Opener-Policy"] === "same-origin");

const configuracao = JSON.parse(readFileSync("definicoes/config.json", "utf8"));
const conexoes = diretivas["connect-src"] || [];
conferir("base do catálogo liberada no connect-src", conexoes.includes(new URL(JSON.parse(readFileSync("definicoes/rotas.json", "utf8")).base).origin));
conferir("leitura remota ligada exige raw.githubusercontent.com no connect-src", !configuracao.atualizacaoRemota || conexoes.includes("https://raw.githubusercontent.com"));
conferir("config.json publicado sem o endereço do repositório enquanto a leitura remota e o botão estão desligados",
  configuracao.atualizacaoRemota || configuracao.botaoRepositorio || configuracao.repositorio === "", configuracao.repositorio);
const ORIGENS_SO_DE_LINK = ["https://github.com", "https://raw.githubusercontent.com"];
const origensNoCodigo = [...new Set(codigoDoSite.filter((arquivo) => arquivo.startsWith("js/"))
  .flatMap((arquivo) => [...readFileSync(arquivo, "utf8").matchAll(/https:\/\/[A-Za-z0-9.-]+/g)].map(([origem]) => origem)))];
const origensSemLiberacao = origensNoCodigo.filter((origem) => !conexoes.includes(origem) && !ORIGENS_SO_DE_LINK.includes(origem));
conferir("toda origem https do front está no connect-src ou só aparece em link", origensSemLiberacao.length === 0, origensSemLiberacao.join(", "));
const ambientesDoNacional = JSON.parse(readFileSync("definicoes/rotas-nacional.json", "utf8")).ambientes
  .flatMap((ambiente) => [ambiente.adn, ambiente.sefin]).map((endereco) => new URL(endereco));
const { DOMINIOS_LIBERADOS } = await import("../api/proxy.js");
conferir("hosts do Nacional só pelo repasse: liberados no repasse e fora do connect-src",
  ambientesDoNacional.every((endereco) => DOMINIOS_LIBERADOS.includes(endereco.hostname) && !conexoes.includes(endereco.origin)));

console.log("\n== página, estilos e imagens compatíveis com a CSP ==");
const paginaEstatica = new JSDOM(readFileSync("index.html", "utf8")).window.document;
const todosOsElementos = [...paginaEstatica.querySelectorAll("*")];
conferir("scripts só por arquivo local, sem código inline",
  [...paginaEstatica.scripts].every((script) => script.getAttribute("src") && !script.textContent.trim() && !/^(?:[a-z]+:)?\/\//i.test(script.getAttribute("src"))));
conferir("sem <style> e sem atributo style", !paginaEstatica.querySelector("style") && !todosOsElementos.some((elemento) => elemento.hasAttribute("style")));
conferir("sem atributos de evento inline", !todosOsElementos.some((elemento) => [...elemento.attributes].some((atributo) => /^on/i.test(atributo.name))));
conferir("sem endereços javascript:", !todosOsElementos.some((elemento) => [...elemento.attributes].some((atributo) => /^\s*javascript:/i.test(atributo.value))));
conferir("folhas de estilo só locais, como pede o style-src",
  [...paginaEstatica.querySelectorAll('link[rel="stylesheet"]')].every((folha) => {
    const endereco = folha.getAttribute("href");
    return !/^(?:[a-z]+:)?\/\//i.test(endereco) || (diretivas["style-src"] || []).includes(new URL(endereco).origin);
  }));
conferir("imagens e ícone locais", [...paginaEstatica.querySelectorAll("img[src], link[rel~='icon']")].every((elemento) => !/^(?:[a-z]+:)?\/\//i.test(elemento.getAttribute("src") || elemento.getAttribute("href"))));
conferir("links em nova aba com rel=noopener", [...paginaEstatica.querySelectorAll('a[target="_blank"]')].every((link) => /\bnoopener\b/.test(link.getAttribute("rel") || "")));
const estilos = readFileSync("styles.css", "utf8");
conferir("styles.css sem @import", !/@import/i.test(estilos));
conferir("styles.css só com url() local", [...estilos.matchAll(/url\(\s*["']?([^"')]+)/gi)].every(([, endereco]) => !/^(?:[a-z]+:|\/\/)/i.test(endereco)));
const arquivosDoCss = [...estilos.matchAll(/url\(\s*["']?([^"')]+)/gi)].map(([, endereco]) => endereco);
const arquivosDoCssAusentes = arquivosDoCss.filter((endereco) => !existsSync(endereco));
conferir("fonte servida pelo próprio site: toda url() do styles.css existe", arquivosDoCss.some((endereco) => endereco.endsWith(".woff2")) && arquivosDoCssAusentes.length === 0, arquivosDoCssAusentes.join(", "));
const precarregadas = [...paginaEstatica.querySelectorAll('link[rel="preload"]')].map((link) => link.getAttribute("href"));
conferir("fonte pré-carregada é uma das do styles.css", precarregadas.length > 0 && precarregadas.every((endereco) => arquivosDoCss.includes(endereco)), precarregadas.join(", "));
conferir("licença OFL da Quicksand no repositório", readFileSync("assets/vendor/quicksand-v37-OFL.txt", "utf8").includes("SIL Open Font License"));
const svgsDoSite = readdirSync("assets").filter((nome) => nome.endsWith(".svg")).map((nome) => `assets/${nome}`);
const svgsComConteudoAtivo = svgsDoSite.filter((arquivo) => /<script|<style|\sstyle=|\son\w+=|href=["']\s*(?:https?:|javascript:)/i.test(readFileSync(arquivo, "utf8")));
conferir("SVGs sem script, estilo inline nem referência externa", svgsDoSite.length > 0 && svgsComConteudoAtivo.length === 0, svgsComConteudoAtivo.join(", "));
const textoDoForge = bytesForge.toString("latin1");
const criacoesDeFuncao = textoDoForge.match(/new Function/g) || [];
conferir("forge sem eval e com um único new Function, protegido por try e não alcançado em modo não estrito",
  !/(?:^|[^\w.$])eval\s*\(/.test(textoDoForge) && criacoesDeFuncao.length === 1
  && /try\{\w+=\w+\|\|new Function\("return this"\)\(\)\}catch/.test(textoDoForge) && !textoDoForge.includes("use strict"));

console.log("\n== agente de IA no desenvolvimento (.claude/settings.json) ==");
const configuracaoDoAgente = JSON.parse(readFileSync(".claude/settings.json", "utf8"));
const permissoesDoAgente = configuracaoDoAgente.permissions || {};
const negadasAoAgente = new Set(permissoesDoAgente.deny || []);
const perguntadasAoAgente = new Set(permissoesDoAgente.ask || []);
conferir("configuração do agente versionada e a configuração local fora do Git",
  spawnSync("git", ["check-ignore", "-q", ".claude/settings.json"]).status === 1
  && spawnSync("git", ["check-ignore", "-q", ".claude/settings.local.json"]).status === 0);
conferir("agente sem regra de liberação, sem modo padrão definido e sem o modo que pula permissões",
  (permissoesDoAgente.allow || []).length === 0 && !permissoesDoAgente.defaultMode && permissoesDoAgente.disableBypassPermissionsMode === "disable");
conferir("agente sem publicação externa: artifacts e conectores do claude.ai negados",
  negadasAoAgente.has("mcp__claude-artifacts__*") && negadasAoAgente.has("mcp__claude_ai_*")
  && configuracaoDoAgente.enableArtifact === false && configuracaoDoAgente.disableClaudeAiConnectors === true);
const nasDuasShells = (comandos) => ["Bash", "PowerShell"].flatMap((ferramenta) => comandos.map((comando) => `${ferramenta}(${comando})`));
const LEITURAS_NEGADAS_AO_AGENTE = ["*.pfx", "*.p12", "*.key", "*.pem", ".env", ".env.*", "LoadEnvio.txt", "Mapping.txt", "getRps.js", "*.postman_collection.json", "buildTx2/**"];
const leiturasLiberadas = LEITURAS_NEGADAS_AO_AGENTE.filter((padrao) => !negadasAoAgente.has(`Read(//**/${padrao})`));
conferir("agente não lê certificado, chave, .env nem insumo interno do PlugNotas, em nenhuma pasta", leiturasLiberadas.length === 0, leiturasLiberadas.join(", "));
const ESPECIAIS_DE_EXPRESSAO = /[.*+?^${}()|[\]\\]/g;
const regraDeShellCasa = (regra, comando) => {
  const especificador = regra.slice(regra.indexOf("(") + 1, -1);
  const trechos = especificador.split("*");
  const expressao = new RegExp(`^${trechos.map((trecho) => trecho.replace(ESPECIAIS_DE_EXPRESSAO, (caractere) => `\\${caractere}`)).join("[\\s\\S]*")}$`);
  const curingaUnicoNoFim = trechos.length === 2 && especificador.endsWith(" *");
  return expressao.test(comando) || (curingaUnicoNoFim && comando === especificador.slice(0, -2));
};
const decisaoDoAgente = (ferramenta, comando) => {
  const casa = (regras) => [...regras].some((regra) => regra.startsWith(`${ferramenta}(`) && regraDeShellCasa(regra, comando));
  if (casa(negadasAoAgente)) return "nega";
  return casa(perguntadasAoAgente) ? "pergunta" : "livre";
};
conferir("controle: simulação da regra de curinga segue a documentação do Claude Code",
  regraDeShellCasa("Bash(ls *)", "ls") && regraDeShellCasa("Bash(ls *)", "ls -la") && !regraDeShellCasa("Bash(ls *)", "lsof")
  && regraDeShellCasa("Bash(ls*)", "lsof") && regraDeShellCasa("Bash(git * main)", "git push origin main")
  && !regraDeShellCasa("Bash(* --help *)", "npm --help") && regraDeShellCasa("Bash(* --help *)", "npm --help x"));
const CASOS_DO_AGENTE = [
  ["git push --force origin adequacao/x", "nega"],
  ["git push origin adequacao/x --force-with-lease", "nega"],
  ["git push -f", "nega"],
  ["git push origin +adequacao/x", "nega"],
  ["git push origin main", "nega"],
  ["git push -u origin main", "nega"],
  ["git push origin HEAD:main", "nega"],
  ["git push origin adequacao/x:refs/heads/main", "nega"],
  ["git push -u origin adequacao/seguranca-politicas-corporativas", "pergunta"],
  ["git push", "pergunta"],
  ["git remote add outro https://exemplo.invalid/painel.git", "pergunta"],
  ["git reset --hard HEAD~1", "pergunta"],
  ["vercel", "nega"],
  ["vercel --prod", "nega"],
  ["vercel ./ --prod", "nega"],
  ["npx vercel deploy --prod", "nega"],
  ["npx vercel env pull", "nega"],
  ["vercel dev", "pergunta"],
  ["npx vercel dev", "pergunta"],
  ["gh pr merge 3 --merge", "nega"],
  ["gh repo edit --visibility public", "nega"],
  ["gh pr view 3", "pergunta"],
  ["git status", "livre"],
  ["git commit -m \"Roda os testes antes do push\"", "livre"],
  ["npm test", "livre"]
];
for (const ferramenta of ["Bash", "PowerShell"]) {
  const divergentes = CASOS_DO_AGENTE.filter(([comando, esperado]) => decisaoDoAgente(ferramenta, comando) !== esperado)
    .map(([comando, esperado]) => `${comando} (esperado ${esperado}, veio ${decisaoDoAgente(ferramenta, comando)})`);
  conferir(`${ferramenta}: push forçado, push no main e deploy pela CLI negados; outros pushes e as CLIs da Vercel e do GitHub pedem confirmação`,
    divergentes.length === 0, divergentes.join("; "));
}
const regrasSoNumaShell = [...negadasAoAgente, ...perguntadasAoAgente].filter((regra) => /^(?:Bash|PowerShell)\(/.test(regra))
  .filter((regra) => {
    const espelho = regra.startsWith("Bash(") ? regra.replace(/^Bash\(/, "PowerShell(") : regra.replace(/^PowerShell\(/, "Bash(");
    return !negadasAoAgente.has(espelho) && !perguntadasAoAgente.has(espelho);
  });
conferir("regras de shell iguais no Bash e no PowerShell", regrasSoNumaShell.length === 0, regrasSoNumaShell.join(", "));
const COMANDOS_NEGADOS_APROVADOS = [
  "git push --force*", "git push * --force*", "git push -f*", "git push * -f*", "git push *+*", "git push * main", "git push * main *",
  "git push *:main", "git push *:main *", "git push *refs/heads/main*",
  ...["", "npx "].flatMap((prefixo) => ["vercel", "vercel -*", "vercel * --prod*", "vercel deploy*", "vercel redeploy*", "vercel promote*",
    "vercel rollback*", "vercel remove*", "vercel rm *", "vercel env*", "vercel pull*"].map((comando) => `${prefixo}${comando}`)),
  "gh pr merge*", "gh repo edit*", "gh repo delete*", "gh repo rename*", "gh repo archive*", "gh secret *"
];
const COMANDOS_PERGUNTADOS_APROVADOS = [
  "git push *", "git remote add *", "git remote set-url *", "git reset --hard*", "git clean *", "git branch -D *", "git filter-repo*",
  "git filter-branch*", "vercel *", "npx vercel *", "gh *"
];
const diferencaDaLista = (atuais, aprovadas) => [
  ...aprovadas.filter((regra) => !atuais.has(regra)).map((regra) => `falta ${regra}`),
  ...[...atuais].filter((regra) => !aprovadas.includes(regra)).map((regra) => `sobra ${regra}`)
];
const diferencaNasNegadas = diferencaDaLista(negadasAoAgente, ["mcp__claude-artifacts__*", "mcp__claude_ai_*",
  ...LEITURAS_NEGADAS_AO_AGENTE.map((padrao) => `Read(//**/${padrao})`), ...nasDuasShells(COMANDOS_NEGADOS_APROVADOS)]);
conferir("regras deny iguais à lista aprovada: nenhuma sai nem entra sem mudar o teste", diferencaNasNegadas.length === 0, diferencaNasNegadas.join(", "));
const diferencaNasPerguntadas = diferencaDaLista(perguntadasAoAgente, [...nasDuasShells(COMANDOS_PERGUNTADOS_APROVADOS),
  "Edit(/.claude/**)", "Edit(/.githooks/**)", "Edit(/.github/**)", "Edit(/.gitlab-ci.yml)"]);
conferir("regras ask iguais à lista aprovada: nenhuma sai nem entra sem mudar o teste", diferencaNasPerguntadas.length === 0, diferencaNasPerguntadas.join(", "));
conferir("agente pede confirmação para mudar a própria configuração, os ganchos e os pipelines",
  ["Edit(/.claude/**)", "Edit(/.githooks/**)", "Edit(/.github/**)", "Edit(/.gitlab-ci.yml)"].every((regra) => perguntadasAoAgente.has(regra)));

console.log(falhas === 0 ? "\nTeste de segurança passou." : `\n${falhas} teste(s) falharam.`);
process.exit(falhas === 0 ? 0 : 1);
