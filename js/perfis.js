export const VERSAO_DO_FORMATO = 1;
export const BYTES_DO_IV = 12;
export const MAXIMO_DE_CARACTERES_DO_APELIDO = 200;
export const MAXIMO_DE_CARACTERES_DA_CHAVE = 512;

const BYTES_DA_ETIQUETA = 16;
const PREFIXO_DOS_DADOS_ADICIONAIS = "painel-perfis-v1";

export class ErroPerfisIlegiveis extends Error {}

const codificador = new TextEncoder();
const decodificador = new TextDecoder("utf-8", { fatal: true });

const paraBase64 = (bytes) => btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""));
const deBase64 = (texto) => Uint8Array.from(atob(texto), (caractere) => caractere.charCodeAt(0));
const contarCaracteres = (texto) => [...texto].length;
const ehObjeto = (valor) => Boolean(valor) && typeof valor === "object";

const ehBase64 = (valor) => typeof valor === "string" && valor.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(valor);
const tamanhoEmBytes = (valor) => (ehBase64(valor) ? deBase64(valor).length : -1);
const ehCampoCifrado = (campo) => ehObjeto(campo) && tamanhoEmBytes(campo.iv) === BYTES_DO_IV && tamanhoEmBytes(campo.cifra) >= BYTES_DA_ETIQUETA;
const ehPerfilCifrado = (perfil) => ehObjeto(perfil) && typeof perfil.id === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(perfil.id)
  && ehCampoCifrado(perfil.apelido) && ehCampoCifrado(perfil.chave);
const ehConteudoCifrado = (valor) => ehObjeto(valor) && valor.versao === VERSAO_DO_FORMATO && Array.isArray(valor.perfis)
  && valor.perfis.every(ehPerfilCifrado) && new Set(valor.perfis.map(({ id }) => id)).size === valor.perfis.length;
const ehPerfilSemCifra = (perfil) => ehObjeto(perfil) && typeof perfil.nome === "string" && perfil.nome.trim() !== ""
  && typeof perfil.chave === "string" && perfil.chave !== "";

function interpretarJson(bruto) {
  try {
    return JSON.parse(bruto);
  } catch {
    return undefined;
  }
}

function lerListaSemCifra(bruto) {
  if (!bruto) return [];
  const lista = interpretarJson(bruto);
  if (!Array.isArray(lista) || !lista.every(ehPerfilSemCifra)) return null;
  return lista.map(({ nome, chave }) => ({ nome: nome.trim(), chave }));
}

const CONTEUDO_ILEGIVEL = Object.freeze({ tipo: "ilegivel", cifrados: [], semCifra: [] });

export function lerConteudoGuardado(brutoCifrado, brutoSemCifra = null) {
  const semCifra = lerListaSemCifra(brutoSemCifra);
  if (brutoCifrado) {
    const conteudo = interpretarJson(brutoCifrado);
    return ehConteudoCifrado(conteudo) ? { tipo: "cifrado", cifrados: conteudo.perfis, semCifra: semCifra ?? [] } : CONTEUDO_ILEGIVEL;
  }
  if (semCifra === null) return CONTEUDO_ILEGIVEL;
  return { tipo: semCifra.length > 0 ? "semCifra" : "vazio", cifrados: [], semCifra };
}

const chavesPorApelido = (perfis) => new Map(perfis.map(({ nome, chave }) => [nome, chave]));

export function apelidosComOutraChave(perfis, semCifra) {
  const chavesSemCifra = chavesPorApelido(semCifra);
  return perfis.filter(({ nome, chave }) => chavesSemCifra.has(nome) && chavesSemCifra.get(nome) !== chave).map(({ nome }) => nome);
}

export function juntarPerfis(perfis, semCifra, { trocarChaves = false } = {}) {
  const chavesSemCifra = chavesPorApelido(semCifra);
  const juntos = perfis.map((perfil) => (trocarChaves && chavesSemCifra.has(perfil.nome) ? { ...perfil, chave: chavesSemCifra.get(perfil.nome) } : perfil));
  const apelidos = new Set(perfis.map(({ nome }) => nome));
  chavesSemCifra.forEach((chave, nome) => {
    if (!apelidos.has(nome)) juntos.push({ nome, chave });
  });
  return juntos;
}

export function problemaNoPerfil({ nome, chave }) {
  if (contarCaracteres(nome) > MAXIMO_DE_CARACTERES_DO_APELIDO) return `O apelido do perfil pode ter até ${MAXIMO_DE_CARACTERES_DO_APELIDO} caracteres.`;
  if (contarCaracteres(chave) > MAXIMO_DE_CARACTERES_DA_CHAVE) return `A API Key do perfil pode ter até ${MAXIMO_DE_CARACTERES_DA_CHAVE} caracteres.`;
  return "";
}

const parametrosDaCifra = (iv, id, campo) => ({ name: "AES-GCM", iv, additionalData: codificador.encode(`${PREFIXO_DOS_DADOS_ADICIONAIS}:${id}:${campo}`) });

async function cifrar(chaveDeCifra, texto, id, campo) {
  const iv = crypto.getRandomValues(new Uint8Array(BYTES_DO_IV));
  const cifra = await crypto.subtle.encrypt(parametrosDaCifra(iv, id, campo), chaveDeCifra, codificador.encode(texto));
  return { iv: paraBase64(iv), cifra: paraBase64(new Uint8Array(cifra)) };
}

async function decifrar(chaveDeCifra, { iv, cifra }, id, campo) {
  return decodificador.decode(await crypto.subtle.decrypt(parametrosDaCifra(deBase64(iv), id, campo), chaveDeCifra, deBase64(cifra)));
}

export async function decifrarPerfis(cifrados, chaveDeCifra) {
  try {
    const perfis = [];
    for (const { id, apelido, chave } of cifrados) {
      perfis.push({ id, nome: await decifrar(chaveDeCifra, apelido, id, "apelido"), chave: await decifrar(chaveDeCifra, chave, id, "chave") });
    }
    return perfis;
  } catch {
    throw new ErroPerfisIlegiveis("os perfis gravados não puderam ser decifrados");
  }
}

export async function cifrarPerfis(perfis, chaveDeCifra) {
  const cifrados = [];
  for (const { id = crypto.randomUUID(), nome, chave } of perfis) {
    cifrados.push({ id, apelido: await cifrar(chaveDeCifra, nome, id, "apelido"), chave: await cifrar(chaveDeCifra, chave, id, "chave") });
  }
  const conteudo = JSON.stringify({ versao: VERSAO_DO_FORMATO, perfis: cifrados });
  const conferidos = await decifrarPerfis(lerConteudoGuardado(conteudo).cifrados, chaveDeCifra);
  const listarChaves = (lista) => JSON.stringify(lista.map(({ chave }) => chave));
  if (listarChaves(conferidos) !== listarChaves(perfis)) throw new ErroPerfisIlegiveis("os perfis cifrados não seriam lidos de volta; nada foi gravado");
  return conteudo;
}
