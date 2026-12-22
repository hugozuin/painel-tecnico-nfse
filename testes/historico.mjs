import { execFileSync } from "node:child_process";
import { acharDadosSensiveis, arquivosDeChave, arquivosDoEscopo, extrairTextoPdf } from "./sigilo.mjs";

export const PADROES_DE_HASH = ["hexadecimal longo", "base64 longo"];
export const LINHA_DE_HASH_PUBLICO = /^\s*(?:integridade: "sha384-[A-Za-z0-9+/]{64}",?|const SHA256_FORGE = "[0-9a-f]{64}";|"sha256": "[0-9a-f]{64}",?|(?:-\s+)?uses: [A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+@[0-9a-f]{40})\s*$/;
export const LINHA_DE_TRAILER_DA_IA = /^(?:Co-Authored-By: [^<>\r\n]+ <noreply@anthropic\.com>|Claude-Session: https:\/\/claude\.ai\/code\/[A-Za-z0-9_-]+)\s*$/;

export const git = (pasta, argumentos, entrada) => execFileSync("git", ["-C", pasta, ...argumentos], { input: entrada, maxBuffer: 1 << 30 });

export const ehManualEmPdf = (caminho) => /\.pdf$/i.test(caminho) && !caminho.startsWith("fontes/");

export function historicoRaso(pasta = ".") {
  return git(pasta, ["rev-parse", "--is-shallow-repository"]).toString("utf8").trim() !== "false";
}

export function contarCommits(pasta = ".") {
  return Number(git(pasta, ["rev-list", "--all", "--count"]).toString("utf8").trim());
}

function objetosDoHistorico(pasta) {
  const caminhos = new Map();
  for (const linha of git(pasta, ["rev-list", "--all", "--objects"]).toString("utf8").split("\n")) {
    const separador = linha.indexOf(" ");
    if (separador > 0 && !caminhos.has(linha.slice(0, separador))) caminhos.set(linha.slice(0, separador), linha.slice(separador + 1).trim());
  }
  if (caminhos.size === 0) return [];
  const tipos = git(pasta, ["cat-file", "--batch-check"], [...caminhos.keys()].join("\n")).toString("utf8").split("\n").filter(Boolean);
  return tipos.map((linha) => linha.split(" ")).filter(([, tipo]) => tipo === "blob").map(([sha]) => ({ sha, caminho: caminhos.get(sha) }));
}

function lerConteudos(pasta, blobs) {
  const conteudos = new Map();
  if (blobs.length === 0) return conteudos;
  const saida = git(pasta, ["cat-file", "--batch"], blobs.map((blob) => blob.sha).join("\n"));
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

const trechoDoAchado = (linhas, achado) => (achado.tamanho ? (linhas[achado.linha - 1] || "").slice(achado.coluna - 1, achado.coluna - 1 + achado.tamanho) : "");

export function achadosNaMensagem(mensagem, commitsDoHistorico = new Set()) {
  const linhas = mensagem.split(/\r?\n/);
  const achados = acharDadosSensiveis(mensagem).filter((achado) => !LINHA_DE_TRAILER_DA_IA.test(linhas[achado.linha - 1] || ""));
  const hashesDeCommit = achados.filter((achado) => achado.padrao === "hexadecimal longo"
    && commitsDoHistorico.has(trechoDoAchado(linhas, achado).toLowerCase()));
  const dentroDeHashDeCommit = (achado) => hashesDeCommit.some((hash) => hash.linha === achado.linha && achado.coluna >= hash.coluna
    && achado.coluna + (achado.tamanho || 0) <= hash.coluna + hash.tamanho);
  return achados.filter((achado) => !dentroDeHashDeCommit(achado)).map((achado) => ({ ...achado, bruto: () => trechoDoAchado(linhas, achado) }));
}

export function varrerMensagens(pasta = ".") {
  const commitsDoHistorico = new Set(git(pasta, ["rev-list", "--all"]).toString("utf8").split("\n").filter(Boolean));
  const registros = git(pasta, ["log", "--all", "-z", "--format=%H%n%B"]).toString("utf8").split("\0").filter((registro) => registro.trim());
  const achados = registros.flatMap((registro) => {
    const quebra = registro.indexOf("\n");
    const sha = registro.slice(0, quebra).trim();
    return achadosNaMensagem(registro.slice(quebra + 1), commitsDoHistorico).map((achado) => ({ sha, ...achado }));
  });
  return { lidas: registros.length, achados };
}

export function varrerHistorico(pasta = ".") {
  const blobs = objetosDoHistorico(pasta);
  const chaves = blobs.filter(({ caminho }) => arquivosDeChave([caminho]).length > 0);
  const lidos = blobs.filter(({ caminho }) => ehManualEmPdf(caminho) || arquivosDoEscopo([caminho]).length > 0);
  const conteudos = lerConteudos(pasta, lidos);
  const achados = lidos.flatMap(({ sha, caminho }) => {
    const conteudo = conteudos.get(sha) || Buffer.alloc(0);
    const emPdf = ehManualEmPdf(caminho);
    const texto = emPdf ? extrairTextoPdf(conteudo).texto : conteudo.toString("utf8");
    const linhas = texto.split(/\r?\n/);
    return acharDadosSensiveis(texto)
      .filter((achado) => !(PADROES_DE_HASH.includes(achado.padrao) && LINHA_DE_HASH_PUBLICO.test(linhas[achado.linha - 1] || "")))
      .map((achado) => ({ sha, caminho, emPdf, ...achado, bruto: () => trechoDoAchado(linhas, achado) }));
  });
  return { blobs, chaves, lidos, achados };
}
