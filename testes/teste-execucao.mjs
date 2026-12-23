import { JSDOM } from "jsdom";
import forge from "node-forge";
import { readFileSync } from "node:fs";
import { criarIndexedDbFalso } from "./indexeddb-falso.mjs";

const dom = new JSDOM(readFileSync("./index.html", "utf8"), { url: "https://demo.local/" });
global.window = dom.window;
globalThis.forge = forge;
global.document = dom.window.document;
global.localStorage = dom.window.localStorage;
global.sessionStorage = dom.window.sessionStorage;
global.location = dom.window.location;
global.history = dom.window.history;
global.Blob = dom.window.Blob;
global.FileReader = dom.window.FileReader;
global.indexedDB = criarIndexedDbFalso().indexedDB;
const baixados = [];
global.URL.createObjectURL = (blob) => { baixados.push(blob); return "blob:teste"; };
global.URL.revokeObjectURL = () => {};
Object.defineProperty(global, "navigator", { value: dom.window.navigator, configurable: true });

const ler = (arquivo) => JSON.parse(readFileSync(`./definicoes/${arquivo}.json`, "utf8"));
const chamadas = [];
const situacoes = { N1: "REJEITADO", N2: "REJEITADO" };

const resposta = (status, corpo, tipo = "json") => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: () => null },
  text: async () => (typeof corpo === "string" ? corpo : JSON.stringify(corpo)),
  json: async () => corpo,
  blob: async () => new dom.window.Blob([String(corpo)], { type: tipo })
});

global.fetch = async (url, opcoes = {}) => {
  const endereco = String(url);
  chamadas.push({ url: endereco, metodo: opcoes.method || "GET", corpo: opcoes.body ? JSON.parse(opcoes.body) : null, chave: opcoes.headers?.["x-api-key"] ?? null });

  if (endereco.startsWith("https://raw.githubusercontent.com")) return { ok: false, status: 404, json: async () => ({}) };
  const local = endereco.match(/^definicoes\/(.+)\.json$/);
  if (local) return { ok: true, status: 200, json: async () => ler(local[1]) };

  if (endereco.includes("/nfse/resolve/")) {
    const id = endereco.split("/").pop();
    situacoes[id] = "CONCLUIDO";
    return resposta(200, { message: "Solicitacao recebida" });
  }
  if (endereco.includes("/nfse/consultar/")) {
    const id = endereco.split("/").pop();
    if (id === "FORMULA") return resposta(200, { id, situacao: "@SOMA(1,2)", numeroNfse: "-2+3", serie: 7, mensagem: '=HIPERLINK("https://exemplo.invalid","abrir")' });
    return resposta(200, { id, situacao: situacoes[id] || "CONCLUIDO", numeroNfse: "900", codigoVerificacao: "ABC", mensagem: "ok" });
  }
  if (endereco.includes("/nfse/xml/")) return resposta(200, "<xml/>", "application/xml");
  if (endereco.includes("/nfse/sincronizar")) return resposta(200, { aceitos: 2 });
  if (endereco.includes("/nfse/interromper")) return resposta(200, { interrompidas: JSON.parse(opcoes.body).length });
  if (endereco.includes("/nfse/email/")) return resposta(200, { message: "E-mail enviado" });
  if (endereco.includes("api/proxy")) {
    const destino = JSON.parse(opcoes.body || "{}").url || "";
    if (destino.includes("/cnc/")) return resposta(200, { contribuinte: { situacao: "Ativo", inscricaoFederal: "12345678000195" } });
    if (destino.includes("/v2/")) return resposta(200, { origem: "ambiente 2" });
    if (destino.includes("/SefinNacional/")) return resposta(404, { erro: { codigo: "E2401", descricao: "Chave de acesso não encontrada." } });
    return resposta(200, { convenio: { aderente: true } });
  }
  return resposta(404, { message: "nao mapeado" });
};

let falhas = 0;
const conferir = (titulo, condicao, extra = "") => {
  if (condicao) console.log(`  ok   ${titulo}`);
  else { console.log(`  FALHA ${titulo} ${extra}`); falhas++; }
};
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const aguardarAte = async (condicao, limiteMs = 5000) => {
  const fim = Date.now() + limiteMs;
  while (!condicao() && Date.now() < fim) await esperar(10);
};
const emExecucao = () => [...document.querySelectorAll(".tela .btn-danger")].some((botao) => !botao.disabled);
const abrirTela = async (id) => {
  await aguardarAte(() => !emExecucao());
  itens.find((item) => item.dataset.rota === id).click();
  await aguardarAte(() => document.querySelector(`.tela[data-rota="${id}"]`)?.childElementCount > 0);
};
const clicar = (texto) => [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === texto)?.click();
const confirmar = async () => { await esperar(60); document.getElementById("confirmOk").click(); };
const cartaoDoCertificado = () => [...document.querySelectorAll(".card")].find((cartao) => cartao.textContent.includes("Certificado digital"));
const carregarCertificadoNaTela = async () => {
  const cartao = cartaoDoCertificado();
  Object.defineProperty(cartao.querySelector('input[type="file"]'), "files", {
    value: [new dom.window.File([readFileSync("./testes/certificados/cliente-legado.pfx")], "certificado.pfx")], configurable: true
  });
  cartao.querySelector('input[type="password"]').value = "senha123";
  [...cartao.querySelectorAll("button")].find((botao) => botao.textContent === "Carregar certificado").click();
  await aguardarAte(() => cartao.textContent.includes("EMPRESA TESTE LTDA:12345678000195"));
};
const removerCertificadoNaTela = () => [...cartaoDoCertificado().querySelectorAll("button")].find((botao) => botao.textContent === "Remover").click();
const limparAvisos = () => document.querySelectorAll(".toast").forEach((aviso) => aviso.remove());
const avisouFaltaDeCertificado = () => [...document.querySelectorAll(".toast")].some((aviso) => aviso.textContent.includes("Carregue o certificado A1 antes de consultar"));

await import("../js/app.js");
document.dispatchEvent(new dom.window.Event("DOMContentLoaded"));
await aguardarAte(() => document.querySelector(".tela textarea"));
const itens = [...document.querySelectorAll(".menu-item")];

console.log("\n== resolve com conferência ==");
document.getElementById("apiKeyInput").value = "chave";
document.getElementById("apiKeyInput").dispatchEvent(new dom.window.Event("input"));
const areaIds = document.querySelector("textarea");
areaIds.value = "N1\nN2";
areaIds.dispatchEvent(new dom.window.Event("input"));
await aguardarAte(() => document.querySelector(".tela").textContent.includes("2 IDs válidos"));
clicar("Executar resolve");
await confirmar();
await aguardarAte(() => document.getElementById("logsPanel").textContent.includes("Resolve concluído"));

const linhas = [...document.querySelectorAll("tbody tr")].filter((l) => l.querySelector(".cell-desfecho"));
conferir("duas linhas de resultado", linhas.length === 2, String(linhas.length));
conferir("situação antes lida", linhas[0].children[2].textContent === "REJEITADO", linhas[0].children[2].textContent);
conferir("situação depois lida", linhas[0].children[3].textContent === "CONCLUIDO", linhas[0].children[3].textContent);
conferir("desfecho Resolvido", linhas[0].querySelector(".cell-desfecho").textContent === "Resolvido");
conferir("consulta antes e depois de cada nota",
  chamadas.filter((c) => c.url.includes("/nfse/consultar/")).length >= 4);

