import { execFileSync } from "node:child_process";
import { acharDadosSensiveis, arquivosDeChave, arquivosDoEscopo, extrairTextoPdf } from "./sigilo.mjs";

let falhas = 0;
const conferir = (titulo, condicao, extra = "") => {
  if (condicao) console.log(`  ok   ${titulo}`);
  else { console.log(`  FALHA ${titulo} ${extra}`); falhas++; }
};

const HISTORICO_CONHECIDO = new Map([
  ["00a5e69638f8", "testes/certificados/ca.pem: certificado de teste gerado localmente, no Git de 6c89d7b a ee89fec (25 e 26/09/2026)"],
  ["77dd2604dbc9", "testes/certificados/servidor.pem: certificado de teste gerado localmente, no Git de 6c89d7b a ee89fec"],
  ["a549695b3800", "testes/certificados/servidor.key: chave de teste gerada localmente, no Git de 6c89d7b a ee89fec"],
  ["ec9e2f0ff873", "testes/certificados/cliente-legado.pfx: PFX de teste gerado localmente, no Git de 6c89d7b a ee89fec"],
  ["8b1eb7ce4fb5", "testes/certificados/cliente-moderno.pfx: PFX de teste gerado localmente, no Git de 6c89d7b a ee89fec"],
  ["7907ef3c8b2f", "js/telas/resolve.js: dois IDs no formato do Mongo no exemplo do campo, de 008cec0 a 9923e37 (23 a 25/09/2026); origem a confirmar"],
  ["e0cf7507820c", "testes/teste-certificado.mjs: CNPJ sem fonte pública, de 6c89d7b a 9923e37 (25/09/2026)"],
  ["da580792d4e7", "testes/teste-execucao.mjs: CNPJ e dois e-mails sem fonte pública, de 6c89d7b a ce20f08 (25/09/2026)"],
  ["d86512fbeb66", "testes/teste-execucao.mjs: CNPJ e dois e-mails sem fonte pública, de ce20f08 a 9923e37 (25/09/2026)"],
  ["c0d223f2ff4b", "testes/teste.mjs: CPF sem fonte registrada, de 6c89d7b a ce20f08 (25/09/2026)"],
  ["7cbeef76f3d4", "testes/teste.mjs: CPF sem fonte registrada, de ce20f08 a 9923e37 (25/09/2026)"]
]);

