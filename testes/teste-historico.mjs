import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { acharDadosSensiveis } from "./sigilo.mjs";
import {
  PADROES_DE_HASH, LINHA_DE_HASH_PUBLICO, git, historicoRaso, contarCommits, varrerHistorico, varrerMensagens, achadosNaMensagem
} from "./historico.mjs";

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

console.log("\n== dados sensíveis em todo o histórico do Git ==");
const hexadecimalSintetico = "0123456789abcdef".repeat(4);
const hashDaIntegridade = `sha384-${"AbCd0123".repeat(8)}`;
const linhasPublicas = [
  `  integridade: "${hashDaIntegridade}",`,
  `const SHA256_FORGE = "${hexadecimalSintetico}";`,
  `      "sha256": "${hexadecimalSintetico}"`,
  `        uses: actions/checkout@${hexadecimalSintetico.slice(0, 40)}`,
  `      - uses: actions/setup-node@${hexadecimalSintetico.slice(0, 40)}`
];
const linhasComSegredo = [
  `const token = "${hexadecimalSintetico}";`,
  `const SHA256_FORGE = "${hexadecimalSintetico}"; const outro = "${hexadecimalSintetico}";`,
  `      "sha256": "${hexadecimalSintetico}", "token": "${hexadecimalSintetico}"`,
  `        uses: actions/checkout@${hexadecimalSintetico.slice(0, 40)} ${hexadecimalSintetico}`,
  `        run: echo ${hexadecimalSintetico}`,
  `  integridade: "${hashDaIntegridade}", segredo: "${hexadecimalSintetico}"`
];
conferir("controle: exceção de hash aceita só as linhas do forge, do manifesto de fontes e dos pins das actions",
  linhasPublicas.every((linha) => LINHA_DE_HASH_PUBLICO.test(linha)) && !linhasComSegredo.some((linha) => LINHA_DE_HASH_PUBLICO.test(linha)),
  [...linhasPublicas.filter((linha) => !LINHA_DE_HASH_PUBLICO.test(linha)), ...linhasComSegredo.filter((linha) => LINHA_DE_HASH_PUBLICO.test(linha))].join(" | "));
conferir("controle: a varredura acusa o hexadecimal fora das linhas de exceção",
  linhasComSegredo.every((linha) => acharDadosSensiveis(linha).some((achado) => PADROES_DE_HASH.includes(achado.padrao))));

const raso = historicoRaso();
conferir("histórico completo, sem clone raso (no CI, fetch-depth 0 ou GIT_DEPTH 0)", !raso, `clone raso: ${raso}`);
const { blobs, chaves: chavesNoHistorico, lidos: paraLer, achados } = varrerHistorico();
const commits = contarCommits();
conferir(`histórico lido (${commits} commits, ${blobs.length} versões de arquivo)`, commits > 0 && blobs.length > 0);

const curto = (sha) => sha.slice(0, 12);
const conhecido = (sha) => HISTORICO_CONHECIDO.has(curto(sha));
const chavesNovas = chavesNoHistorico.filter(({ sha }) => !conhecido(sha));
conferir("nenhum .pfx, .p12, .key ou .pem novo no histórico", chavesNovas.length === 0,
  chavesNovas.map(({ sha, caminho }) => `${caminho} (${curto(sha)})`).join(", "));

const achadosNovos = achados.filter(({ sha }) => !conhecido(sha));
conferir(`nenhum ID, chave, token, CNPJ, CPF ou e-mail novo no histórico (${paraLer.length} versões lidas)`, achadosNovos.length === 0,
  achadosNovos.map(({ caminho, sha, linha, padrao, valor }) => `\n       ${caminho}:${linha} (${curto(sha)}) ${padrao} ${valor}`).join(""));

const shasLidos = new Set(blobs.map(({ sha }) => curto(sha)));
const conhecidosAusentes = [...HISTORICO_CONHECIDO.keys()].filter((sha) => !shasLidos.has(sha));
const conhecidosPresentes = HISTORICO_CONHECIDO.size - conhecidosAusentes.length;
console.log(`       ${conhecidosPresentes} versão(ões) antiga(s) com dado sensível ainda no histórico, à espera do expurgo (plano em docs/governanca/dados-e-lgpd.md).`);
if (conhecidosAusentes.length) console.log(`       Fora do histórico, podem sair de HISTORICO_CONHECIDO: ${conhecidosAusentes.join(", ")}.`);

