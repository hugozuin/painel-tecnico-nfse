export const VERSAO_DO_COFRE = 1;
export const ITERACOES_DO_COFRE = 600000;
export const ITERACOES_ACEITAS = Object.freeze({ minimo: 100000, maximo: 10000000 });
export const BYTES_DO_SAL = 16;
export const BYTES_DO_IV = 12;
export const MINIMO_DE_CARACTERES_DA_SENHA = 15;
export const MAXIMO_DE_CARACTERES_DA_SENHA = 256;
export const MAXIMO_DE_PERFIS = 500;
export const MAXIMO_DE_CARACTERES_DO_APELIDO = 200;
export const MAXIMO_DE_CARACTERES_DA_CHAVE = 512;

const BYTES_DO_ID = 12;
const BYTES_DA_ETIQUETA = 16;
const MAXIMO_DE_BYTES_CIFRADOS = 8192;
const TEXTO_DO_VERIFICADOR = "cofre-de-perfis-do-painel";
const ID_DO_VERIFICADOR = "verificador";
const PREFIXO_DOS_DADOS_ADICIONAIS = "painel-perfis-v1";
const PALAVRAS_DO_CONTEXTO = [
  "plugnotas", "tecnospeed", "painel", "tecnico", "nfse", "nacional", "consultoria", "perfil", "perfis", "cofre", "senha", "password", "chave", "api", "key"
];
const SO_PALAVRAS_DO_CONTEXTO = new RegExp(`^(?:${PALAVRAS_DO_CONTEXTO.join("|")}|\\d)+$`);
const SEQUENCIAS_DE_TECLAS = [
  "0123456789".repeat(30), "9876543210".repeat(30), "abcdefghijklmnopqrstuvwxyz".repeat(12), "zyxwvutsrqponmlkjihgfedcba".repeat(12),
  "qwertyuiopasdfghjklzxcvbnm".repeat(12), "1qaz2wsx3edc4rfv5tgb6yhn7ujm8ik9ol0p".repeat(8)
];

export class ErroSenhaDoCofre extends Error {}
export class ErroCofreIlegivel extends Error {}
export class ErroCofreTrocado extends Error {}
export class ErroPerfisForaDoLimite extends Error {}

const codificador = new TextEncoder();
const decodificador = new TextDecoder("utf-8", { fatal: true });

const paraBase64 = (bytes) => btoa(String.fromCharCode(...bytes));
const deBase64 = (texto) => Uint8Array.from(atob(texto), (caractere) => caractere.charCodeAt(0));
const bytesAleatorios = (quantidade) => crypto.getRandomValues(new Uint8Array(quantidade));
const normalizarSenha = (senha) => String(senha).normalize("NFKC");
const contarCaracteres = (texto) => [...texto].length;
const novoId = () => paraBase64(bytesAleatorios(BYTES_DO_ID)).split("+").join("-").split("/").join("_");

const ehBase64 = (valor) => typeof valor === "string" && valor.length > 0 && valor.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(valor);
const tamanhoEmBytes = (valor) => (ehBase64(valor) ? deBase64(valor).length : -1);
const ehBlocoCifrado = (bloco) => Boolean(bloco) && typeof bloco === "object" && tamanhoEmBytes(bloco.iv) === BYTES_DO_IV
  && tamanhoEmBytes(bloco.cifra) >= BYTES_DA_ETIQUETA && tamanhoEmBytes(bloco.cifra) <= MAXIMO_DE_BYTES_CIFRADOS;
const ehIdDePerfil = (id) => typeof id === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(id);
const ehPerfilCifrado = (perfil) => Boolean(perfil) && typeof perfil === "object" && ehIdDePerfil(perfil.id)
  && ehBlocoCifrado(perfil.apelido) && ehBlocoCifrado(perfil.chave);
const ehPerfilAntigo = (perfil) => Boolean(perfil) && typeof perfil === "object"
  && typeof perfil.nome === "string" && perfil.nome.trim() !== "" && typeof perfil.chave === "string" && perfil.chave !== "";

function ehCofreValido(valor) {
  const kdf = valor?.kdf;
  return Boolean(valor) && typeof valor === "object" && !Array.isArray(valor) && valor.versao === VERSAO_DO_COFRE
    && Boolean(kdf) && kdf.nome === "PBKDF2" && kdf.hash === "SHA-256" && Number.isInteger(kdf.iteracoes)
    && kdf.iteracoes >= ITERACOES_ACEITAS.minimo && kdf.iteracoes <= ITERACOES_ACEITAS.maximo && tamanhoEmBytes(kdf.sal) === BYTES_DO_SAL
    && ehBlocoCifrado(valor.verificador) && Array.isArray(valor.perfis) && valor.perfis.length <= MAXIMO_DE_PERFIS
    && valor.perfis.every(ehPerfilCifrado) && new Set(valor.perfis.map(({ id }) => id)).size === valor.perfis.length;
}

