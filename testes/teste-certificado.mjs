import forge from "node-forge";
import https from "node:https";
import tls from "node:tls";
import { generateKeyPairSync } from "node:crypto";
import { readFileSync } from "node:fs";

globalThis.forge = forge;
const { lerCertificado, titularParaLog } = await import("../js/certificado.js");
const { consultarNacional, dicaDoErro } = await import("../api/proxy.js");

let falhas = 0;
const conferir = (titulo, condicao, extra = "") => {
  if (condicao) console.log(`  ok   ${titulo}`);
  else { console.log(`  FALHA ${titulo} ${extra}`); falhas++; }
};
const pasta = "./testes/certificados/";
const pfxLegado = readFileSync(`${pasta}cliente-legado.pfx`);

console.log("\n== leitura do certificado ==");
let motivoNativo = "";
try { tls.createSecureContext({ pfx: pfxLegado, passphrase: "senha123" }); } catch (erro) { motivoNativo = erro.message; }
conferir("o Node sozinho não abre o PFX legado", Boolean(motivoNativo), "abriu sem erro");
console.log(`       motivo no Node: ${motivoNativo}`);
const legado = lerCertificado(pfxLegado, "senha123");
conferir("abre o PFX legado (RC2-40, formato comum de A1)", legado.titular === "EMPRESA TESTE LTDA:12345678000195", legado.titular);
conferir("abre o PFX moderno", lerCertificado(readFileSync(`${pasta}cliente-moderno.pfx`), "senha123").titular === "EMPRESA TESTE LTDA:12345678000195");
conferir("chave convertida para PEM", legado.chave.startsWith("-----BEGIN RSA PRIVATE KEY-----"));
conferir("CPF do titular (e-CPF) mascarado no log", titularParaLog("PESSOA DE TESTE:12345678909") === "PESSOA DE TESTE:***.456.789-**", titularParaLog("PESSOA DE TESTE:12345678909"));
conferir("CNPJ do titular (e-CNPJ) e titular sem documento ficam como estão",
  titularParaLog("EMPRESA TESTE LTDA:12345678000195") === "EMPRESA TESTE LTDA:12345678000195" && titularParaLog("sem nome") === "sem nome");
conferir("cadeia com titular e autoridade", legado.certificado.split("-----BEGIN CERTIFICATE-----").length === 3);
conferir("validade lida", legado.validoAte > new Date() && !legado.vencido);
let senhaErrada = "";
try { lerCertificado(pfxLegado, "errada"); } catch (erro) { senhaErrada = erro.message; }
conferir("senha errada explicada", senhaErrada.startsWith("Senha incorreta"), senhaErrada);

console.log("\n== servidor que exige certificado, como o Nacional ==");
const servidor = https.createServer({
  key: readFileSync(`${pasta}servidor.key`),
  cert: readFileSync(`${pasta}servidor.pem`),
  ca: readFileSync(`${pasta}ca.pem`),
  requestCert: true,
  rejectUnauthorized: true
}, (pedido, resposta) => {
  resposta.setHeader("Content-Type", "application/json");
  resposta.end(JSON.stringify({ titular: pedido.socket.getPeerCertificate()?.subject?.CN || "", caminho: pedido.url }));
});
await new Promise((pronto) => servidor.listen(0, pronto));
const endereco = `https://localhost:${servidor.address().port}/cnc/consulta/cad?codMunicipio=3504107&inscricaoFederal=12345678000195`;

const comCertificado = await consultarNacional(endereco, { chave: legado.chave, certificado: legado.certificado });
const corpo = JSON.parse(comCertificado.corpo.toString("utf8"));
conferir("com certificado responde 200", comCertificado.status === 200, String(comCertificado.status));
conferir("servidor recebeu o certificado do consultor", corpo.titular === "EMPRESA TESTE LTDA:12345678000195", JSON.stringify(corpo));
conferir("consulta do contribuinte chega com IBGE e CNPJ", corpo.caminho === "/cnc/consulta/cad?codMunicipio=3504107&inscricaoFederal=12345678000195");
conferir("tipo do retorno repassado", comCertificado.tipo === "application/json");

const certificadoQueOServidorNaoAceita = () => {
  const { privateKey: chave } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" }
  });
  const privada = forge.pki.privateKeyFromPem(chave);
  const titular = [{ name: "commonName", value: "CERTIFICADO FORA DA CADEIA DO SERVIDOR" }];
  const certificado = forge.pki.createCertificate();
  certificado.publicKey = forge.pki.setRsaPublicKey(privada.n, privada.e);
  certificado.serialNumber = "09";
  certificado.validity.notBefore = new Date();
  certificado.validity.notAfter = new Date(Date.now() + 24 * 60 * 60 * 1000);
  certificado.setSubject(titular);
  certificado.setIssuer(titular);
  certificado.sign(privada, forge.md.sha256.create());
  return { chave, certificado: forge.pki.certificateToPem(certificado) };
};
let erroRecusado = null;
try { await consultarNacional(endereco, certificadoQueOServidorNaoAceita()); } catch (erro) { erroRecusado = erro; }
conferir("certificado fora da cadeia aceita pelo servidor derruba a conexão", Boolean(erroRecusado));
console.log(`       erro com certificado recusado: ${erroRecusado?.code} ${erroRecusado?.message}`);
conferir("a dica aponta o certificado enviado", dicaDoErro(erroRecusado).includes("mesmo com o certificado enviado"), dicaDoErro(erroRecusado));
servidor.close();

console.log(falhas === 0 ? "\nTeste do certificado passou." : `\n${falhas} teste(s) falharam.`);
process.exit(falhas === 0 ? 0 : 1);
