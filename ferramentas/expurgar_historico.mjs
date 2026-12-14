import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { git, contarCommits, varrerHistorico, varrerMensagens } from "../testes/historico.mjs";

export const VERSAO_DO_FILTER_REPO = "2.47.0";
export const PASTA_REMOVIDA = "testes/certificados/";
export const SUBSTITUTO = "VALOR_REMOVIDO";

const USO = [
  "Uso: node ferramentas/expurgar_historico.mjs <origem>",
  "",
  "<origem> é o endereço do repositório no GitHub ou, só para ensaio, a pasta de um clone.",
  "Antes de rodar com o endereço, mescle ou feche os pull requests abertos e pare pushes e sessões na nuvem até o fim.",
  `A ferramenta faz um clone espelho novo numa pasta temporária e roda o git filter-repo ${VERSAO_DO_FILTER_REPO} no modo`,
  `de remoção de dado sensível: tira do histórico a pasta ${PASTA_REMOVIDA} e troca por ${SUBSTITUTO}, nos arquivos e nas`,
  "mensagens de commit, cada dado que a varredura do histórico acusa, sem mostrar os valores. Depois confere o resultado",
  "e mostra o comando do push forçado e os dados do chamado ao suporte do GitHub. Ela nunca publica nada."
].join("\n");

const dentroDaPastaRemovida = (caminho) => caminho.startsWith(PASTA_REMOVIDA);
const ondeEsta = ({ caminho, sha }) => caminho || `mensagem do commit ${sha}`;

export function planejarExpurgo({ chaves, achados, mensagens = [] }) {
  const problemas = chaves.filter(({ caminho }) => !dentroDaPastaRemovida(caminho))
    .map(({ caminho }) => `arquivo de chave fora de ${PASTA_REMOVIDA}: ${caminho}`);
  const restantes = achados.filter(({ caminho }) => !dentroDaPastaRemovida(caminho));
  restantes.filter(({ emPdf }) => emPdf).forEach(({ caminho, padrao }) => problemas.push(`${padrao} dentro de PDF: ${caminho}`));
  const emTexto = [...restantes.filter(({ emPdf }) => !emPdf), ...mensagens];
  emTexto.filter(({ tamanho }) => !tamanho).forEach((achado) => problemas.push(`${achado.padrao} sem posição exata: ${ondeEsta(achado)}`));
  const valores = [...new Set(emTexto.filter(({ tamanho }) => tamanho).map((achado) => achado.bruto()))]
    .filter(Boolean)
    .sort((primeiro, segundo) => segundo.length - primeiro.length);
  const removerPasta = chaves.length > 0 || achados.some(({ caminho }) => dentroDaPastaRemovida(caminho));
  return { valores, problemas, removerPasta };
}

export function textoDasSubstituicoes(valores) {
  return valores.map((valor) => `literal:${valor}==>${SUBSTITUTO}\n`).join("");
}

export const argumentosDoClone = (origem, espelho) => ["clone", "--quiet", "--no-local", "--mirror", origem, espelho];

export const argumentosDoFilterRepo = (arquivoDeSubstituicoes) => [
  "filter-repo", "--sensitive-data-removal", "--invert-paths", "--path", PASTA_REMOVIDA,
  "--replace-text", arquivoDeSubstituicoes, "--replace-message", arquivoDeSubstituicoes
];

export function relatorioDoFilterRepo(pastaDoRelatorio) {
  const linhasDe = (nome) => {
    const arquivo = path.join(pastaDoRelatorio, nome);
    return existsSync(arquivo) ? readFileSync(arquivo, "utf8").split(/\r?\n/).map((linha) => linha.trim()).filter(Boolean) : [];
  };
  return {
    pullRequestsAfetados: linhasDe("changed-refs").filter((referencia) => /^refs\/pull\/\d+\/head$/.test(referencia)).length,
    primeirosCommitsAlterados: linhasDe("first-changed-commits").map((linha) => linha.split(/\s+/)[0])
  };
}