const nadaGravado = (bruto) => bruto === null || bruto === undefined || bruto === "";

function interpretarJson(bruto) {
  try {
    return JSON.parse(bruto);
  } catch {
    return undefined;
  }
}

function lerPerfisSemCifra(bruto) {
  if (nadaGravado(bruto)) return { tipo: "vazio", perfis: [] };
  const valor = interpretarJson(bruto);
  if (!Array.isArray(valor) || !valor.every(ehPerfilAntigo)) return { tipo: "ilegivel", perfis: [] };
  if (valor.length === 0) return { tipo: "vazio", perfis: [] };
  return { tipo: "antigo", perfis: valor.map(({ nome, chave }) => ({ nome: nome.trim(), chave })) };
}

export function lerConteudoGuardado(brutoDoCofre, brutoSemCifra = null) {
  const semCifra = lerPerfisSemCifra(brutoSemCifra);
  if (nadaGravado(brutoDoCofre)) return { ...semCifra, pendentes: [] };
  const valor = interpretarJson(brutoDoCofre);
  if (!ehCofreValido(valor)) return { tipo: "ilegivel", perfis: [], pendentes: [] };
  return { tipo: "cofre", cofre: valor, perfis: [], pendentes: semCifra.perfis };
}

const chavesPorApelido = (perfis) => new Map(perfis.map(({ nome, chave }) => [nome, chave]));

export function juntarPerfis(doCofre, pendentes, { trocarChaves = false } = {}) {
  const chavesPendentes = chavesPorApelido(pendentes);
  const juntos = doCofre.map((perfil) => (trocarChaves && chavesPendentes.has(perfil.nome) ? { ...perfil, chave: chavesPendentes.get(perfil.nome) } : perfil));
  const nomesDoCofre = new Set(doCofre.map(({ nome }) => nome));
  chavesPendentes.forEach((chave, nome) => {
    if (!nomesDoCofre.has(nome)) juntos.push({ nome, chave });
  });
  return juntos;
}

export function conferirPendentes(doCofre, pendentes) {
  const problema = pendentes.length === 0 ? "" : problemaNosPerfis(juntarPerfis(doCofre, pendentes, { trocarChaves: true }));
  if (problema) return { problema, trocas: [] };
  const chavesPendentes = chavesPorApelido(pendentes);
  const trocas = doCofre.filter(({ nome, chave }) => chavesPendentes.has(nome) && chavesPendentes.get(nome) !== chave).map(({ nome }) => nome);
  return { problema, trocas };
}

export function problemaNosPerfis(perfis) {
  if (perfis.length > MAXIMO_DE_PERFIS) return `O cofre guarda até ${MAXIMO_DE_PERFIS} perfis.`;
  if (perfis.some(({ nome }) => contarCaracteres(nome) > MAXIMO_DE_CARACTERES_DO_APELIDO)) {
    return `O apelido do perfil pode ter até ${MAXIMO_DE_CARACTERES_DO_APELIDO} caracteres.`;
  }
  if (perfis.some(({ chave }) => contarCaracteres(chave) > MAXIMO_DE_CARACTERES_DA_CHAVE)) {
    return `A API Key do perfil pode ter até ${MAXIMO_DE_CARACTERES_DA_CHAVE} caracteres.`;
  }
  return "";
}

function exigirPerfisNoLimite(perfis) {
  const problema = problemaNosPerfis(perfis);
  if (problema) throw new ErroPerfisForaDoLimite(problema);
}

export function problemaNaSenhaDoCofre(senha) {
  const normalizada = normalizarSenha(senha);
  const tamanho = contarCaracteres(normalizada);
  if (tamanho < MINIMO_DE_CARACTERES_DA_SENHA) {
    return `A senha do cofre precisa ter pelo menos ${MINIMO_DE_CARACTERES_DA_SENHA} caracteres. Uma frase com espaços serve.`;
  }
  if (tamanho > MAXIMO_DE_CARACTERES_DA_SENHA) return `A senha do cofre pode ter até ${MAXIMO_DE_CARACTERES_DA_SENHA} caracteres.`;
  const compacta = normalizada.toLowerCase().replace(/\s+/g, "");
  const simplificada = normalizada.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const repetida = compacta === "" || /^(.+?)\1+$/u.test(compacta);
  const sequencia = simplificada.length >= 4 && SEQUENCIAS_DE_TECLAS.some((teclas) => teclas.includes(simplificada));
  const soContexto = simplificada !== "" && SO_PALAVRAS_DO_CONTEXTO.test(simplificada);
  return repetida || sequencia || soContexto
    ? "Essa senha é fácil de adivinhar: evite repetição, sequência de teclas ou só números e o nome do produto. Uma frase só sua serve."
    : "";
}