console.log("\n== consulta agrupada executa a rota escolhida ==");
await abrirTela("consulta");
document.getElementById("apiKeyInput").value = "chave";
document.getElementById("apiKeyInput").dispatchEvent(new dom.window.Event("input"));
const listaConsulta = document.querySelector(".tela textarea");
listaConsulta.value = "N9";
listaConsulta.dispatchEvent(new dom.window.Event("input"));
clicar("Consultar");
await aguardarAte(() => chamadas.some((c) => c.url.endsWith("/nfse/consultar/N9")));
conferir("consulta simplificada chama /nfse/consultar", chamadas.some((c) => c.url.endsWith("/nfse/consultar/N9")));
const alternadorCompleta = document.querySelector('.variantes-controles input[type="checkbox"]');
alternadorCompleta.checked = true;
alternadorCompleta.dispatchEvent(new dom.window.Event("change"));
const listaCompleta = document.querySelector(".tela textarea");
listaCompleta.value = "N9";
listaCompleta.dispatchEvent(new dom.window.Event("input"));
clicar("Consultar");
await aguardarAte(() => chamadas.some((c) => /\/nfse\/N9$/.test(c.url)));
conferir("consulta completa chama /nfse/{id}", chamadas.some((c) => /\/nfse\/N9$/.test(c.url)));

console.log("\n== CSV exportado não vira fórmula na planilha ==");
alternadorCompleta.checked = false;
alternadorCompleta.dispatchEvent(new dom.window.Event("change"));
const listaFormula = document.querySelector(".tela textarea");
listaFormula.value = "FORMULA";
listaFormula.dispatchEvent(new dom.window.Event("input"));
clicar("Consultar");
await aguardarAte(() => [...document.querySelectorAll(".tela button")].some((b) => b.textContent === "Exportar CSV" && !b.disabled));
const antesDoCsv = baixados.length;
clicar("Exportar CSV");
await aguardarAte(() => baixados.length > antesDoCsv);
const lerBlob = (blob) => new Promise((pronto) => { const leitor = new dom.window.FileReader(); leitor.onload = () => pronto(String(leitor.result)); leitor.readAsText(blob); });
const textoCsv = baixados.length > antesDoCsv ? await lerBlob(baixados.at(-1)) : "";
const celulasCsv = textoCsv.split("\n")[1]?.split(";") ?? [];
conferir("mensagem que começa com = sai com apóstrofo", celulasCsv.includes('"\'=HIPERLINK(""https://exemplo.invalid"",""abrir"")"'), textoCsv);
conferir("situação que começa com @ sai com apóstrofo", celulasCsv.includes('"\'@SOMA(1,2)"'), celulasCsv.join(" | "));
conferir("texto que começa com - sai com apóstrofo", celulasCsv.includes('"\'-2+3"'), celulasCsv.join(" | "));
conferir("número e item comuns saem como estão", celulasCsv[0] === '"FORMULA"' && celulasCsv.includes('"7"'), celulasCsv.join(" | "));

console.log("\n== empresa: teste de webhook e certificados ==");
await abrirTela("webhook");
document.getElementById("apiKeyInput").value = "chave";
document.getElementById("apiKeyInput").dispatchEvent(new dom.window.Event("input"));
const alternadorTeste = document.querySelector('.variantes-controles input[type="checkbox"]');
alternadorTeste.checked = true;
alternadorTeste.dispatchEvent(new dom.window.Event("change"));
const listaWebhook = document.querySelector(".tela textarea");
listaWebhook.value = "29062609000177";
listaWebhook.dispatchEvent(new dom.window.Event("input"));
clicar("Executar");
await confirmar();
await aguardarAte(() => chamadas.some((c) => c.url.endsWith("/empresa/29062609000177/webhook/verify")));
const chamadaTeste = chamadas.find((c) => c.url.endsWith("/empresa/29062609000177/webhook/verify"));
conferir("teste de webhook pede confirmação e usa POST", chamadaTeste?.metodo === "POST");
conferir("teste de webhook vai sem corpo, como na documentação", chamadaTeste && chamadaTeste.corpo === null);

await abrirTela("certificado");
[...document.querySelectorAll(".modo-botao")].find((b) => b.textContent === "Todos da conta").click();
await esperar(80);
clicar("Consultar");
await aguardarAte(() => chamadas.some((c) => c.url.endsWith("/certificado") && c.metodo === "GET"));
conferir("lista de certificados chama GET /certificado", chamadas.some((c) => c.url.endsWith("/certificado") && c.metodo === "GET"));

console.log("\n== rota de arquivo (XML) ==");
await abrirTela("xml");
document.getElementById("apiKeyInput").value = "chave";
document.getElementById("apiKeyInput").dispatchEvent(new dom.window.Event("input"));
document.querySelector("textarea").value = "X1\nX2";
document.querySelector("textarea").dispatchEvent(new dom.window.Event("input"));
const antesDoDownload = baixados.length;
clicar("Baixar arquivos");
await aguardarAte(() => baixados.length - antesDoDownload === 2 && document.querySelectorAll(".linha-resultado").length === 2);
conferir("baixou um arquivo por id", baixados.length - antesDoDownload === 2, String(baixados.length - antesDoDownload));
conferir("chamou a rota de XML", chamadas.filter((c) => c.url.includes("/nfse/xml/")).length === 2);
conferir("mostra linhas de resultado", document.querySelectorAll(".linha-resultado").length === 2);

console.log("\n== rota com corpo e confirmação (e-mail) ==");
await abrirTela("email");
document.getElementById("apiKeyInput").value = "chave";
document.getElementById("apiKeyInput").dispatchEvent(new dom.window.Event("input"));
document.querySelector("textarea").value = "E1";
document.querySelector("textarea").dispatchEvent(new dom.window.Event("input"));
const campoDestinatarios = [...document.querySelectorAll(".config-field")]
  .find((bloco) => bloco.textContent.includes("Destinatários"))?.querySelector("input");
conferir("campo de destinatários encontrado", Boolean(campoDestinatarios));
campoDestinatarios.value = "consultor@exemplo.com.br, cliente@exemplo.com.br";
clicar("Executar");
await confirmar();
await aguardarAte(() => chamadas.some((c) => c.url.includes("/nfse/email/")));
const chamadaEmail = chamadas.find((c) => c.url.includes("/nfse/email/"));
conferir("enviou POST para a rota de e-mail", chamadaEmail?.metodo === "POST");
conferir("montou a lista de destinatários",
  Array.isArray(chamadaEmail?.corpo?.destinatarios) && chamadaEmail.corpo.destinatarios.length === 2,
  JSON.stringify(chamadaEmail?.corpo));
conferir("enviou a marcação de reenvio", chamadaEmail?.corpo?.reenvio === true);