console.log("\n== dados sensíveis nas mensagens de commit ==");
const commitAtual = git(".", ["rev-parse", "HEAD"]).toString("utf8").trim();
const emailSintetico = ["contato", "empresa.com.br"].join("@");
const mensagemSintetica = [
  "Corrige o exemplo do campo",
  "",
  `Pedido de ${emailSintetico}.`,
  `This reverts commit ${commitAtual}.`,
  `Referência solta ${"0123456789abcdef".repeat(3)}.`,
  `Co-Authored-By: Claude Opus 5.5 <${["noreply", "anthropic.com"].join("@")}>`,
  `Claude-Session: https://claude.ai/code/session_${"01AbCdEfGh".repeat(3)}`
].join("\n");
const achadosSinteticos = achadosNaMensagem(mensagemSintetica, new Set([commitAtual]));
conferir("controle: a varredura das mensagens acusa e-mail e hexadecimal solto, e aceita hash de commit e trailers da IA",
  achadosSinteticos.map(({ padrao }) => padrao).sort().join() === "e-mail,hexadecimal longo"
    && achadosSinteticos.find(({ padrao }) => padrao === "e-mail").bruto() === emailSintetico,
  achadosSinteticos.map(({ linha, padrao }) => `${linha} ${padrao}`).join("; "));
const hashComDigitos = `${"9182736450".repeat(2)}${"abcdef".repeat(3)}ab`;
const achadosNoHashConhecido = achadosNaMensagem(`Desfaz a mudança\n\nThis reverts commit ${hashComDigitos}.`, new Set([hashComDigitos]));
conferir("controle: hash de commit do histórico com 15 ou mais dígitos seguidos não vira achado", achadosNoHashConhecido.length === 0,
  achadosNoHashConhecido.map(({ padrao }) => padrao).join(", "));
const mensagens = varrerMensagens();
conferir(`nenhum ID, chave, token, CNPJ, CPF ou e-mail nas mensagens de commit (${mensagens.lidas} mensagens)`, mensagens.achados.length === 0,
  mensagens.achados.map(({ sha, linha, padrao, valor }) => `\n       ${curto(sha)}:${linha} ${padrao} ${valor}`).join(""));

console.log("\n== planejamento do expurgo (ferramentas/expurgar_historico.mjs) ==");
const {
  planejarExpurgo, textoDasSubstituicoes, argumentosDoClone, argumentosDoFilterRepo, relatorioDoFilterRepo, naPastaDeTrabalho, PASTA_REMOVIDA, SUBSTITUTO
} = await import("../ferramentas/expurgar_historico.mjs");
const plano = planejarExpurgo({ chaves: chavesNoHistorico, achados, mensagens: mensagens.achados });
conferir("expurgo do histórico atual sem pendência manual", plano.problemas.length === 0, plano.problemas.join(" | "));
const substituicoes = textoDasSubstituicoes(plano.valores);
const achadosForaDaPasta = achados.filter(({ caminho }) => !caminho.startsWith(PASTA_REMOVIDA));
conferir("cada dado acusado fora da pasta removida entra nas substituições",
  achadosForaDaPasta.every((achado) => substituicoes.includes(`literal:${achado.bruto()}==>${SUBSTITUTO}\n`)), `${achadosForaDaPasta.length} achado(s)`);
conferir("arquivos de chave do histórico só na pasta removida", chavesNoHistorico.every(({ caminho }) => caminho.startsWith(PASTA_REMOVIDA)));
const planoSintetico = planejarExpurgo({
  chaves: [{ sha: "a", caminho: "outra/chave.pem" }],
  achados: [
    { sha: "b", caminho: "docs/manual.pdf", emPdf: true, tamanho: 5, padrao: "CPF", bruto: () => "valor" },
    { sha: "c", caminho: "js/curto.js", emPdf: false, tamanho: 3, padrao: "e-mail", bruto: () => "abc" },
    { sha: "d", caminho: "js/longo.js", emPdf: false, tamanho: 6, padrao: "e-mail", bruto: () => "abcdef" },
    { sha: "e", caminho: "js/repetido.js", emPdf: false, tamanho: 3, padrao: "e-mail", bruto: () => "abc" },
    { sha: "f", caminho: "js/pem.js", emPdf: false, tamanho: 0, padrao: "chave privada PEM", bruto: () => "" }
  ],
  mensagens: [
    { sha: "g", tamanho: 4, padrao: "e-mail", bruto: () => "wxyz" },
    { sha: "h", tamanho: 3, padrao: "e-mail", bruto: () => "abc" },
    { sha: "i", tamanho: 0, padrao: "chave privada PEM", bruto: () => "" }
  ]
});
conferir("controle: chave fora da pasta, dado em PDF e achado sem posição (arquivo ou mensagem) viram pendência manual",
  planoSintetico.problemas.length === 4 && planoSintetico.problemas.some((problema) => problema.includes("mensagem do commit i")), planoSintetico.problemas.join(" | "));
