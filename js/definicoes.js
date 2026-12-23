import { registrarLog } from "./registro.js";

export const definicoes = {
  config: null,
  rotas: null,
  rotasNacional: null,
  regras: null,
  ibscbs: null,
  situacao: null,
  origem: {}
};

function problemaNoLeiaute(dados) {
  if (!dados?.leiaute || !Array.isArray(dados.fontes) || !Array.isArray(dados.entradas)) return "estrutura fora do formato";
  return dados.entradas.some((entrada) => !entrada.tag || typeof entrada.caminho !== "string" || !Array.isArray(entrada.regras))
    ? "entrada sem tag, caminho ou regras" : "";
}

const validadores = {
  rotas: (dados) => {
    if (!dados || typeof dados.base !== "string" || !Array.isArray(dados.rotas)) return "estrutura fora do formato";
    const invalida = dados.rotas.find((rota) => !rota.id || !rota.titulo || (!rota.tela && !rota.caminho));
    return invalida ? `rota sem id, título ou caminho: ${invalida.id || "sem id"}` : "";
  },
  "rotas-nacional": (dados) => {
    if (!dados || !Array.isArray(dados.ambientes) || !Array.isArray(dados.rotas)) return "estrutura fora do formato";
    const invalida = dados.rotas.find((rota) => !rota.servidor || !rota.caminho);
    if (invalida) return `rota sem servidor ou caminho: ${invalida.id || "sem id"}`;
    const semEndereco = dados.ambientes.find((ambiente) => dados.rotas.some((rota) => !ambiente[rota.servidor]?.[0]?.endereco));
    return semEndereco ? `ambiente sem endereço de servidor: ${semEndereco.id || "sem id"}` : "";
  },
  "regras-validacao": (dados) => {
    if (!dados || !Array.isArray(dados.regras) || !Array.isArray(dados.prazoDoIbsCbs?.prazos)) return "estrutura fora do formato";
    const invalida = dados.regras.find((regra) => !regra.tipo || !regra.id);
    return invalida ? `regra sem id ou tipo: ${invalida.id || "sem id"}` : "";
  },
  "nacional-101": problemaNoLeiaute,
  "nacional-102": problemaNoLeiaute,
  "plugnotas-nacional": (dados) => {
    if (!dados?.campos || !dados.fontes || !dados.leiautes) return "estrutura fora do formato";
    const invalida = Object.values(dados.leiautes).flatMap(Object.entries).find(([, bloco]) => typeof bloco.situacao !== "string"
      || !Array.isArray(bloco.origens) || !Array.isArray(bloco.json));
    return invalida ? `lado do PlugNotas fora do formato em ${invalida[0]}` : "";
  },
  ibscbs: (dados) => {
    const tabelas = ["fontes", "rotulosIndOp", "indOp", "indOpForaDaTabela", "itens", "nbs", "atividadesSN", "cst", "cClassTrib", "regraDosIndOp"];
    return !dados || tabelas.some((tabela) => !dados[tabela] || typeof dados[tabela] !== "object") || !Array.isArray(dados.relacoes)
      ? "estrutura fora do formato" : "";
  },
  "situacao-nt009": (dados) => {
    if (!dados?.situacoes || !dados.situacoesNoPlugNotas || !dados.leiautes || !dados.fontes || !Array.isArray(dados.itens)) return "estrutura fora do formato";
    const invalido = dados.itens.find((item) => !item.id || !item.assunto || !dados.situacoes[item.situacao]
      || !dados.situacoesNoPlugNotas[item.plugnotas?.situacao] || !Array.isArray(item.tags)
      || !Array.isArray(item.fontes) || item.fontes.some((fonte) => !dados.fontes[fonte]));
    return invalido ? `item sem assunto, situação ou fonte: ${invalido.id || "sem id"}` : "";
  }
};

async function lerLocal(nome) {
  const resposta = await fetch(`definicoes/${nome}.json`, { cache: "no-cache" });
  if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
  return resposta.json();
}

async function lerRemoto(nome, config) {
  const endereco = `https://raw.githubusercontent.com/${config.repositorio}/${config.branch}/${config.pasta || "definicoes"}/${nome}.json?t=${Date.now()}`;
  const resposta = await fetch(endereco, { cache: "no-store" });
  if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
  return resposta.json();
}

async function carregarArquivo(nome, config) {
  const validar = validadores[nome];
  const local = await lerLocal(nome);
  const problemaLocal = validar(local);
  if (problemaLocal) registrarLog(`Definição local ${nome} com problema: ${problemaLocal}`, "error");

  if (!config?.atualizacaoRemota || !config?.repositorio) {
    definicoes.origem[nome] = { origem: "publicada", versao: local.versao };
    return local;
  }

  try {
    const remoto = await lerRemoto(nome, config);
    const problema = validar(remoto);
    if (problema) {
      registrarLog(`Definição remota ${nome} ignorada: ${problema}.`, "warn");
      definicoes.origem[nome] = { origem: "publicada", versao: local.versao, aviso: problema };
      return local;
    }
    definicoes.origem[nome] = { origem: "repositório", versao: remoto.versao };
    return remoto;
  } catch (erro) {
    definicoes.origem[nome] = { origem: "publicada", versao: local.versao, aviso: erro.message };
    return local;
  }
}

export async function carregarDefinicoes() {
  try {
    definicoes.config = await lerLocal("config");
  } catch {
    definicoes.config = { atualizacaoRemota: false };
  }

  const [rotas, rotasNacional, regras] = await Promise.all([
    carregarArquivo("rotas", definicoes.config),
    carregarArquivo("rotas-nacional", definicoes.config),
    carregarArquivo("regras-validacao", definicoes.config)
  ]);
  definicoes.rotas = rotas;
  definicoes.rotasNacional = rotasNacional;
  definicoes.regras = regras;
  informarOrigem(["rotas", "rotas-nacional", "regras-validacao"]);
  return definicoes;
}

const destinoSobDemanda = { ibscbs: "ibscbs", "situacao-nt009": "situacao" };
const carregamentos = new Map();

export function carregarDefinicao(nome) {
  if (!carregamentos.has(nome)) {
    carregamentos.set(nome, (async () => {
      try {
        const dados = await carregarArquivo(nome, definicoes.config);
        if (destinoSobDemanda[nome]) definicoes[destinoSobDemanda[nome]] = dados;
        informarOrigem([nome]);
        return dados;
      } catch (erro) {
        registrarLog(`Falha ao carregar ${nome}: ${erro.message}`, "error");
        carregamentos.delete(nome);
        return null;
      }
    })());
  }
  return carregamentos.get(nome);
}

function informarOrigem(nomes) {
  const doRepositorio = nomes.filter((nome) => definicoes.origem[nome]?.origem === "repositório");
  registrarLog(doRepositorio.length
    ? `Definições atualizadas pelo repositório: ${doRepositorio.join(", ")}.`
    : `Definições carregadas da cópia publicada: ${nomes.join(", ")}.`);
}

export function enderecoRepositorio() {
  const config = definicoes.config;
  return config?.repositorio ? `https://github.com/${config.repositorio}` : "";
}