console.log("\n== rota de conjunto (sincronizar) ==");
await abrirTela("sincronizar");
document.getElementById("apiKeyInput").value = "chave";
document.getElementById("apiKeyInput").dispatchEvent(new dom.window.Event("input"));
document.querySelector("textarea").value = "S1\nS2\nS3";
document.querySelector("textarea").dispatchEvent(new dom.window.Event("input"));
clicar("Executar");
await confirmar();
await aguardarAte(() => chamadas.some((c) => c.url.includes("/nfse/sincronizar")));
const chamadaSinc = chamadas.filter((c) => c.url.includes("/nfse/sincronizar"));
conferir("uma única chamada para o lote", chamadaSinc.length === 1, String(chamadaSinc.length));
conferir("corpo é a lista de ids",
  Array.isArray(chamadaSinc[0]?.corpo) && chamadaSinc[0].corpo.length === 3,
  JSON.stringify(chamadaSinc[0]?.corpo));

console.log("\n== rota do Nacional pelo repasse ==");
await abrirTela("convenio");
const cartaoRetorno = document.querySelector(".cartao-retorno");
conferir("cartão de retorno já visível antes de consultar", Boolean(cartaoRetorno) && !cartaoRetorno.hidden);
conferir("cartão de retorno com estado vazio", cartaoRetorno?.textContent.includes("Nenhuma requisição executada ainda"));
conferir("retorno é o último cartão da tela, logo abaixo da requisição",
  cartaoRetorno?.parentElement.lastElementChild === cartaoRetorno && !cartaoRetorno?.parentElement.nextElementSibling);
document.querySelector("textarea").value = "4115200";
document.querySelector("textarea").dispatchEvent(new dom.window.Event("input"));
const chamadasAntesDoCertificado = chamadas.length;
limparAvisos();
clicar("Consultar");
await esperar(300);
conferir("sem certificado, a tela avisa e não chama o repasse", chamadas.length === chamadasAntesDoCertificado && avisouFaltaDeCertificado() && !emExecucao());
await carregarCertificadoNaTela();
clicar("Consultar");
await aguardarAte(() => document.querySelector(".retorno textarea")?.value.includes("aderente"));
const chamadaProxy = chamadas.find((c) => c.url.startsWith("api/proxy"));
conferir("passou pelo repasse", Boolean(chamadaProxy), chamadaProxy?.url);
conferir("repasse aponta para o ADN", chamadaProxy?.corpo?.url === "https://adn.nfse.gov.br/parametrizacao/4115200/convenio", chamadaProxy?.corpo?.url);
conferir("vai por POST, com a URL e o certificado no corpo",
  chamadaProxy?.url === "api/proxy" && chamadaProxy.metodo === "POST" && Boolean(chamadaProxy.corpo?.certificado?.chave && chamadaProxy.corpo.certificado.certificado),
  `${chamadaProxy?.metodo} ${chamadaProxy?.url}`);
const chamadasAoRepasse = chamadas.filter((c) => c.url.startsWith("api/proxy"));
conferir("não mandou API Key ao Nacional", chamadasAoRepasse.length > 0 && chamadasAoRepasse.every((c) => c.chave === null));
const retorno = document.querySelector(".retorno");
conferir("retorno visível na tela", Boolean(retorno) && !retorno.closest(".card").hidden && retorno.closest(".card").classList.contains("cartao-retorno"));
conferir("retorno mostra a URL chamada no Nacional", retorno?.querySelector(".retorno-url")?.textContent === "GET https://adn.nfse.gov.br/parametrizacao/4115200/convenio", retorno?.querySelector(".retorno-url")?.textContent);
conferir("retorno completo em campo", retorno?.querySelector("textarea")?.value.includes("aderente"));
removerCertificadoNaTela();

console.log("\n== contribuinte com certificado ==");
await abrirTela("cnc");
const cartaoCertificado = [...document.querySelectorAll(".card")].find((c) => c.textContent.includes("Certificado digital"));
conferir("cartão de certificado na tela do Nacional", Boolean(cartaoCertificado));
const campoArquivo = cartaoCertificado.querySelector('input[type="file"]');
Object.defineProperty(campoArquivo, "files", { value: [new dom.window.File([readFileSync("./testes/certificados/cliente-legado.pfx")], "certificado.pfx")], configurable: true });
cartaoCertificado.querySelector('input[type="password"]').value = "senha123";
[...cartaoCertificado.querySelectorAll("button")].find((b) => b.textContent === "Carregar certificado").click();
await aguardarAte(() => cartaoCertificado.textContent.includes("EMPRESA TESTE LTDA:12345678000195"));
conferir("mostra o titular do certificado", cartaoCertificado.textContent.includes("EMPRESA TESTE LTDA:12345678000195"));
conferir("log registra o titular e-CNPJ do certificado carregado",
  document.getElementById("logsPanel").textContent.includes("Certificado carregado para as consultas do Nacional: EMPRESA TESTE LTDA:12345678000195."));
conferir("senha apagada do campo", cartaoCertificado.querySelector('input[type="password"]').value === "");
const listaCnc = document.querySelector(".tela textarea");
listaCnc.value = "12345678000195";
listaCnc.dispatchEvent(new dom.window.Event("input"));
[...document.querySelectorAll(".config-field")].find((b) => b.textContent.includes("Código IBGE do município")).querySelector("input").value = "3504107";
const retornosAntesDoCnc = document.querySelectorAll(".retorno").length;
clicar("Consultar");
await aguardarAte(() => document.querySelectorAll(".retorno").length > retornosAntesDoCnc
  && [...document.querySelectorAll(".retorno")].pop().querySelector("textarea")?.value.includes("12345678000195"));
const chamadaCnc = chamadas.filter((c) => c.url === "api/proxy" && c.metodo === "POST").pop();
conferir("com certificado usa POST no repasse", Boolean(chamadaCnc));
conferir("URL do contribuinte montada", chamadaCnc?.corpo?.url === "https://adn.nfse.gov.br/cnc/consulta/cad?codMunicipio=3504107&inscricaoFederal=12345678000195", chamadaCnc?.corpo?.url);
conferir("envia chave e certificado em PEM", chamadaCnc?.corpo?.certificado?.chave?.startsWith("-----BEGIN RSA PRIVATE KEY-----") && chamadaCnc?.corpo?.certificado?.certificado?.includes("BEGIN CERTIFICATE"));
conferir("a senha não sai do navegador", !JSON.stringify(chamadaCnc?.corpo || {}).includes("senha123"));
const retornoCnc = [...document.querySelectorAll(".retorno")].pop();
conferir("retorno do contribuinte exibido e visível", retornoCnc?.querySelector("textarea")?.value.includes("12345678000195") && !retornoCnc.closest(".card").hidden);
[...cartaoCertificado.querySelectorAll("button")].find((b) => b.textContent === "Remover").click();
const chamadasAntesDaRemocao = chamadas.length;
limparAvisos();
clicar("Consultar");
await esperar(300);
conferir("removido o certificado, a tela avisa e não chama o repasse", chamadas.length === chamadasAntesDaRemocao && avisouFaltaDeCertificado() && !emExecucao());
await carregarCertificadoNaTela();