function arvoresDasReferencias(pasta) {
  const referencias = git(pasta, ["for-each-ref", "--format=%(refname)", "refs/heads", "refs/tags"]).toString("utf8").split("\n").filter(Boolean);
  return new Map(referencias.map((referencia) => [referencia, git(pasta, ["rev-parse", `${referencia}^{tree}`]).toString("utf8").trim()]));
}

function referenciasComDado(pasta, referencias, shasMarcados) {
  return new Set([...referencias].filter((referencia) => git(pasta, ["ls-tree", "-r", referencia]).toString("utf8").split("\n").filter(Boolean)
    .some((linha) => {
      const [cabecalho, caminho = ""] = linha.split("\t");
      return shasMarcados.has(cabecalho.split(" ")[2]) || dentroDaPastaRemovida(caminho);
    })));
}

const ehEndereco = (origem) => /^(?:https?:\/\/|ssh:\/\/|git@)/.test(origem);

function filterRepoDisponivel() {
  try {
    execFileSync("git", ["filter-repo", "--version"], { stdio: "pipe" });
    return true;
  } catch {
    return false;
  }
}

function mostrarProximosPassos(origem, espelho, pastaDeTrabalho, relatorio) {
  console.log("\nA nota do filter-repo sobre apagar branches fora de refs/remotes não vale aqui: no espelho, esses branches são os que vão para o GitHub.");
  console.log("\nPróximos passos, feitos por uma pessoa (a ferramenta não publica nada):");
  console.log(ehEndereco(origem)
    ? [
      `1. Publicar: git -C "${espelho}" push --force --mirror origin`,
      "   Repita até só falharem as refs/pull/*: o GitHub não deixa reescrever pull requests."
    ].join("\n")
    : "1. A origem é uma pasta local: este espelho serve só de ensaio e ficou sem o remote origin. Para publicar, rode de novo com o endereço do repositório no GitHub.");
  console.log([
    "2. Se pull requests ou o cache do GitHub ainda mostrarem as versões antigas, abra chamado no suporte do GitHub com",
    `   dono e nome do repositório, pull requests afetados (${relatorio.pullRequestsAfetados}), primeiros commits alterados`,
    `   (${relatorio.primeirosCommitsAlterados.join(", ") || "nenhum"}) e o tipo do dado, sem os valores.`,
    "3. Apague e clone de novo todo clone antigo, nas máquinas e nas sessões na nuvem, sem fazer push dele. Branch criado",
    "   sobre o histórico antigo é refeito com rebase, nunca com merge.",
    "4. No clone novo, tire as entradas de HISTORICO_CONHECIDO em testes/teste-historico.mjs, rode o npm test e registre o",
    "   expurgo em docs/governanca/dados-e-lgpd.md.",
    `5. Apague a pasta temporária: ${pastaDeTrabalho}`
  ].join("\n"));
}

export function naPastaDeTrabalho(acao, prefixo = "expurgo-") {
  const pastaDeTrabalho = mkdtempSync(path.join(tmpdir(), prefixo));
  let desfecho = { codigo: 1, manterPasta: false };
  try {
    desfecho = acao(pastaDeTrabalho);
    return desfecho.codigo;
  } finally {
    if (!desfecho.manterPasta) rmSync(pastaDeTrabalho, { recursive: true, force: true });
  }
}

function expurgar(origem) {
  if (!filterRepoDisponivel()) {
    console.log(`git filter-repo não encontrado. Instale com: python -m pip install git-filter-repo==${VERSAO_DO_FILTER_REPO}`);
    return 2;
  }
  return naPastaDeTrabalho((pastaDeTrabalho) => expurgarNoEspelho(origem, pastaDeTrabalho));
}

