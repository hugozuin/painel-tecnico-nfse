import { pausar, mensagemDeErroInesperado } from "../../shared.js";
import { registrarLog } from "../../registro.js";
import { requisitar } from "../../plugnotas.js";

const NAO_ENCONTRADO = 404;
const TEM_LETRA = /[a-z]/i;

function basesDoItem(rota, contexto, item) {
  const temLetra = TEM_LETRA.test(semPrefixo(item, rota.entrada?.removerPrefixo));
  return contexto.bases(rota).filter(({ recusaLetras }) => !(recusaLetras && temLetra));
}

async function chamarAteEncontrar({ rota, contexto, estado, item, dados, credencial }) {
  const consultas = [];
  let resposta;
  for (const { rotulo, endereco } of basesDoItem(rota, contexto, item)) {
    const alvo = montarEndereco(rota, endereco, item, dados);
    resposta = await requisitar({
      ...prepararPedido(rota, contexto, alvo),
      apiKey: credencial,
      sessao: estado.sessao,
      comoBlob: rota.resultado?.tipo === "arquivo"
    });
    consultas.push({ rotulo, status: resposta.status, destino: alvo.url });
    if (resposta.status !== NAO_ENCONTRADO || estado.sessao.cancelada) break;
  }
  return { ...resposta, consultas };
}

export async function executarItemAItem({ rota, contexto, estado, itens, dados, credencial, aoResponder, aoAvancar }) {
  const respondidos = new Set();
  const registrados = new Set();
  const avancar = (posicao) => {
    respondidos.add(posicao);
    aoAvancar(Math.round((respondidos.size / itens.length) * 100));
  };
  const responder = (registro) => {
    const registrosAntes = estado.registros.length;
    try {
      aoResponder(registro);
    } finally {
      if (estado.registros.length > registrosAntes) registrados.add(registro.posicao);
    }
  };

  await estado.pool.executar(itens, async (item, posicao) => {
    const resposta = await chamarAteEncontrar({ rota, contexto, estado, item, dados, credencial });
    responder({ item, resposta, posicao });
    avancar(posicao);
    if (rota.sensivel) await pausar(150);
  }, () => estado.sessao.cancelada, (item, posicao, erro) => {
    const mensagem = mensagemDeErroInesperado(erro);
    registrarLog(`${rota.titulo}: ${item ? `${item}: ` : ""}${mensagem}.`, "error");
    if (!respondidos.has(posicao)) avancar(posicao);
    if (!registrados.has(posicao)) aoResponder({ item, resposta: { ok: false, status: null, dados: null, mensagem }, posicao });
  });
}

export async function executarConjunto({ rota, contexto, estado, itens, dados, credencial }) {
  const [{ endereco }] = contexto.bases(rota);
  const alvo = montarEndereco(rota, endereco, "", dados);
  const resposta = await requisitar({
    ...prepararPedido(rota, contexto, { ...alvo, corpo: itens }),
    apiKey: credencial,
    sessao: estado.sessao
  });
  return { resposta, destino: alvo.url };
}

export function dividirEmPartes(itens, limite) {
  if (!limite) return [itens];
  const partes = [];
  for (let inicio = 0; inicio < itens.length; inicio += limite) partes.push(itens.slice(inicio, inicio + limite));
  return partes;
}

export async function executarConjuntoEmPartes({ rota, contexto, estado, itens, dados, credencial, aoResponder, aoAvancar }) {
  const partes = dividirEmPartes(itens, rota.entrada?.limitePorRequisicao);
  let enviados = 0;
  for (const [indice, parte] of partes.entries()) {
    if (indice > 0 && rota.sensivel) await pausar(150);
    const faixa = { inicio: enviados + 1, total: itens.length, partes: partes.length };
    if (estado.sessao.cancelada) {
      aoResponder({ ...faixa, fim: itens.length, cancelada: true });
      return;
    }
    enviados += parte.length;
    const resultado = await executarConjunto({ rota, contexto, estado, itens: parte, dados, credencial });
    aoAvancar(Math.round((enviados / itens.length) * 100));
    aoResponder({ ...faixa, fim: enviados, ...resultado });
  }
}

function semPrefixo(item, prefixo) {
  return prefixo && item.startsWith(prefixo) ? item.slice(prefixo.length) : item;
}

export function montarEndereco(rota, base, item, dados) {
  let caminho = rota.caminho;
  caminho = caminho.replace("{item}", encodeURIComponent(semPrefixo(item, rota.entrada?.removerPrefixo)));
  Object.entries(dados.caminho).forEach(([chave, valor]) => {
    caminho = caminho.replace(`{${chave}}`, encodeURIComponent(valor));
  });

  const consulta = new URLSearchParams(dados.consulta);
  if (rota.parametroItem && item) {
    const [, chave] = rota.parametroItem.split(".");
    consulta.set(chave, item);
  }

  const url = `${base}${caminho}${consulta.toString() ? `?${consulta}` : ""}`;
  const semCorpo = (rota.metodo || "GET") === "GET" || Object.keys(dados.corpo).length === 0;
  const corpo = semCorpo ? undefined : dados.corpo;

  return { url, corpo };
}

export function prepararPedido(rota, contexto, alvo) {
  if (contexto.prepararPedido) return contexto.prepararPedido(alvo, rota);
  return { url: alvo.url, metodo: rota.metodo || "GET", corpo: alvo.corpo };
}