console.log("\n== máscara do código de tributação na consulta de alíquota ==");
await abrirTela("aliquota");
const campoDaTela = (rotulo) => [...document.querySelectorAll(".config-field")].find((bloco) => bloco.textContent.includes(rotulo)).querySelector("input");
const codigoTributacao = campoDaTela("Código de tributação");
conferir("campo mostra o formato esperado", codigoTributacao.placeholder === "00.00.00.000" && codigoTributacao.maxLength === 12);
codigoTributacao.value = "06040100";
codigoTributacao.dispatchEvent(new dom.window.Event("input"));
conferir("pontos entram enquanto digita", codigoTributacao.value === "06.04.01.00", codigoTributacao.value);
document.querySelector(".tela textarea").value = "4115200";
document.querySelector(".tela textarea").dispatchEvent(new dom.window.Event("input"));
campoDaTela("Competência").value = "2026-09";
const chamadasAntesDaAliquota = chamadas.length;
clicar("Consultar");
await esperar(300);
conferir("código incompleto é recusado sem chamar o repasse",
  chamadas.length === chamadasAntesDaAliquota && [...document.querySelectorAll(".toast")].some((aviso) => aviso.textContent.includes("por completo")));
codigoTributacao.value += "2";
codigoTributacao.dispatchEvent(new dom.window.Event("input"));
clicar("Consultar");
await aguardarAte(() => chamadas.length > chamadasAntesDaAliquota);
const chamadaAliquota = chamadas.filter((c) => c.url === "api/proxy").pop();
conferir("código completo segue no formato do layout Nacional",
  chamadaAliquota?.corpo?.url === "https://adn.nfse.gov.br/parametrizacao/4115200/06.04.01.002/2026-09/aliquota", chamadaAliquota?.corpo?.url);

console.log("\n== itens . e .. não desviam o caminho da rota ==");
const avisos = () => [...document.querySelectorAll(".toast")].map((aviso) => aviso.textContent);
const chamadasAntesDosPontos = chamadas.length;
await abrirTela("xml");
document.querySelector("textarea").value = "X9\n..";
document.querySelector("textarea").dispatchEvent(new dom.window.Event("input"));
await esperar(300);
clicar("Baixar arquivos");
await esperar(300);
conferir("rota de arquivo recusa o item .. sem chamar a API", chamadas.length === chamadasAntesDosPontos && avisos().some((texto) => texto.includes('"."')));
await abrirTela("webhook");
const alternadorTestePontos = document.querySelector('.variantes-controles input[type="checkbox"]');
alternadorTestePontos.checked = true;
alternadorTestePontos.dispatchEvent(new dom.window.Event("change"));
document.querySelector(".tela textarea").value = "..";
document.querySelector(".tela textarea").dispatchEvent(new dom.window.Event("input"));
await esperar(300);
clicar("Executar");
await esperar(300);
conferir("teste de webhook da empresa com .. não vira o teste da organização",
  document.getElementById("confirmModal").hidden && chamadas.length === chamadasAntesDosPontos && !chamadas.some((c) => c.url.endsWith("/webhook/verify") && !c.url.includes("/empresa/")));
await abrirTela("resolve");
document.querySelector("textarea").value = "N1\n.";
document.querySelector("textarea").dispatchEvent(new dom.window.Event("input"));
await esperar(400);
clicar("Executar resolve");
await esperar(300);
conferir("resolve recusa o item . antes de confirmar", document.getElementById("confirmModal").hidden && chamadas.length === chamadasAntesDosPontos);

console.log("\n== falha inesperada não trava a tela ==");
const rejeicoesSoltas = [];
const anotarRejeicao = (motivo) => rejeicoesSoltas.push(motivo);
process.on("unhandledRejection", anotarRejeicao);
await abrirTela("xml");
document.getElementById("apiKeyInput").value = "chave";
document.getElementById("apiKeyInput").dispatchEvent(new dom.window.Event("input"));
const telaXml = document.querySelector('.tela[data-rota="xml"]');
const [executarXml, cancelarXml] = telaXml.querySelectorAll(".exec-buttons button");
telaXml.querySelector("textarea").value = "F1\nF2";
telaXml.querySelector("textarea").dispatchEvent(new dom.window.Event("input"));
const criarEnderecoDoArquivo = global.URL.createObjectURL;
global.URL.createObjectURL = () => { throw new Error("download bloqueado"); };
clicar("Baixar arquivos");
await aguardarAte(() => telaXml.querySelectorAll(".linha-resultado").length === 2 && !executarXml.disabled);
global.URL.createObjectURL = criarEnderecoDoArquivo;
conferir("rota: botão de executar volta habilitado e Cancelar desabilitado depois da exceção", !executarXml.disabled && cancelarXml.disabled);
const linhasComFalha = [...telaXml.querySelectorAll(".linha-resultado")];
conferir("rota: item com exceção entra no retorno como falha, com a mensagem do erro",
  linhasComFalha.length === 2 && linhasComFalha.every((linha) => linha.classList.contains("erro") && linha.textContent.includes("Erro inesperado: download bloqueado")),
  linhasComFalha.map((linha) => linha.textContent).join(" | "));
conferir("rota: item com exceção conta no progresso", telaXml.querySelector(".progress-fill").style.width === "100%", telaXml.querySelector(".progress-fill").style.width);

await abrirTela("resolve");
const telaResolve = document.querySelector('.tela[data-rota="resolve"]');
const executarResolveNaTela = [...telaResolve.querySelectorAll("button")].find((botao) => botao.textContent === "Executar resolve");
const cancelarResolveNaTela = [...telaResolve.querySelectorAll("button")].find((botao) => botao.textContent === "Cancelar processamento");
telaResolve.querySelector("textarea").value = Array.from({ length: 6 }, (_, indice) => `TRAVA${indice + 1}`).join("\n");
telaResolve.querySelector("textarea").dispatchEvent(new dom.window.Event("input"));
await aguardarAte(() => telaResolve.textContent.includes("6 IDs válidos"));
const fetchDaSuite = global.fetch;
global.fetch = (url, opcoes = {}) => {
  if (!String(url).includes("/nfse/resolve/TRAVA")) return fetchDaSuite(url, opcoes);
  chamadas.push({ url: String(url), metodo: opcoes.method, corpo: null, chave: opcoes.headers?.["x-api-key"] ?? null });
  return new Promise((_, rejeitar) => opcoes.signal.addEventListener("abort", () => rejeitar(new Error("abortado"))));
};
const formatarData = Date.prototype.toLocaleString;
clicar("Executar resolve");
await confirmar();
await aguardarAte(() => chamadas.filter((chamada) => chamada.url.includes("/nfse/resolve/TRAVA")).length === 5);
const formatarNumero = Number.prototype.toFixed;
Date.prototype.toLocaleString = () => { throw new Error("falha ao concluir"); };
Number.prototype.toFixed = () => { throw new Error("falha ao encerrar"); };
cancelarResolveNaTela.click();
await aguardarAte(() => !executarResolveNaTela.disabled);
Date.prototype.toLocaleString = formatarData;
Number.prototype.toFixed = formatarNumero;
global.fetch = fetchDaSuite;
conferir("Resolve: tela destrava depois de exceção inesperada no lote", !executarResolveNaTela.disabled && cancelarResolveNaTela.disabled);
conferir("Resolve: exceção vira erro no log e aviso de erro",
  document.getElementById("logsPanel").textContent.includes("Erro inesperado: falha ao concluir")
    && document.getElementById("logsPanel").textContent.includes("Erro inesperado: falha ao encerrar")
    && avisos().some((texto) => texto.includes("Resolve interrompido por erro inesperado")),
  avisos().join(" | "));