function expurgarNoEspelho(origem, pastaDeTrabalho) {
  const espelho = path.join(pastaDeTrabalho, "espelho.git");
  execFileSync("git", argumentosDoClone(origem, espelho), { stdio: "inherit" });

  const antes = { ...varrerHistorico(espelho), mensagens: varrerMensagens(espelho).achados };
  const plano = planejarExpurgo(antes);
  if (plano.problemas.length) {
    console.log(`Expurgo interrompido; resolva à mão antes:\n- ${plano.problemas.join("\n- ")}`);
    return { codigo: 1, manterPasta: false };
  }
  if (!plano.removerPasta && plano.valores.length === 0) {
    console.log("Nada a expurgar: a varredura do histórico não acusa nada.");
    return { codigo: 0, manterPasta: false };
  }

  const shasMarcados = new Set([...antes.chaves, ...antes.achados].map(({ sha }) => sha));
  const arvoresAntes = arvoresDasReferencias(espelho);
  const comDado = referenciasComDado(espelho, arvoresAntes.keys(), shasMarcados);
  const commitsAntes = contarCommits(espelho);
  const pastaDasSubstituicoes = mkdtempSync(path.join(tmpdir(), "expurgo-substituicoes-"));
  const arquivoDeSubstituicoes = path.join(pastaDasSubstituicoes, "substituicoes.txt");
  try {
    writeFileSync(arquivoDeSubstituicoes, textoDasSubstituicoes(plano.valores), { mode: 0o600 });
    execFileSync("git", ["-C", espelho, ...argumentosDoFilterRepo(arquivoDeSubstituicoes)], { stdio: "inherit" });
  } finally {
    rmSync(pastaDasSubstituicoes, { recursive: true, force: true });
  }
  if (!ehEndereco(origem)) git(espelho, ["remote", "remove", "origin"]);

  const depois = varrerHistorico(espelho);
  const mensagensDepois = varrerMensagens(espelho);
  const arvoresDepois = arvoresDasReferencias(espelho);
  const mudaramSemMotivo = [...arvoresAntes].filter(([referencia, arvore]) => !comDado.has(referencia) && arvoresDepois.get(referencia) !== arvore)
    .map(([referencia]) => referencia);
  const conferencias = [
    ["nenhum dado acusado nem arquivo de chave no histórico expurgado", depois.achados.length === 0 && depois.chaves.length === 0,
      `${depois.achados.length} achado(s), ${depois.chaves.length} arquivo(s) de chave`],
    ["nenhum dado acusado nas mensagens de commit", mensagensDepois.achados.length === 0, `${mensagensDepois.achados.length} achado(s)`],
    ["versão atual dos branches e tags sem dado acusado continua igual", mudaramSemMotivo.length === 0, mudaramSemMotivo.join(", ")],
    ["nenhum branch ou tag sumiu", [...arvoresAntes.keys()].every((referencia) => arvoresDepois.has(referencia)), ""]
  ];
  conferencias.forEach(([titulo, ok, detalhe]) => console.log(`  ${ok ? "ok   " : "FALHA"} ${titulo}${ok ? "" : ` (${detalhe})`}`));
  if (conferencias.some(([, ok]) => !ok)) {
    console.log(`\nO espelho não passou na conferência e não deve ser publicado: ${espelho}`);
    console.log(`Examine e apague a pasta temporária: ${pastaDeTrabalho}`);
    return { codigo: 1, manterPasta: true };
  }

  console.log(`\nEspelho expurgado e conferido: ${espelho}`);
  console.log(`Commits: ${commitsAntes} antes, ${contarCommits(espelho)} depois. Valores trocados: ${plano.valores.length}. Pasta removida: ${PASTA_REMOVIDA}`);
  console.log(`Branches e tags com dado acusado na versão atual, alterados como esperado: ${[...comDado].join(", ") || "nenhum"}.`);
  mostrarProximosPassos(origem, espelho, pastaDeTrabalho, relatorioDoFilterRepo(path.join(espelho, "filter-repo")));
  return { codigo: 0, manterPasta: true };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const origem = process.argv[2];
  if (!origem || origem === "--ajuda") {
    console.log(USO);
    process.exit(2);
  }
  process.exit(expurgar(origem));
}