const PADROES_DE_HASH = ["hexadecimal longo", "base64 longo"];
const LINHA_DE_HASH_PUBLICO = /^\s*(?:integridade: "sha384-[A-Za-z0-9+/]{64}",?|const SHA256_FORGE = "[0-9a-f]{64}";|(?:-\s+)?uses: [A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+@[0-9a-f]{40})\s*$/;

const git = (argumentos, entrada) => execFileSync("git", argumentos, { input: entrada, maxBuffer: 1 << 30 });

function objetosDoHistorico() {
  const caminhos = new Map();
  for (const linha of git(["rev-list", "--all", "--objects"]).toString("utf8").split("\n")) {
    const separador = linha.indexOf(" ");
    if (separador > 0 && !caminhos.has(linha.slice(0, separador))) caminhos.set(linha.slice(0, separador), linha.slice(separador + 1).trim());
  }
  const tipos = git(["cat-file", "--batch-check"], [...caminhos.keys()].join("\n")).toString("utf8").split("\n").filter(Boolean);
  return tipos.map((linha) => linha.split(" ")).filter(([, tipo]) => tipo === "blob").map(([sha]) => ({ sha, caminho: caminhos.get(sha) }));
}

function lerConteudos(blobs) {
  const saida = git(["cat-file", "--batch"], blobs.map((blob) => blob.sha).join("\n"));
  const conteudos = new Map();
  let posicao = 0;
  while (posicao < saida.length) {
    const fimDoCabecalho = saida.indexOf(10, posicao);
    const [sha, , tamanho] = saida.subarray(posicao, fimDoCabecalho).toString("utf8").split(" ");
    const inicio = fimDoCabecalho + 1;
    conteudos.set(sha, saida.subarray(inicio, inicio + Number(tamanho)));
    posicao = inicio + Number(tamanho) + 1;
  }
  return conteudos;
}

const ehManualEmPdf = (caminho) => /\.pdf$/i.test(caminho) && !caminho.startsWith("fontes/");

console.log("\n== dados sensíveis em todo o histórico do Git ==");
const hexadecimalSintetico = "0123456789abcdef".repeat(4);
const hashDaIntegridade = `sha384-${"AbCd0123".repeat(8)}`;
const linhasPublicas = [
  `  integridade: "${hashDaIntegridade}",`,
  `const SHA256_FORGE = "${hexadecimalSintetico}";`,
  `        uses: actions/checkout@${hexadecimalSintetico.slice(0, 40)}`,
  `      - uses: actions/setup-node@${hexadecimalSintetico.slice(0, 40)}`
];
const linhasComSegredo = [
  `const token = "${hexadecimalSintetico}";`,
  `const SHA256_FORGE = "${hexadecimalSintetico}"; const outro = "${hexadecimalSintetico}";`,
  `        uses: actions/checkout@${hexadecimalSintetico.slice(0, 40)} ${hexadecimalSintetico}`,
  `        run: echo ${hexadecimalSintetico}`,
  `  integridade: "${hashDaIntegridade}", segredo: "${hexadecimalSintetico}"`
];
conferir("controle: exceção de hash aceita só as linhas do forge e dos pins das actions",
  linhasPublicas.every((linha) => LINHA_DE_HASH_PUBLICO.test(linha)) && !linhasComSegredo.some((linha) => LINHA_DE_HASH_PUBLICO.test(linha)),
  [...linhasPublicas.filter((linha) => !LINHA_DE_HASH_PUBLICO.test(linha)), ...linhasComSegredo.filter((linha) => LINHA_DE_HASH_PUBLICO.test(linha))].join(" | "));
conferir("controle: a varredura acusa o hexadecimal fora das linhas de exceção",
  linhasComSegredo.every((linha) => acharDadosSensiveis(linha).some((achado) => PADROES_DE_HASH.includes(achado.padrao))));

const raso = git(["rev-parse", "--is-shallow-repository"]).toString("utf8").trim();
conferir("histórico completo, sem clone raso (no CI, fetch-depth 0 ou GIT_DEPTH 0)", raso === "false", `is-shallow-repository: ${raso}`);
const blobs = objetosDoHistorico();
const commits = Number(git(["rev-list", "--all", "--count"]).toString("utf8").trim());
conferir(`histórico lido (${commits} commits, ${blobs.length} versões de arquivo)`, commits > 0 && blobs.length > 0);

const curto = (sha) => sha.slice(0, 12);
const conhecido = (sha) => HISTORICO_CONHECIDO.has(curto(sha));
const chavesNoHistorico = blobs.filter(({ caminho }) => arquivosDeChave([caminho]).length > 0);
const chavesNovas = chavesNoHistorico.filter(({ sha }) => !conhecido(sha));
conferir("nenhum .pfx, .p12, .key ou .pem novo no histórico", chavesNovas.length === 0,
  chavesNovas.map(({ sha, caminho }) => `${caminho} (${curto(sha)})`).join(", "));

const paraLer = blobs.filter(({ caminho }) => ehManualEmPdf(caminho) || arquivosDoEscopo([caminho]).length > 0);
const conteudos = lerConteudos(paraLer);
const achados = paraLer.flatMap(({ sha, caminho }) => {
  const conteudo = conteudos.get(sha) || Buffer.alloc(0);
  const texto = ehManualEmPdf(caminho) ? extrairTextoPdf(conteudo).texto : conteudo.toString("utf8");
  const linhas = texto.split(/\r?\n/);
  return acharDadosSensiveis(texto)
    .filter((achado) => !(PADROES_DE_HASH.includes(achado.padrao) && LINHA_DE_HASH_PUBLICO.test(linhas[achado.linha - 1] || "")))
    .map((achado) => ({ sha, caminho, ...achado }));
});
const achadosNovos = achados.filter(({ sha }) => !conhecido(sha));
conferir(`nenhum ID, chave, token, CNPJ, CPF ou e-mail novo no histórico (${paraLer.length} versões lidas)`, achadosNovos.length === 0,
  achadosNovos.map(({ caminho, sha, linha, padrao, valor }) => `\n       ${caminho}:${linha} (${curto(sha)}) ${padrao} ${valor}`).join(""));

const shasLidos = new Set(blobs.map(({ sha }) => curto(sha)));
const conhecidosAusentes = [...HISTORICO_CONHECIDO.keys()].filter((sha) => !shasLidos.has(sha));
const conhecidosPresentes = HISTORICO_CONHECIDO.size - conhecidosAusentes.length;
console.log(`       ${conhecidosPresentes} versão(ões) antiga(s) com dado sensível ainda no histórico, à espera do expurgo (plano em docs/governanca/dados-e-lgpd.md).`);
if (conhecidosAusentes.length) console.log(`       Fora do histórico, podem sair de HISTORICO_CONHECIDO: ${conhecidosAusentes.join(", ")}.`);

console.log(falhas === 0 ? "\nVarredura do histórico passou." : `\n${falhas} teste(s) falharam.`);
process.exit(falhas === 0 ? 0 : 1);