const { ouvirLogs } = await import("../js/registro.js");
let falharAoIniciarResolve = false;
ouvirLogs({ aoRegistrar: (registro) => { if (falharAoIniciarResolve && registro.mensagem.startsWith("Resolve iniciado")) throw new Error("falha no registro"); } });
telaResolve.querySelector("textarea").value = "SOLTA1";
telaResolve.querySelector("textarea").dispatchEvent(new dom.window.Event("input"));
await aguardarAte(() => telaResolve.textContent.includes("1 ID válido"));
falharAoIniciarResolve = true;
clicar("Executar resolve");
await confirmar();
await aguardarAte(() => document.getElementById("logsPanel").textContent.includes("Erro inesperado: falha no registro"));
falharAoIniciarResolve = false;
conferir("Resolve: tela destrava quando o lote lança antes de encerrar",
  !executarResolveNaTela.disabled && cancelarResolveNaTela.disabled && !telaResolve.querySelector("textarea").disabled,
  `executar ${executarResolveNaTela.disabled}, cancelar ${cancelarResolveNaTela.disabled}`);

await abrirTela("sincronizar");
const telaSincronizar = document.querySelector('.tela[data-rota="sincronizar"]');
const [executarSincronizar, cancelarSincronizar] = telaSincronizar.querySelectorAll(".exec-buttons button");
telaSincronizar.querySelector("textarea").value = "C1\nC2";
telaSincronizar.querySelector("textarea").dispatchEvent(new dom.window.Event("input"));
const criarElemento = document.createElement;
document.createElement = function (tag, ...opcoes) {
  if (tag === "textarea") throw new Error("falha ao montar o retorno");
  return criarElemento.call(this, tag, ...opcoes);
};
const sincronizacoesAntes = chamadas.filter((chamada) => chamada.url.includes("/nfse/sincronizar")).length;
clicar("Executar");
await confirmar();
await aguardarAte(() => chamadas.filter((chamada) => chamada.url.includes("/nfse/sincronizar")).length > sincronizacoesAntes && !executarSincronizar.disabled);
document.createElement = criarElemento;
conferir("rota de conjunto: exceção fora do pool destrava a tela", !executarSincronizar.disabled && cancelarSincronizar.disabled);
conferir("rota de conjunto: exceção vira erro no log e aviso de erro",
  document.getElementById("logsPanel").textContent.includes("Erro inesperado: falha ao montar o retorno")
    && avisos().some((texto) => texto.includes("Sincronização: erro inesperado")),
  avisos().join(" | "));
await esperar(20);
conferir("nenhuma rejeição fica sem tratamento nas telas", rejeicoesSoltas.length === 0, rejeicoesSoltas.map(String).join(", "));
process.off("unhandledRejection", anotarRejeicao);

console.log("\n== sair da tela com execução em andamento ==");
const pendentes = [];
const prenderChamadas = (combina) => {
  global.fetch = (url, opcoes = {}) => {
    const corpo = opcoes.body ? JSON.parse(opcoes.body) : null;
    if (!combina(String(url), corpo)) return fetchDaSuite(url, opcoes);
    chamadas.push({ url: String(url), metodo: opcoes.method || "GET", corpo, chave: opcoes.headers?.["x-api-key"] ?? null });
    return new Promise((liberar, rejeitar) => {
      pendentes.push(() => liberar(resposta(200, "<xml/>", "application/xml")));
      opcoes.signal?.addEventListener("abort", () => rejeitar(new Error("abortado")));
    });
  };
};
const soltarChamadas = () => { pendentes.length = 0; global.fetch = fetchDaSuite; };
const liberarPendentes = () => pendentes.splice(0).forEach((liberar) => liberar());
const liberarAteTerminar = async () => {
  const fim = Date.now() + 5000;
  while (emExecucao() && Date.now() < fim) {
    liberarPendentes();
    await esperar(10);
  }
};
const modalDeSaida = () => !document.getElementById("confirmModal").hidden && document.getElementById("confirmTitle").textContent === "Sair da tela";
const clicarNoMenu = (id) => itens.find((item) => item.dataset.rota === id).click();
const telaAberta = () => document.querySelector(".tela")?.dataset.rota;
const menuAtivo = () => document.querySelector(".menu-item.ativo")?.dataset.rota;
const textoDosLogs = () => document.getElementById("logsPanel").textContent;
const contarChamadas = (trecho) => chamadas.filter((chamada) => chamada.url.includes(trecho)).length;
const iniciarLote = async (id, lista, botao) => {
  await abrirTela(id);
  document.getElementById("apiKeyInput").value = "chave";
  document.getElementById("apiKeyInput").dispatchEvent(new dom.window.Event("input"));
  document.querySelector(".tela textarea").value = lista.join("\n");
  document.querySelector(".tela textarea").dispatchEvent(new dom.window.Event("input"));
  clicar(botao);
};

prenderChamadas((url) => url.includes("/nfse/xml/SAIR"));
await iniciarLote("xml", ["SAIR1", "SAIR2", "SAIR3", "SAIR4", "SAIR5", "SAIR6", "SAIR7"], "Baixar arquivos");
await aguardarAte(() => contarChamadas("/nfse/xml/SAIR") === 5);
clicarNoMenu("pdf");
await aguardarAte(modalDeSaida, 1000);
conferir("trocar de tela pelo menu com lote em andamento pede confirmação", modalDeSaida()
  && document.getElementById("confirmMessage").textContent === "Há uma execução em andamento nesta tela. Sair cancela os itens que ainda não foram processados. Deseja sair?");
clicarNoMenu("email");
await esperar(50);
conferir("com a confirmação aberta, outra navegação é ignorada", modalDeSaida() && telaAberta() === "xml" && location.hash === "#xml", `${telaAberta()} ${location.hash}`);
location.hash = "#email";
await aguardarAte(() => location.hash === "#xml", 1000);
conferir("com a confirmação aberta, nova mudança de hash é ignorada e o hash volta",
  modalDeSaida() && telaAberta() === "xml" && location.hash === "#xml", `${telaAberta()} ${location.hash}`);
document.getElementById("confirmOk").click();
await aguardarAte(() => document.querySelector('.tela[data-rota="pdf"]')?.childElementCount > 0, 1000);
liberarPendentes();
await esperar(300);
conferir("confirmar a saída abre a tela escolhida", telaAberta() === "pdf" && location.hash === "#pdf" && menuAtivo() === "pdf", `${telaAberta()} ${location.hash}`);
conferir("confirmar a saída cancela o lote: nenhuma chamada nova sai depois", contarChamadas("/nfse/xml/SAIR") === 5, String(contarChamadas("/nfse/xml/SAIR")));
conferir("cancelamento ao sair registrado no log como alerta",
  [...document.getElementById("logsPanel").children].some((linha) => linha.className === "log-warn" && linha.textContent.includes("Download de XML: execução cancelada ao sair da tela.")));
soltarChamadas();

prenderChamadas((url) => url.includes("/nfse/xml/FICA"));
await iniciarLote("xml", ["FICA1", "FICA2", "FICA3"], "Baixar arquivos");
await aguardarAte(() => contarChamadas("/nfse/xml/FICA") === 3);
const telaQueFica = document.querySelector('.tela[data-rota="xml"]');
clicarNoMenu("pdf");
await aguardarAte(modalDeSaida, 1000);
document.getElementById("confirmCancel").click();
await esperar(50);
conferir("recusar a saída mantém a tela, o hash e o item do menu",
  telaQueFica.isConnected && telaAberta() === "xml" && location.hash === "#xml" && menuAtivo() === "xml", `${telaAberta()} ${location.hash} ${menuAtivo()}`);
