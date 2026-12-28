import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { extrairTextoPdf } from "./sigilo.mjs";

let falhas = 0;
const conferir = (titulo, condicao, extra = "") => {
  if (condicao) console.log(`  ok   ${titulo}`);
  else { console.log(`  FALHA ${titulo} ${extra}`); falhas++; }
};

const listarArquivos = (pasta, extensao) => readdirSync(pasta).flatMap((nome) => {
  const caminho = path.join(pasta, nome).replaceAll("\\", "/");
  if (statSync(caminho).isDirectory()) return listarArquivos(caminho, extensao);
  return caminho.endsWith(extensao) ? [caminho] : [];
});

const PODE_PRECEDER_EXPRESSAO_REGULAR = /[=(,:!&|?{};[\n]\s*$|\breturn\s*$/;

function acharComentarios(texto) {
  const achados = [];
  let posicao = 0;
  let aspas = null;
  while (posicao < texto.length) {
    const caractere = texto[posicao];
    if (aspas) {
      if (caractere === "\\") posicao += 2;
      else {
        if (caractere === aspas) aspas = null;
        posicao++;
      }
      continue;
    }
    if (caractere === "\"" || caractere === "'" || caractere === "`") {
      aspas = caractere;
      posicao++;
      continue;
    }
    if (caractere === "/" && (texto[posicao + 1] === "*" || texto[posicao + 1] === "/")) {
      achados.push(texto.slice(0, posicao).split("\n").length);
      const fim = texto[posicao + 1] === "*" ? texto.indexOf("*/", posicao + 2) + 2 : texto.indexOf("\n", posicao);
      posicao = fim <= 0 ? texto.length : fim;
      continue;
    }
    if (caractere === "/" && PODE_PRECEDER_EXPRESSAO_REGULAR.test(texto.slice(Math.max(0, posicao - 20), posicao))) {
      let fim = posicao + 1;
      let dentroDeClasse = false;
      while (fim < texto.length && texto[fim] !== "\n" && (texto[fim] !== "/" || dentroDeClasse)) {
        if (texto[fim] === "\\") fim++;
        else if (texto[fim] === "[") dentroDeClasse = true;
        else if (texto[fim] === "]") dentroDeClasse = false;
        fim++;
      }
      posicao = fim + 1;
      continue;
    }
    posicao++;
  }
  return achados;
}

console.log("\n== sem comentários no código (CLAUDE.md, seção 7) ==");
const exemplosComComentario = ["const a = 1; /* explica */", "// explica\nconst a = 1;", "const a = 1; // explica"];
const exemplosSemComentario = [
  'const url = "https://api.exemplo.invalid/x";',
  'const aceita = "application/json, */*";',
  "const padrao = /\\/\\/|\\/\\*/g;",
  "const caminho = texto.split(/[/\\\\]/);",
  "const divisao = total / partes / 2;"
];
conferir("controle: acusa bloco e linha de comentário", exemplosComComentario.every((exemplo) => acharComentarios(exemplo).length === 1));
conferir("controle: não confunde URL, string, expressão regular e divisão", exemplosSemComentario.every((exemplo) => acharComentarios(exemplo).length === 0),
  JSON.stringify(exemplosSemComentario.filter((exemplo) => acharComentarios(exemplo).length)));
for (const pasta of ["js", "api"]) {
  const comComentario = listarArquivos(pasta, ".js").flatMap((arquivo) =>
    acharComentarios(readFileSync(arquivo, "utf8").replace(/\r\n/g, "\n")).map((linha) => `${arquivo}:${linha}`));
  conferir(`sem comentários em ${pasta}/`, comComentario.length === 0, comComentario.join(", "));
}
const estilos = readFileSync("styles.css", "utf8");
const comentariosNoCss = [...estilos.matchAll(/\/\*/g)].map((achado) => estilos.slice(0, achado.index).split("\n").length);
conferir("sem comentários em styles.css", comentariosNoCss.length === 0, comentariosNoCss.join(", "));
const scriptsPython = [...listarArquivos("ferramentas", ".py"), ...listarArquivos("testes", ".py").filter((arquivo) => !arquivo.includes("node_modules"))];
const linhasDeComentarioPython = scriptsPython.flatMap((arquivo) => readFileSync(arquivo, "utf8").split(/\r?\n/)
  .flatMap((linha, indice) => (/^\s*#/.test(linha) ? [`${arquivo}:${indice + 1}`] : [])));
conferir("sem linhas de comentário nos scripts Python", scriptsPython.length > 0 && linhasDeComentarioPython.length === 0, linhasDeComentarioPython.join(", "));
const gancho = readFileSync(".githooks/pre-push", "utf8");
const modoDoGancho = execFileSync("git", ["ls-files", "-s", ".githooks/pre-push"], { encoding: "utf8" });
conferir("gancho pre-push roda o npm test, com fim de linha LF e permissão de execução",
  gancho.startsWith("#!/bin/sh\n") && gancho.includes("npm test") && modoDoGancho.startsWith("100755")
  && /^\.githooks\/\*\* text eol=lf\r?$/m.test(readFileSync(".gitattributes", "utf8")), modoDoGancho);
const scriptsDeTeste = JSON.parse(readFileSync("testes/package.json", "utf8")).scripts || {};
conferir("npm install em testes/ liga o gancho pre-push (script prepare)", scriptsDeTeste.prepare === "git config core.hooksPath .githooks || exit 0", scriptsDeTeste.prepare);
if (process.env.CI) console.log("  --   gancho pre-push não é conferido no CI");
else {
  const caminhoDosGanchos = spawnSync("git", ["config", "--get", "core.hooksPath"], { encoding: "utf8" }).stdout.trim();
  conferir("gancho pre-push ligado neste clone (core.hooksPath .githooks)", caminhoDosGanchos === ".githooks",
    `core.hooksPath: ${caminhoDosGanchos || "vazio"}. Rode npm install em testes/ ou git config core.hooksPath .githooks`);
}

console.log("\n== pipeline de verificação ==");
const workflow = readFileSync(".github/workflows/verificacao.yml", "utf8").replace(/\r\n/g, "\n");
const gitlab = readFileSync(".gitlab-ci.yml", "utf8").replace(/\r\n/g, "\n");
const usosDeAction = [...workflow.matchAll(/^\s*(?:-\s+)?uses:\s*(\S+)/gm)].map((achado) => achado[1]);
conferir("GitHub Actions: toda action fixada pelo SHA de 40 caracteres",
  usosDeAction.length > 0 && usosDeAction.every((uso) => /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+@[0-9a-f]{40}$/.test(uso)), usosDeAction.join(", "));
conferir("GitHub Actions: token só de leitura e sem credencial gravada no checkout",
  /^permissions:\n  contents: read\n/m.test(workflow) && !/write/.test(workflow)
  && (workflow.match(/actions\/checkout@/g) || []).length === (workflow.match(/persist-credentials: false/g) || []).length);
conferir("GitHub Actions: testes com histórico completo, npm ci sem scripts e auditoria das dependências",
  /fetch-depth: 0/.test(workflow) && /run: npm ci --ignore-scripts/.test(workflow) && /run: npm test$/m.test(workflow)
  && /run: npm audit --audit-level=high/.test(workflow) && /teste_fontes\.py/.test(workflow) && /teste_gerador\.py/.test(workflow));
const versaoDoNode = JSON.parse(readFileSync("package.json", "utf8")).engines.node.replace(".x", "");
conferir("GitHub Actions e GitLab CI na mesma versão do Node do package.json",
  [...workflow.matchAll(/node-version: "(\d+)"/g)].every((achado) => achado[1] === versaoDoNode)
  && [...gitlab.matchAll(/image: node:(\d+)/g)].every((achado) => achado[1] === versaoDoNode), versaoDoNode);
conferir("GitLab CI: SAST, detecção de segredos com histórico e as mesmas verificações",
  gitlab.includes("template: Jobs/SAST.gitlab-ci.yml") && gitlab.includes("template: Jobs/Secret-Detection.gitlab-ci.yml")
  && /SECRET_DETECTION_HISTORIC_SCAN: "true"/.test(gitlab) && /GIT_DEPTH: "0"/.test(gitlab)
  && /- npm ci --ignore-scripts/.test(gitlab) && /- npm test$/m.test(gitlab) && /- npm audit --audit-level=high/.test(gitlab));
const linhasComentadas = [[".github/workflows/verificacao.yml", workflow], [".gitlab-ci.yml", gitlab]]
  .flatMap(([nome, conteudo]) => conteudo.split(/\r?\n/).flatMap((linha, indice) => (/^\s*#/.test(linha) ? [`${nome}:${indice + 1}`] : [])));
conferir("sem comentários nos pipelines", linhasComentadas.length === 0, linhasComentadas.join(", "));
const suitesDoExecutor = readFileSync("testes/executar.mjs", "utf8");
conferir("varredura do histórico roda no npm test", /"teste-historico\.mjs"/.test(suitesDoExecutor));

console.log("\n== versão nos documentos ==");
const { version: versaoDoPainel } = JSON.parse(readFileSync("package.json", "utf8"));
const versaoCitada = (arquivo, formato) => readFileSync(arquivo, "utf8").match(formato)?.[1];
const versoesCitadas = {
  "README.md": versaoCitada("README.md", /badge\/vers%C3%A3o-([\d.]+)-/),
  "docs/governanca/README.md": versaoCitada("docs/governanca/README.md", /^\| Versão \| ([\d.]+) \|/m),
  "CHANGELOG.md": versaoCitada("CHANGELOG.md", /^## ([\d.]+) /m)
};
conferir("selo do README, ficha de governança e histórico na versão do package.json",
  Object.values(versoesCitadas).every((versao) => versao === versaoDoPainel), JSON.stringify(versoesCitadas));
const versaoNaCapa = extrairTextoPdf("documentacao.pdf").texto.match(/Versão (\d+\.\d+)/)?.[1];
conferir("capa do manual na versão do package.json, sem o último número", versaoDoPainel.startsWith(`${versaoNaCapa}.`),
  `${versaoNaCapa}. Rode python ferramentas/gerar_manual.py`);

conferir("atributo hidden vence o display das classes", /\[hidden\]\s*\{\s*display:\s*none\s*!important;?\s*\}/.test(estilos));

console.log("\n== fronteiras entre módulos ==");
const IMPORTS_RELATIVOS = /^\s*(?:import|export)\s[^;]*?from\s*["'](\.[^"']+)["']|^\s*import\s*["'](\.[^"']+)["']|\bimport\(\s*["'](\.[^"']+)["']/gm;
const importsDe = (arquivo, texto = readFileSync(arquivo, "utf8")) => [...texto.matchAll(IMPORTS_RELATIVOS)]
  .map((achado) => path.posix.join(path.posix.dirname(arquivo), achado[1] || achado[2] || achado[3]));
const ehMotorDeRotas = (alvo) => alvo === "js/telas/lote.js" || alvo.startsWith("js/telas/lote/");
const telasImportadas = (arquivo, texto) => importsDe(arquivo, texto).filter((alvo) => alvo.startsWith("js/telas/") && !ehMotorDeRotas(alvo));
conferir("controle: acusa tela importada em várias linhas e por import(), e aceita o motor de rotas",
  telasImportadas("js/telas/x.js", 'import {\n  a\n} from "./depara.js";\nimport { b } from "./lote/entrada.js";\nimport { c } from "../shared.js";\nawait import("./resolve.js");').join()
    === "js/telas/depara.js,js/telas/resolve.js"
  && telasImportadas("js/telas/lote/x.js", 'import { a } from "../lote.js";\nimport { b } from "./retorno.js";').length === 0);
const telaImportandoTela = listarArquivos("js/telas", ".js").flatMap((arquivo) => telasImportadas(arquivo).map((alvo) => `${arquivo} -> ${alvo}`));
conferir("nenhuma tela importa outra tela; dentro de js/telas/ só o motor de rotas (lote.js e lote/)", telaImportandoTela.length === 0, telaImportandoTela.join(", "));

const NUCLEO_SEM_DOM = [
  "js/registro.js",
  "js/fluxo-resolve.js",
  "js/plugnotas.js",
  "js/analise.js",
  ...listarArquivos("js/analise", ".js"),
  "js/mascaras.js",
  "js/relacao-ibscbs.js",
  "js/colunas-ibscbs.js",
  "js/leiautes.js",
  "js/textos-nt009.js",
  "js/perfis.js",
  "js/chave-dos-perfis.js",
  "js/telas/lote/execucao.js"
];
const APIS_DO_NAVEGADOR = /\b(?:document|window|localStorage|sessionStorage)\b/;
conferir("controle: acusa document, window e armazenamentos, sem confundir com nomes parecidos",
  ["document.getElementById(\"x\")", "window.open()", "localStorage.getItem(\"x\")", "sessionStorage.clear()"].every((linha) => APIS_DO_NAVEGADOR.test(linha))
  && !["const documento = 1;", "documentoValido(cpf)", "janelaDeTempo", "documents"].some((linha) => APIS_DO_NAVEGADOR.test(linha)));
const citacoesDoNavegador = NUCLEO_SEM_DOM.flatMap((arquivo) => readFileSync(arquivo, "utf8").split(/\r?\n/)
  .flatMap((linha, indice) => (APIS_DO_NAVEGADOR.test(linha) ? [`${arquivo}:${indice + 1}`] : [])));
conferir(`núcleo sem DOM nem armazenamento do navegador (${NUCLEO_SEM_DOM.length} arquivos)`,
  NUCLEO_SEM_DOM.length > 6 && citacoesDoNavegador.length === 0, citacoesDoNavegador.join(", "));

console.log(falhas === 0 ? "\nTeste de padrões passou." : `\n${falhas} teste(s) falharam.`);
process.exit(falhas === 0 ? 0 : 1);
