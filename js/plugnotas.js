export const ORIGEM_PLUGNOTAS = "https://api.plugnotas.com.br";

const API = {
  consultaResumida: `${ORIGEM_PLUGNOTAS}/nfse/consultar`,
  consultaCompleta: `${ORIGEM_PLUGNOTAS}/nfse`
};

const TEMPO_LIMITE_MS = 120000;

export function criarSessaoRequisicoes() {
  const controladores = new Set();
  return {
    cancelada: false,
    controladores,
    cancelar() {
      this.cancelada = true;
      controladores.forEach((controlador) => controlador.abort("cancelamento"));
    },
    reiniciar() {
      this.cancelada = false;
      controladores.clear();
    }
  };
}

export function pausarAteCancelar(ms, sessao) {
  if (sessao.cancelada) return Promise.resolve();
  const controlador = new AbortController();
  sessao.controladores.add(controlador);
  return new Promise((pronto) => {
    const encerrar = () => {
      clearTimeout(temporizador);
      sessao.controladores.delete(controlador);
      pronto();
    };
    const temporizador = setTimeout(encerrar, ms);
    controlador.signal.addEventListener("abort", encerrar, { once: true });
  });
}

function podeLevarApiKey(url) {
  try {
    return new URL(url, globalThis.location?.href).origin === ORIGEM_PLUGNOTAS;
  } catch {
    return false;
  }
}

export async function requisitar({ url, metodo = "GET", corpo, apiKey, sessao, comoBlob = false }) {
  if (apiKey && !podeLevarApiKey(url)) {
    return {
      ok: false,
      status: null,
      dados: null,
      falhaLocal: true,
      recusada: true,
      excedeuTempo: false,
      mensagem: `Requisição recusada: a API Key só pode seguir para ${ORIGEM_PLUGNOTAS}.`,
      duracaoMs: 0
    };
  }

  const controlador = new AbortController();
  sessao?.controladores.add(controlador);
  const temporizador = setTimeout(() => controlador.abort("tempoLimite"), TEMPO_LIMITE_MS);
  const inicio = performance.now();

  try {
    const cabecalhos = {};
    if (apiKey) cabecalhos["x-api-key"] = apiKey;
    if (corpo !== undefined) cabecalhos["Content-Type"] = "application/json";

    const resposta = await fetch(url, {
      method: metodo,
      headers: cabecalhos,
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
      signal: controlador.signal
    });

    const base = {
      ok: resposta.ok,
      status: resposta.status,
      tipo: resposta.headers?.get?.("content-type") || "",
      esperaSugerida: lerRetryAfter(resposta),
      duracaoMs: Math.round(performance.now() - inicio)
    };

    if (comoBlob && resposta.ok) {
      return { ...base, dados: null, mensagem: "", blob: await resposta.blob() };
    }

    let dados = null;
    let mensagem = "";
    const bruto = await resposta.text();
    if (bruto) {
      try {
        dados = JSON.parse(bruto);
        mensagem = extrairMensagem(dados);
      } catch {
        mensagem = bruto.slice(0, 300);
      }
    } else {
      mensagem = resposta.statusText || "";
    }

    return { ...base, dados, mensagem, texto: bruto };
  } catch (erro) {
    const excedeuTempo = controlador.signal.reason === "tempoLimite";
    return {
      ok: false,
      status: null,
      dados: null,
      falhaLocal: true,
      excedeuTempo,
      mensagem: excedeuTempo
        ? `Tempo limite de ${TEMPO_LIMITE_MS / 1000}s excedido`
        : (erro?.message || "Falha de rede ou bloqueio de CORS"),
      duracaoMs: Math.round(performance.now() - inicio)
    };
  } finally {
    clearTimeout(temporizador);
    sessao?.controladores.delete(controlador);
  }
}

function lerRetryAfter(resposta) {
  const cabecalho = resposta.headers.get("Retry-After");
  if (!cabecalho) return null;
  const segundos = Number(cabecalho);
  if (Number.isFinite(segundos)) return Math.max(segundos * 1000, 0);
  const data = Date.parse(cabecalho);
  return Number.isNaN(data) ? null : Math.max(data - Date.now(), 0);
}

function extrairMensagem(dados) {
  if (!dados) return "";
  if (typeof dados === "string") return dados;
  if (dados.message) return String(dados.message);
  if (dados.error?.message) return String(dados.error.message);
  if (Array.isArray(dados)) {
    const primeiro = dados[0];
    if (primeiro?.message) return String(primeiro.message);
    if (primeiro?.mensagem) return String(primeiro.mensagem);
  }
  if (dados.mensagem) return String(dados.mensagem);
  if (dados.erro) return [dados.erro, dados.dica].filter(Boolean).join(" ");
  return JSON.stringify(dados).slice(0, 200);
}

export async function consultarNota({ identificador, apiKey, sessao, tipo = "resumida", cnpj = "" }) {
  const alvo = cnpj
    ? `${API.consultaResumida}/${encodeURIComponent(identificador)}/${encodeURIComponent(cnpj)}`
    : tipo === "completa"
      ? `${API.consultaCompleta}/${encodeURIComponent(identificador)}`
      : `${API.consultaResumida}/${encodeURIComponent(identificador)}`;

  const resposta = await requisitar({ url: alvo, apiKey, sessao });
  return { ...resposta, url: alvo, nota: normalizarNota(resposta.dados) };
}

export function normalizarNota(dados) {
  if (!dados) return null;
  const documento = Array.isArray(dados) ? dados[0] : dados;
  if (!documento || typeof documento !== "object") return null;

  const situacao = documento.situacao || documento.status || documento.situacaoNota || "";
  return {
    situacao: String(situacao || "").toUpperCase(),
    numero: documento.numeroNfse || documento.numero || "",
    serie: documento.serie || "",
    lote: documento.lote || "",
    codigoVerificacao: documento.codigoVerificacao || "",
    protocolo: documento.protocolo || "",
    autorizacao: documento.autorizacao || documento.dataAutorizacao || "",
    idIntegracao: documento.idIntegracao || "",
    prestador: typeof documento.prestador === "string" ? documento.prestador : documento.prestador?.cpfCnpj || "",
    mensagem: documento.mensagem || documento.message || "",
    id: documento.id || ""
  };
}