conferir("recusar a saída mantém a execução", emExecucao());
await liberarAteTerminar();
conferir("execução mantida termina normalmente", !emExecucao() && telaQueFica.querySelectorAll(".linha-resultado").length === 3,
  String(telaQueFica.querySelectorAll(".linha-resultado").length));
soltarChamadas();

prenderChamadas((url) => url.includes("/nfse/xml/VOLTA"));
await iniciarLote("xml", ["VOLTA1", "VOLTA2", "VOLTA3", "VOLTA4", "VOLTA5", "VOLTA6"], "Baixar arquivos");
await aguardarAte(() => contarChamadas("/nfse/xml/VOLTA") === 5);
location.hash = "#pdf";
await aguardarAte(modalDeSaida, 1000);
conferir("voltar do navegador com lote em andamento pede confirmação", modalDeSaida());
document.getElementById("confirmCancel").click();
await aguardarAte(() => location.hash === "#xml", 1000);
conferir("recusar pelo voltar restaura o hash da tela atual e mantém a execução",
  location.hash === "#xml" && telaAberta() === "xml" && menuAtivo() === "xml" && emExecucao(), `${location.hash} ${telaAberta()}`);
location.hash = "#pdf";
await aguardarAte(modalDeSaida, 1000);
document.getElementById("confirmOk").click();
await aguardarAte(() => telaAberta() === "pdf", 1000);
liberarPendentes();
await esperar(300);
conferir("confirmar pelo voltar abre a tela e não envia chamada nova",
  telaAberta() === "pdf" && location.hash === "#pdf" && contarChamadas("/nfse/xml/VOLTA") === 5, `${telaAberta()} ${contarChamadas("/nfse/xml/VOLTA")}`);
soltarChamadas();

prenderChamadas((url) => url.includes("/nfse/xml/PERFIL"));
await iniciarLote("xml", ["PERFIL1", "PERFIL2"], "Baixar arquivos");
await aguardarAte(() => contarChamadas("/nfse/xml/PERFIL") === 2);
const tituloDoModal = () => document.getElementById("confirmModal").hidden ? "" : document.getElementById("confirmTitle").textContent;
document.getElementById("perfilNomeInput").value = "Perfil da saída";
document.getElementById("salvarPerfilBtn").click();
await aguardarAte(() => document.getElementById("perfilSelect").value === "Perfil da saída");
document.getElementById("removerPerfilBtn").click();
await aguardarAte(() => tituloDoModal() === "Remover perfil", 1000);
location.hash = "#pdf";
await aguardarAte(() => location.hash === "#xml", 1000);
await esperar(50);
conferir("com outra confirmação aberta e lote em andamento, o voltar não a substitui e o hash volta",
  tituloDoModal() === "Remover perfil" && location.hash === "#xml" && telaAberta() === "xml" && emExecucao(), `${tituloDoModal()} ${location.hash}`);
document.getElementById("confirmOk").click();
await aguardarAte(() => document.getElementById("confirmModal").hidden, 1000);
await aguardarAte(() => textoDosLogs().includes('Perfil de credencial "Perfil da saída" removido.'), 2000);
conferir("a confirmação que ficou aberta continua respondendo",
  textoDosLogs().includes('Perfil de credencial "Perfil da saída" removido.') && emExecucao());
await liberarAteTerminar();
soltarChamadas();

prenderChamadas((url) => url.includes("/nfse/consultar/SAIRR"));
await abrirTela("resolve");
document.getElementById("apiKeyInput").value = "chave";
document.getElementById("apiKeyInput").dispatchEvent(new dom.window.Event("input"));
document.querySelector(".tela textarea").value = "SAIRR1\nSAIRR2";
document.querySelector(".tela textarea").dispatchEvent(new dom.window.Event("input"));
await aguardarAte(() => document.querySelector(".tela").textContent.includes("2 IDs válidos"));
clicar("Executar resolve");
await confirmar();
await aguardarAte(() => contarChamadas("/nfse/consultar/SAIRR") === 2);
clicarNoMenu("xml");
await aguardarAte(modalDeSaida, 1000);
conferir("Resolve em andamento: sair da tela pede confirmação", modalDeSaida());
document.getElementById("confirmOk").click();
await aguardarAte(() => telaAberta() === "xml", 1000);
liberarPendentes();
await esperar(300);
conferir("Resolve: confirmar a saída cancela sem chamada nova",
  contarChamadas("SAIRR") === 2 && textoDosLogs().includes("Resolve em lote: execução cancelada ao sair da tela."), String(contarChamadas("SAIRR")));
soltarChamadas();

prenderChamadas((url) => url.includes("/nfse/cancelar/ESCONDE"));
await iniciarLote("cancelar", ["ESCONDE1", "ESCONDE2"], "Executar");
await aguardarAte(() => tituloDoModal() === "Cancelamento", 1000);
conferir("rota sensível: a confirmação do lote abre antes de sair", tituloDoModal() === "Cancelamento", tituloDoModal());
location.hash = "#pdf";
await aguardarAte(() => telaAberta() === "pdf", 1000);
document.getElementById("confirmOk").click();
await esperar(300);
conferir("confirmar uma rota sensível depois de sair da tela não envia chamada",
  contarChamadas("/nfse/cancelar/ESCONDE") === 0 && !emExecucao(), String(contarChamadas("/nfse/cancelar/ESCONDE")));
soltarChamadas();

prenderChamadas((url) => url.includes("ESCONDR"));
await abrirTela("resolve");
document.querySelector(".tela textarea").value = "ESCONDR1\nESCONDR2\nESCONDR3";
document.querySelector(".tela textarea").dispatchEvent(new dom.window.Event("input"));
await aguardarAte(() => document.querySelector(".tela").textContent.includes("3 IDs válidos"));
clicar("Executar resolve");
await aguardarAte(() => tituloDoModal() === "Executar resolve", 1000);
conferir("Resolve: a confirmação do lote abre antes de sair", tituloDoModal() === "Executar resolve", tituloDoModal());
location.hash = "#pdf";
await aguardarAte(() => telaAberta() === "pdf", 1000);
document.getElementById("confirmOk").click();
await esperar(300);
conferir("confirmar o Resolve depois de sair da tela não envia chamada",
  contarChamadas("ESCONDR") === 0 && !emExecucao(), String(contarChamadas("ESCONDR")));
soltarChamadas();

console.log("\n== controles travados durante o lote ==");
prenderChamadas((url) => url.includes("/TRAVAV"));
await iniciarLote("consulta", ["TRAVAV1", "TRAVAV2"], "Consultar");
await aguardarAte(() => contarChamadas("/TRAVAV") === 2);
const botoesDeVariante = () => [...document.querySelectorAll(".modo-botao")];
const toggleDaConsulta = () => document.querySelector('.variantes-controles input[type="checkbox"]');
conferir("durante o lote, botões de variante e toggle ficam desabilitados",
  botoesDeVariante().length === 3 && botoesDeVariante().every((botao) => botao.disabled) && toggleDaConsulta().disabled);
await liberarAteTerminar();
conferir("ao fim do lote, botões de variante e toggle voltam",
  !emExecucao() && botoesDeVariante().every((botao) => !botao.disabled) && !toggleDaConsulta().disabled);
