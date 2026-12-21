const BANCO = "resolve-tools";
const VERSAO_DO_BANCO = 1;
const LOJA = "chaves";
const ID_DA_CHAVE = "perfis";
const ALGORITMO = { name: "AES-GCM", length: 256 };
const USOS = ["encrypt", "decrypt"];

export class ErroChaveIndisponivel extends Error {}

const ehChaveDosPerfis = (chave) => chave instanceof CryptoKey && !chave.extractable
  && chave.algorithm.name === ALGORITMO.name && chave.algorithm.length === ALGORITMO.length && USOS.every((uso) => chave.usages.includes(uso));

const aguardarPedido = (pedido) => new Promise((resolve, reject) => {
  pedido.onsuccess = () => resolve(pedido.result);
  pedido.onerror = () => reject(pedido.error);
});

function abrirBanco() {
  const pedido = indexedDB.open(BANCO, VERSAO_DO_BANCO);
  pedido.onupgradeneeded = () => pedido.result.createObjectStore(LOJA);
  return aguardarPedido(pedido);
}

async function comLoja(modo, acao) {
  const banco = await abrirBanco();
  try {
    return await new Promise((resolve, reject) => {
      const transacao = banco.transaction(LOJA, modo, { durability: "strict" });
      const pedido = acao(transacao.objectStore(LOJA));
      transacao.oncomplete = () => resolve(pedido.result);
      transacao.onabort = () => reject(transacao.error);
    });
  } finally {
    banco.close();
  }
}

async function lerGuardada() {
  const guardada = await comLoja("readonly", (loja) => loja.get(ID_DA_CHAVE));
  return ehChaveDosPerfis(guardada) ? guardada : null;
}

async function criarSeFaltar() {
  const nova = await crypto.subtle.generateKey(ALGORITMO, false, USOS);
  await comLoja("readwrite", (loja) => {
    const consulta = loja.get(ID_DA_CHAVE);
    consulta.onsuccess = () => {
      if (!ehChaveDosPerfis(consulta.result)) loja.put(nova, ID_DA_CHAVE);
    };
    return consulta;
  });
  const guardada = await lerGuardada();
  if (!guardada) throw new Error("a chave criada não foi devolvida pelo navegador");
  return guardada;
}

async function comoIndisponivel(acao) {
  try {
    return await acao();
  } catch (erro) {
    throw new ErroChaveIndisponivel(erro?.message || String(erro), { cause: erro });
  }
}

export const lerChave = () => comoIndisponivel(lerGuardada);
export const obterOuCriarChave = () => comoIndisponivel(async () => (await lerGuardada()) || criarSeFaltar());
export const apagarChave = () => comoIndisponivel(async () => aguardarPedido(indexedDB.deleteDatabase(BANCO)));