conferir("controle: valores de arquivos e mensagens, sem repetição e os mais longos primeiro", planoSintetico.valores.join() === "abcdef,wxyz,abc", planoSintetico.valores.join());
const pastasUsadas = [];
const usarPasta = (desfecho) => (pasta) => {
  pastasUsadas.push(pasta);
  writeFileSync(path.join(pasta, "espelho-parcial.txt"), "conteúdo do espelho");
  if (desfecho instanceof Error) throw desfecho;
  return desfecho;
};
let erroRepassado = false;
try {
  naPastaDeTrabalho(usarPasta(new Error("clone falhou")), "teste-expurgo-");
} catch (erro) {
  erroRepassado = erro.message === "clone falhou";
}
const codigoInterrompido = naPastaDeTrabalho(usarPasta({ codigo: 1, manterPasta: false }), "teste-expurgo-");
const codigoPronto = naPastaDeTrabalho(usarPasta({ codigo: 0, manterPasta: true }), "teste-expurgo-");
conferir("pasta temporária do expurgo some na falha e na interrupção, com o erro repassado, e fica só com o espelho pronto ou reprovado",
  erroRepassado && codigoInterrompido === 1 && codigoPronto === 0 && !existsSync(pastasUsadas[0]) && !existsSync(pastasUsadas[1]) && existsSync(pastasUsadas[2]),
  pastasUsadas.map((pasta) => `${pasta}: ${existsSync(pasta)}`).join(", "));
rmSync(pastasUsadas[2], { recursive: true, force: true });
const fonteDoExpurgo = readFileSync("ferramentas/expurgar_historico.mjs", "utf8");
conferir("ferramenta de expurgo nunca executa push: só mostra o comando", !fonteDoExpurgo.includes('"push"') && /push --force --mirror origin/.test(fonteDoExpurgo));
conferir("ferramenta de expurgo trabalha num clone espelho novo em pasta temporária",
  argumentosDoClone("origem", "destino").join(" ") === "clone --quiet --no-local --mirror origem destino" && /mkdtempSync\(path\.join\(tmpdir\(\)/.test(fonteDoExpurgo));
const argumentosDoExpurgo = argumentosDoFilterRepo("substituicoes.txt");
conferir("ferramenta de expurgo usa o modo de remoção de dado sensível, troca também nas mensagens e mantém a trava de clone novo (sem --force)",
  ["--sensitive-data-removal", "--invert-paths", "--replace-text", "--replace-message"].every((opcao) => argumentosDoExpurgo.includes(opcao))
    && !argumentosDoExpurgo.includes("--force") && argumentosDoExpurgo[argumentosDoExpurgo.indexOf("--path") + 1] === PASTA_REMOVIDA,
  argumentosDoExpurgo.join(" "));
const pastaDoRelatorio = mkdtempSync(path.join(tmpdir(), "relatorio-filter-repo-"));
try {
  writeFileSync(path.join(pastaDoRelatorio, "changed-refs"), "refs/heads/main\nrefs/pull/1/head\nrefs/pull/1/merge\nrefs/pull/12/head\n");
  writeFileSync(path.join(pastaDoRelatorio, "first-changed-commits"), "aaa111 bbb222\r\nccc333 ddd444\n");
  const relatorio = relatorioDoFilterRepo(pastaDoRelatorio);
  conferir("relatório para o suporte do GitHub: pull requests afetados e primeiros commits alterados (antigos)",
    relatorio.pullRequestsAfetados === 2 && relatorio.primeirosCommitsAlterados.join() === "aaa111,ccc333", JSON.stringify(relatorio));
  const vazio = relatorioDoFilterRepo(path.join(pastaDoRelatorio, "inexistente"));
  conferir("relatório sem arquivos do filter-repo não quebra", vazio.pullRequestsAfetados === 0 && vazio.primeirosCommitsAlterados.length === 0);
} finally {
  rmSync(pastaDoRelatorio, { recursive: true, force: true });
}

console.log(falhas === 0 ? "\nVarredura do histórico passou." : `\n${falhas} teste(s) falharam.`);
process.exit(falhas === 0 ? 0 : 1);