botoesDeVariante()[1].click();
conferir("depois do lote, o toggle segue a variante sem versão completa", toggleDaConsulta().disabled);
botoesDeVariante()[0].click();
soltarChamadas();

prenderChamadas((url, corpo) => url === "api/proxy" && Boolean(corpo?.url?.includes("/parametrizacao/99")));
await abrirTela("convenio");
const seletorDeAmbiente = [...document.querySelectorAll(".card")].find((cartaoDaTela) => cartaoDaTela.textContent.includes("Ambiente do Nacional")).querySelector("select");
seletorDeAmbiente.value = "producao";
seletorDeAmbiente.dispatchEvent(new dom.window.Event("change"));
document.querySelector(".tela textarea").value = ["9900001", "9900002", "9900003", "9900004", "9900005"].join("\n");
document.querySelector(".tela textarea").dispatchEvent(new dom.window.Event("input"));
clicar("Consultar");
const doLote = () => chamadas.filter((chamada) => chamada.url === "api/proxy" && chamada.corpo?.url?.includes("/parametrizacao/99"));
await aguardarAte(() => doLote().length === 3);
conferir("durante o lote do Nacional, o seletor de ambiente fica desabilitado", seletorDeAmbiente.disabled);
seletorDeAmbiente.value = "restrita";
seletorDeAmbiente.dispatchEvent(new dom.window.Event("change"));
await liberarAteTerminar();
conferir("ao fim do lote, o seletor de ambiente volta", !seletorDeAmbiente.disabled);
conferir("trocar o ambiente durante o lote não muda a URL dos itens seguintes",
  doLote().length === 5 && doLote().every((chamada) => chamada.corpo.url.startsWith("https://adn.nfse.gov.br/")), doLote().map((chamada) => chamada.corpo.url).join(", "));
seletorDeAmbiente.value = "producao";
seletorDeAmbiente.dispatchEvent(new dom.window.Event("change"));
soltarChamadas();

clicarNoMenu("validador");
await aguardarAte(() => telaAberta() === "validador", 1000);
conferir("navegação sem execução não pergunta", document.getElementById("confirmModal").hidden && telaAberta() === "validador");

console.log("\n== interrupção em partes de até 50 IDs ==");
const idsDeInterrupcao = (prefixo, quantidade) => Array.from({ length: quantidade }, (_, indice) => `${prefixo}${indice + 1}`);
const interrupcoes = (prefixo) => chamadas.filter((chamada) => chamada.url.endsWith("/nfse/interromper") && chamada.corpo?.[0]?.startsWith(prefixo));
const blocosDoRetorno = () => [...document.querySelectorAll('.tela[data-rota="interromper"] .cartao-retorno .retorno')];
const copiados = [];
Object.defineProperty(dom.window.navigator, "clipboard", { value: { writeText: async (texto) => { copiados.push(String(texto)); } }, configurable: true });
const listaInterrupcao = idsDeInterrupcao("INT", 120);
await iniciarLote("interromper", listaInterrupcao, "Executar");
await aguardarAte(() => !document.getElementById("confirmModal").hidden, 1000);
conferir("confirmação informa o número de requisições",
  document.getElementById("confirmMessage").textContent.endsWith("Itens informados: 120. Serão 3 requisições de até 50 itens."),
  document.getElementById("confirmMessage").textContent);
document.getElementById("confirmOk").click();
await aguardarAte(() => !emExecucao() && blocosDoRetorno().length === 3);
conferir("tela envia 3 POSTs de 50, 50 e 20 itens na ordem",
  interrupcoes("INT").map((chamada) => chamada.corpo.length).join() === "50,50,20"
    && JSON.stringify(interrupcoes("INT").flatMap((chamada) => chamada.corpo)) === JSON.stringify(listaInterrupcao),
  interrupcoes("INT").map((chamada) => chamada.corpo.length).join());
conferir("um bloco de retorno por parte, com a faixa de itens",
  blocosDoRetorno().map((bloco) => bloco.querySelector("header .mono").textContent).join(" | ") === "Itens 1 a 50 de 120 | Itens 51 a 100 de 120 | Itens 101 a 120 de 120",
  blocosDoRetorno().map((bloco) => bloco.querySelector("header .mono").textContent).join(" | "));
conferir("barra de progresso termina em 100%", document.querySelector('.tela[data-rota="interromper"] .progress-fill')?.style.width === "100%",
  document.querySelector('.tela[data-rota="interromper"] .progress-fill')?.style.width);
clicar("Copiar retorno");
await aguardarAte(() => copiados.length > 0, 1000);
conferir("copiar retorno inclui todas as partes",
  ["Itens 1 a 50 de 120", "Itens 51 a 100 de 120", "Itens 101 a 120 de 120"].every((rotulo) => copiados.at(-1)?.includes(rotulo)), copiados.at(-1));

await iniciarLote("interromper", idsDeInterrupcao("UMA", 50), "Executar");
await aguardarAte(() => !document.getElementById("confirmModal").hidden, 1000);
conferir("com uma parte só, a confirmação não fala em requisições",
  document.getElementById("confirmMessage").textContent.endsWith("Itens informados: 50."), document.getElementById("confirmMessage").textContent);
document.getElementById("confirmOk").click();
await aguardarAte(() => !emExecucao() && interrupcoes("UMA").length === 1 && blocosDoRetorno().length === 1);
conferir("com uma parte só, um POST e o rótulo de sempre",
  interrupcoes("UMA").length === 1 && blocosDoRetorno()[0]?.querySelector("header .mono").textContent === "50 item(ns) enviados");

prenderChamadas((url, corpo) => url.endsWith("/nfse/interromper") && corpo?.[0]?.startsWith("CAN"));
await iniciarLote("interromper", idsDeInterrupcao("CAN", 120), "Executar");
await confirmar();
await aguardarAte(() => interrupcoes("CAN").length === 1);
const telaInterromper = document.querySelector('.tela[data-rota="interromper"]');
telaInterromper.querySelector(".exec-buttons .btn-danger").click();
await aguardarAte(() => !emExecucao());
await esperar(50);
const naoEnviados = [...telaInterromper.querySelectorAll(".linha-resultado.erro")].map((linha) => linha.textContent);
conferir("cancelar depois da primeira parte não envia as seguintes", interrupcoes("CAN").length === 1, String(interrupcoes("CAN").length));
conferir("partes não enviadas aparecem como falha no retorno",
  naoEnviados.length === 1 && naoEnviados[0] === "Itens 51 a 120 de 120Não enviados: execução cancelada", naoEnviados.join(" | "));
soltarChamadas();