async function derivarChaveDoCofre(senha, sal, iteracoes) {
  const material = await crypto.subtle.importKey("raw", codificador.encode(normalizarSenha(senha)), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt: sal, iterations: iteracoes },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

const dadosAdicionais = (id, campo) => codificador.encode(`${PREFIXO_DOS_DADOS_ADICIONAIS}:${id}:${campo}`);

async function cifrar(chaveDoCofre, texto, id, campo) {
  const iv = bytesAleatorios(BYTES_DO_IV);
  const cifra = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: dadosAdicionais(id, campo) }, chaveDoCofre, codificador.encode(texto));
  return { iv: paraBase64(iv), cifra: paraBase64(new Uint8Array(cifra)) };
}

async function decifrar(chaveDoCofre, { iv, cifra }, id, campo) {
  const texto = await crypto.subtle.decrypt({ name: "AES-GCM", iv: deBase64(iv), additionalData: dadosAdicionais(id, campo) }, chaveDoCofre, deBase64(cifra));
  return decodificador.decode(texto);
}

async function montarCofre(chaveDoCofre, kdf, perfis) {
  const cifrados = [];
  for (const { id = novoId(), nome, chave } of perfis) {
    cifrados.push({ id, apelido: await cifrar(chaveDoCofre, nome, id, "apelido"), chave: await cifrar(chaveDoCofre, chave, id, "chave") });
  }
  return {
    versao: VERSAO_DO_COFRE,
    kdf: { ...kdf },
    verificador: await cifrar(chaveDoCofre, TEXTO_DO_VERIFICADOR, ID_DO_VERIFICADOR, ID_DO_VERIFICADOR),
    perfis: cifrados
  };
}

export async function criarCofre(senha, perfis = [], iteracoes = ITERACOES_DO_COFRE) {
  exigirPerfisNoLimite(perfis);
  const sal = bytesAleatorios(BYTES_DO_SAL);
  const chaveDoCofre = await derivarChaveDoCofre(senha, sal, iteracoes);
  const kdf = { nome: "PBKDF2", hash: "SHA-256", iteracoes, sal: paraBase64(sal) };
  return { cofre: await montarCofre(chaveDoCofre, kdf, perfis), aberto: { chaveDoCofre, sal: kdf.sal } };
}

export async function lerPerfisDoCofre(cofre, aberto) {
  if (!aberto || cofre.kdf.sal !== aberto.sal) throw new ErroCofreTrocado("O cofre foi recriado em outra aba.");
  try {
    const perfis = [];
    for (const { id, apelido, chave } of cofre.perfis) {
      perfis.push({ id, nome: await decifrar(aberto.chaveDoCofre, apelido, id, "apelido"), chave: await decifrar(aberto.chaveDoCofre, chave, id, "chave") });
    }
    return perfis;
  } catch {
    throw new ErroCofreIlegivel("Os perfis do cofre não puderam ser lidos.");
  }
}

export async function abrirCofre(cofre, senha) {
  const chaveDoCofre = await derivarChaveDoCofre(senha, deBase64(cofre.kdf.sal), cofre.kdf.iteracoes);
  let verificador = "";
  try {
    verificador = await decifrar(chaveDoCofre, cofre.verificador, ID_DO_VERIFICADOR, ID_DO_VERIFICADOR);
  } catch {
    throw new ErroSenhaDoCofre("Senha do cofre incorreta.");
  }
  if (verificador !== TEXTO_DO_VERIFICADOR) throw new ErroSenhaDoCofre("Senha do cofre incorreta.");
  const aberto = { chaveDoCofre, sal: cofre.kdf.sal };
  const perfis = await lerPerfisDoCofre(cofre, aberto);
  if (cofre.kdf.iteracoes >= ITERACOES_DO_COFRE) return { aberto, perfis, cofreReforcado: null };
  const reforcado = await criarCofre(senha, perfis);
  return { aberto: reforcado.aberto, perfis, cofreReforcado: reforcado.cofre };
}

export async function regravarCofre(cofre, aberto, perfis) {
  exigirPerfisNoLimite(perfis);
  if (!aberto || cofre.kdf.sal !== aberto.sal) throw new ErroCofreTrocado("O cofre foi recriado em outra aba.");
  return montarCofre(aberto.chaveDoCofre, cofre.kdf, perfis);
}