console.log("\n== NFS-e por chave e DPS nos dois ambientes da produção ==");
const cartaoDoAmbiente = () => [...document.querySelectorAll(".card")].find((cartaoDaTela) => cartaoDaTela.textContent.includes("Ambiente do Nacional"));
const consultarNoNacional = async (id, lista, { ambiente = "producao", campos = {} } = {}) => {
  await abrirTela(id);
  const seletor = cartaoDoAmbiente().querySelector("select");
  seletor.value = ambiente;
  seletor.dispatchEvent(new dom.window.Event("change"));
  document.querySelector(".tela textarea").value = lista.join("\n");
  document.querySelector(".tela textarea").dispatchEvent(new dom.window.Event("input"));
  for (const [rotulo, valor] of Object.entries(campos)) {
    const campoDoNacional = campoDaTela(rotulo);
    campoDoNacional.value = valor;
    campoDoNacional.dispatchEvent(new dom.window.Event("input"));
  }
  const antes = chamadas.length;
  clicar("Consultar");
  await aguardarAte(() => !emExecucao() && document.querySelectorAll(".tela .retorno").length === lista.length);
  return chamadas.slice(antes).filter((chamada) => chamada.url === "api/proxy").map((chamada) => chamada.corpo.url);
};
const linhasDoRetorno = () => [...document.querySelectorAll(".tela .retorno-consulta p")].map((linha) => linha.textContent);
const enderecosNaProducao = (caminho) => ["SefinNacional", "v2"].map((ambiente) => `https://sefin.nfse.gov.br/${ambiente}/${caminho}`);
const chaveFicticia = ["4115200", "2", "2", "12345678000195", "1".padStart(13, "0"), "2612", "123456789", "2"].join("");
const cnpjComLetras = ["12ABC345", "01DE35"].join("");
const chaveComLetras = ["4115200", "2", "2", cnpjComLetras, "1".padStart(13, "0"), "2612", "00001", "A1B2", "6"].join("");
const naProducao = await consultarNoNacional("nfse-chave", [chaveFicticia]);
conferir("produção: ambiente 1 e, sem a nota nele, o /v2", naProducao.join(" ") === enderecosNaProducao(`nfse/${chaveFicticia}`).join(" "), naProducao.join(" "));
conferir("Retorno diz a resposta e o endereço de cada ambiente", linhasDoRetorno().join(" | ") === [
  "Ambiente 1 (leiaute 1.01): HTTP 404", `GET https://sefin.nfse.gov.br/SefinNacional/nfse/${chaveFicticia}`,
  "Ambiente 2 (leiaute 1.02): HTTP 200", `GET https://sefin.nfse.gov.br/v2/nfse/${chaveFicticia}`
].join(" | "), linhasDoRetorno().join(" | "));
conferir("um bloco só, com o status e o corpo do ambiente que achou a nota",
  document.querySelector(".tela .retorno .badge").textContent === "HTTP 200" && document.querySelector(".tela .retorno textarea").value.includes("ambiente 2"));
clicar("Copiar retorno");
await aguardarAte(() => copiados.at(-1)?.startsWith(chaveFicticia), 1000);
conferir("copiar o Retorno leva o status de cada ambiente",
  copiados.at(-1)?.startsWith(`${chaveFicticia}\nAmbiente 1 (leiaute 1.01): HTTP 404\nAmbiente 2 (leiaute 1.02): HTTP 200\n{`), copiados.at(-1));
const chaveDoXml = await consultarNoNacional("nfse-chave", [`NFS${chaveFicticia}`]);
conferir("chave colada com o prefixo do XML vai só com as 50 posições aos dois ambientes", chaveDoXml.join(" ") === enderecosNaProducao(`nfse/${chaveFicticia}`).join(" "), chaveDoXml.join(" "));
const soNoAmbiente2 = await consultarNoNacional("nfse-chave", [chaveComLetras]);
conferir("chave com letras vai direto ao /v2, porque o ambiente 1 recusa letras", soNoAmbiente2.join(" ") === `https://sefin.nfse.gov.br/v2/nfse/${chaveComLetras}`
  && linhasDoRetorno().join(" | ") === `Ambiente 2 (leiaute 1.02): HTTP 200 | GET https://sefin.nfse.gov.br/v2/nfse/${chaveComLetras}`, `${soNoAmbiente2.join(" ")} ${linhasDoRetorno().join(" | ")}`);
const naRestrita = await consultarNoNacional("nfse-chave", [chaveFicticia], { ambiente: "restrita" });
conferir("produção restrita: uma consulta só, sem /v2 e sem rótulo de ambiente",
  naRestrita.join(" ") === `https://sefin.producaorestrita.nfse.gov.br/SefinNacional/nfse/${chaveFicticia}` && linhasDoRetorno().join() === `GET ${naRestrita[0]}`
    && document.querySelector(".tela .retorno .badge").textContent === "HTTP 404", `${naRestrita.join(" ")} ${linhasDoRetorno().join(" | ")}`);
const identificadorFicticio = ["4115200", "2", "12345678000195", "00001", "1".padStart(15, "0")].join("");
const comPrefixo = await consultarNoNacional("dps", [`DPS${identificadorFicticio}`]);
conferir("DPS colada com o prefixo do XML vai só com os 42 números aos dois ambientes",
  comPrefixo.join(" ") === enderecosNaProducao(`dps/${identificadorFicticio}`).join(" "), comPrefixo.join(" "));
conferir("Retorno mostra a DPS como foi digitada", document.querySelector(".tela .retorno header .mono").textContent === `DPS${identificadorFicticio}`);
const identificadorComLetras = ["4115200", "2", cnpjComLetras, "00001", "1".padStart(15, "0")].join("");
const dpsComLetras = await consultarNoNacional("dps", [`DPS${identificadorComLetras}`]);
conferir("DPS com letras no CNPJ vai direto ao /v2, sem o prefixo", dpsComLetras.join(" ") === `https://sefin.nfse.gov.br/v2/dps/${identificadorComLetras}`, dpsComLetras.join(" "));
const letrasNaRestrita = await consultarNoNacional("nfse-chave", [chaveComLetras], { ambiente: "restrita" });
conferir("produção restrita aceita letras e recebe a chave com elas",
  letrasNaRestrita.join(" ") === `https://sefin.producaorestrita.nfse.gov.br/SefinNacional/nfse/${chaveComLetras}`, letrasNaRestrita.join(" "));

console.log("\n== parâmetros municipais: serviços e benefício ==");
const servicosDoMunicipio = await consultarNoNacional("servicos-municipio", ["3106200"], { campos: { "Data de competência": "2026-12-01" } });
conferir("serviços do município pela data de competência", servicosDoMunicipio.join() === "https://adn.nfse.gov.br/parametrizacao/3106200/2026-12-01/servicos", servicosDoMunicipio.join());
const beneficios = await consultarNoNacional("beneficio", ["31062000100001", "31062000100002"], { campos: { "Código IBGE do município": "3106200", "Competência": "2026-12" } });
conferir("benefício pelo número, uma consulta por número da lista",
  beneficios.sort().join() === ["31062000100001", "31062000100002"].map((numero) => `https://adn.nfse.gov.br/parametrizacao/3106200/${numero}/2026-12/beneficio`).join(), beneficios.join());

console.log("\n== destino da API Key em todos os fluxos ==");
const comChave = chamadas.filter((c) => c.chave);
conferir("toda chamada com API Key vai só para a API PlugNotas",
  comChave.length > 0 && comChave.every((c) => new URL(c.url).origin === "https://api.plugnotas.com.br"),
  comChave.filter((c) => !c.url.startsWith("https://api.plugnotas.com.br/")).map((c) => c.url).join(", "));
conferir("nenhuma chamada ao repasse leva API Key", chamadas.filter((c) => c.url.startsWith("api/proxy")).every((c) => c.chave === null));

console.log(falhas === 0 ? "\nTeste de execução passou." : `\n${falhas} teste(s) falharam.`);
process.exit(falhas === 0 ? 0 : 1);
