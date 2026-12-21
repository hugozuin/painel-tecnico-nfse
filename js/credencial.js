import { criar, elemento, CHAVES_ARMAZENAMENTO, mostrarAviso, pedirConfirmacao, registrarLog } from "./shared.js";
import { iconeInfo, conteudoDoPopup, secaoDoPopup } from "./info.js";
import {
  ErroPerfisIlegiveis, lerConteudoGuardado, apelidosComOutraChave, juntarPerfis, problemaNoPerfil, cifrarPerfis, decifrarPerfis
} from "./perfis.js";
import { ErroChaveIndisponivel, lerChave, obterOuCriarChave, apagarChave } from "./chave-dos-perfis.js";

class ErroPerfisMudaram extends Error {}

const TITULO_DA_GUARDA = "Como a API Key fica guardada";
const MAXIMO_DE_APELIDOS_LISTADOS = 10;
const CHAVES_DOS_PERFIS = [CHAVES_ARMAZENAMENTO.perfisCifrados, CHAVES_ARMAZENAMENTO.perfisSemCifra];

const PERFIS_INDISPONIVEIS = {
  distintivo: "Perfis indisponíveis",
  explicacao: "O navegador não deu acesso à chave que cifra os perfis, que continuam gravados. Recarregue a página para tentar de novo. A API Key digitada no campo funciona normalmente.",
  aviso: "O navegador não deu acesso à chave que cifra os perfis. Nada foi alterado."
};
const SITUACOES_SEM_USO = {
  ilegivel: {
    distintivo: "Perfis ilegíveis",
    explicacao: "Os perfis gravados neste navegador não puderam ser lidos: a chave que os cifra não está mais aqui ou o conteúdo foi alterado fora do painel. Apague todos os perfis para salvar de novo.",
    aviso: "Os perfis gravados não puderam ser lidos. Apague todos os perfis para salvar de novo."
  },
  indisponivel: PERFIS_INDISPONIVEIS,
  semCifra: PERFIS_INDISPONIVEIS
};

function explicarGuardaDaChave() {
  return conteudoDoPopup(TITULO_DA_GUARDA, [
    ...secaoDoPopup("Perfis", "Ficam cifrados neste navegador (localStorage), mesmo depois de fechar o site, até serem apagados aqui ou até a limpeza dos dados do navegador."),
    ...secaoDoPopup("Cifra", "É automática, sem senha: o próprio navegador cria a chave que cifra os perfis e a guarda separada deles. A API Key do perfil não fica em texto aberto, mas quem usa este navegador consegue usar os perfis. Não salve perfis em computador compartilhado."),
    ...secaoDoPopup("Chave de um perfil", "Carregada no campo, fica só na memória desta aba."),
    ...secaoDoPopup("Chave digitada sem perfil", "Fica só nesta aba (sessionStorage) e some quando ela é fechada."),
    ...secaoDoPopup("Envio", "A chave nunca passa pelo servidor desta ferramenta: vai direto do seu navegador para a API PlugNotas.")
  ]);
}

let chaveDoPerfil = "";
let fila = Promise.resolve();

let campoChave;
let seletorPerfil;
let campoApelido;
let distintivoPerfil;
let avisoDosPerfis;
let botaoApagar;

function lerApiKey() {
  return campoChave ? campoChave.value.trim() : "";
}

export function exigirApiKey() {
  const chave = lerApiKey();
  if (!chave) {
    mostrarAviso("Informe a API Key antes de executar.", "error");
    campoChave?.focus();
    return "";
  }
  return chave;
}

const perfilAtivo = () => sessionStorage.getItem(CHAVES_ARMAZENAMENTO.perfilAtivo) || "";
const lerGravado = () => CHAVES_DOS_PERFIS.map((chave) => localStorage.getItem(chave));

async function lerSituacao() {
  const gravado = lerGravado();
  const { tipo, cifrados, semCifra } = lerConteudoGuardado(...gravado);
  const situacao = (estado, perfis = []) => ({ estado, perfis, semCifra, gravado });
  if (tipo !== "cifrado") return situacao(tipo);
  try {
    return situacao("aberto", await decifrarPerfis(cifrados, await lerChave()));
  } catch (erro) {
    if (erro instanceof ErroPerfisIlegiveis) return situacao("ilegivel");
    if (erro instanceof ErroChaveIndisponivel) return situacao("indisponivel");
    throw erro;
  }
}

async function gravarPerfis(perfis, gravadoAntes) {
  const conteudo = perfis.length > 0 ? await cifrarPerfis(perfis, await obterOuCriarChave()) : null;
  if (JSON.stringify(lerGravado()) !== JSON.stringify(gravadoAntes)) throw new ErroPerfisMudaram("os perfis mudaram em outra aba");
  if (conteudo) localStorage.setItem(CHAVES_ARMAZENAMENTO.perfisCifrados, conteudo);
  else localStorage.removeItem(CHAVES_ARMAZENAMENTO.perfisCifrados);
  localStorage.removeItem(CHAVES_ARMAZENAMENTO.perfisSemCifra);
}

function usarChaveDoPerfil(nome, chave) {
  sessionStorage.setItem(CHAVES_ARMAZENAMENTO.perfilAtivo, nome);
  sessionStorage.removeItem(CHAVES_ARMAZENAMENTO.apiKey);
  campoChave.value = chave;
  chaveDoPerfil = chave;
}

function deixarPerfilAtivo() {
  sessionStorage.removeItem(CHAVES_ARMAZENAMENTO.perfilAtivo);
  if (chaveDoPerfil && campoChave.value === chaveDoPerfil) campoChave.value = "";
  chaveDoPerfil = "";
}

function apagarChavesDosPerfis(perfisApagados, perfisRestantes) {
  const aindaEmUso = new Set(perfisRestantes.map(({ chave }) => chave));
  const chavesApagadas = new Set(perfisApagados.map(({ chave }) => chave).filter((chave) => !aindaEmUso.has(chave)));
  if (chavesApagadas.has(lerApiKey())) campoChave.value = "";
  if (chavesApagadas.has(chaveDoPerfil)) chaveDoPerfil = "";
  if (chavesApagadas.has(sessionStorage.getItem(CHAVES_ARMAZENAMENTO.apiKey))) sessionStorage.removeItem(CHAVES_ARMAZENAMENTO.apiKey);
}

function alinharPerfilAtivo(perfis) {
  if (!perfilAtivo()) return;
  const perfil = perfis.find(({ nome }) => nome === perfilAtivo());
  const digitada = sessionStorage.getItem(CHAVES_ARMAZENAMENTO.apiKey);
  if (perfil && (!digitada || digitada === perfil.chave)) usarChaveDoPerfil(perfil.nome, perfil.chave);
  else deixarPerfilAtivo();
}

function textoDoDistintivo(quantidade, ativo) {
  if (quantidade === 0) return "Nenhum perfil neste navegador";
  return ativo ? `Perfil ativo: ${ativo}` : `${quantidade} perfil(is) neste navegador`;
}

function desenharCartao(estado, apelidos, quantidade = apelidos.length) {
  const semUso = SITUACOES_SEM_USO[estado];
  const ativo = apelidos.includes(perfilAtivo()) ? perfilAtivo() : "";
  seletorPerfil.replaceChildren(
    criar("option", { value: "", texto: "Chave digitada agora" }),
    ...apelidos.map((apelido) => criar("option", { value: apelido, texto: apelido }))
  );
  seletorPerfil.value = ativo;
  seletorPerfil.disabled = Boolean(semUso);
  distintivoPerfil.textContent = semUso?.distintivo ?? textoDoDistintivo(quantidade, ativo);
  avisoDosPerfis.textContent = semUso?.explicacao ?? "";
  avisoDosPerfis.hidden = !semUso;
  botaoApagar.disabled = !semUso && quantidade === 0;
}

function desenharAntesDeLer() {
  const { tipo, cifrados, semCifra } = lerConteudoGuardado(...lerGravado());
  const quantidade = cifrados.length + semCifra.length;
  desenharCartao(tipo === "ilegivel" ? tipo : "aberto", quantidade > 0 && perfilAtivo() ? [perfilAtivo()] : [], quantidade);
}

async function atualizarCartao() {
  const { estado, perfis } = await lerSituacao();
  if (!SITUACOES_SEM_USO[estado]) alinharPerfilAtivo(perfis);
  desenharCartao(estado, perfis.map(({ nome }) => nome));
}

const registrarFalha = (erro) => registrarLog(`Perfis de credencial: ${erro?.message || erro}`, "error");

function avisarFalha(erro) {
  if (erro instanceof ErroPerfisMudaram) {
    mostrarAviso("Os perfis mudaram em outra aba deste navegador. Nada foi alterado aqui; confira e tente de novo.", "info");
    return;
  }
  registrarFalha(erro);
  mostrarAviso(erro instanceof ErroChaveIndisponivel ? PERFIS_INDISPONIVEIS.aviso : "Não foi possível concluir a operação com os perfis.", "error");
}

function naFila(acao) {
  fila = fila.then(acao).catch(avisarFalha).then(atualizarCartao).catch(avisarFalha);
  return fila;
}

function listarApelidos(apelidos) {
  const listados = apelidos.slice(0, MAXIMO_DE_APELIDOS_LISTADOS);
  const restantes = apelidos.length - listados.length;
  return new Intl.ListFormat("pt-BR").format(restantes > 0 ? [...listados, `mais ${restantes}`] : listados);
}

function confirmarTrocaDeChaves(apelidos) {
  const nomes = listarApelidos(apelidos);
  const mensagem = apelidos.length === 1
    ? `O perfil ${nomes} tem outra API Key gravada neste navegador sem cifra, como fazia a versão anterior do painel. Confirme só se você salvou essa chave: ela substitui a atual. Se cancelar, a chave atual continua e a outra é apagada.`
    : `Os perfis ${nomes} têm outra API Key gravada neste navegador sem cifra, como fazia a versão anterior do painel. Confirme só se você salvou todas essas chaves: elas substituem as atuais. Se cancelar, as chaves atuais continuam e as outras são apagadas.`;
  return pedirConfirmacao("Trocar a API Key do perfil", mensagem, { focarCancelar: true });
}

function informarTroca(apelidos, trocarChaves) {
  const resultado = trocarChaves
    ? `API Key trocada pela que estava gravada sem cifra: ${listarApelidos(apelidos)}.`
    : `API Key mantida, e a que estava gravada sem cifra foi apagada: ${listarApelidos(apelidos)}.`;
  registrarLog(resultado, "warn");
  mostrarAviso(resultado, "info");
}

async function incluirPerfisSemCifra({ perfis, semCifra, gravado }) {
  const comOutraChave = apelidosComOutraChave(perfis, semCifra);
  const trocarChaves = comOutraChave.length > 0 && await confirmarTrocaDeChaves(comOutraChave);
  const juntos = juntarPerfis(perfis, semCifra, { trocarChaves });
  try {
    await gravarPerfis(juntos, gravado);
  } catch (erro) {
    if (erro instanceof ErroPerfisMudaram && comOutraChave.length === 0) return;
    throw erro;
  }
  if (juntos.length > perfis.length) registrarLog(`Perfis salvos por versão anterior cifrados neste navegador (${juntos.length - perfis.length}).`);
  if (comOutraChave.length > 0) informarTroca(comOutraChave, trocarChaves);
}

async function lerPerfis() {
  let situacao = await lerSituacao();
  while (situacao.semCifra.length > 0 && ["aberto", "semCifra"].includes(situacao.estado)) {
    await incluirPerfisSemCifra(situacao);
    situacao = await lerSituacao();
  }
  return situacao;
}

const comPerfis = (acao) => naFila(async () => acao(await lerPerfis()));

async function abrirPerfis() {
  try {
    await lerPerfis();
  } catch (erro) {
    if (!(erro instanceof ErroChaveIndisponivel)) throw erro;
    registrarFalha(erro);
  }
}

function guardarChaveDigitada() {
  sessionStorage.setItem(CHAVES_ARMAZENAMENTO.apiKey, lerApiKey());
  chaveDoPerfil = "";
  if (!perfilAtivo()) return;
  sessionStorage.removeItem(CHAVES_ARMAZENAMENTO.perfilAtivo);
  naFila(() => {});
}

const avisarPerfilAusente = (estado) => mostrarAviso(SITUACOES_SEM_USO[estado]?.aviso ?? "O perfil não está mais neste navegador.", "info");

function escolherPerfil() {
  const escolhido = seletorPerfil.value;
  return comPerfis(({ estado, perfis }) => {
    if (!escolhido) {
      deixarPerfilAtivo();
      return;
    }
    const perfil = perfis.find(({ nome }) => nome === escolhido);
    if (!perfil) {
      avisarPerfilAusente(estado);
      return;
    }
    usarChaveDoPerfil(escolhido, perfil.chave);
    registrarLog(`Perfil de credencial "${escolhido}" carregado.`);
    mostrarAviso(`Perfil ${escolhido} carregado.`, "success");
  });
}

function problemaParaSalvar(nome, chave) {
  if (!nome) return "Informe um apelido para o perfil.";
  if (!chave) return "Preencha a API Key antes de salvar o perfil.";
  return problemaNoPerfil({ nome, chave });
}

async function salvarPerfil() {
  const nome = campoApelido.value.trim();
  const chave = lerApiKey();
  const problema = problemaParaSalvar(nome, chave);
  if (problema) {
    mostrarAviso(problema, "error");
    return;
  }
  await comPerfis(async ({ estado, perfis, gravado }) => {
    if (SITUACOES_SEM_USO[estado]) {
      mostrarAviso(SITUACOES_SEM_USO[estado].aviso, "error");
      return;
    }
    await gravarPerfis([...perfis.filter((perfil) => perfil.nome !== nome), { nome, chave }], gravado);
    usarChaveDoPerfil(nome, chave);
    campoApelido.value = "";
    registrarLog(`Perfil de credencial "${nome}" salvo neste navegador.`);
    mostrarAviso("Perfil salvo neste navegador.", "success");
  });
}

async function removerPerfil() {
  const escolhido = seletorPerfil.value;
  if (!escolhido) {
    mostrarAviso("Selecione um perfil salvo para remover.", "info");
    return;
  }
  const confirmou = await pedirConfirmacao("Remover perfil",
    `O perfil ${escolhido} será apagado deste navegador. Se a chave dele estiver no campo, ela também será apagada. Deseja continuar?`);
  if (!confirmou) return;
  await comPerfis(async ({ estado, perfis, gravado }) => {
    const removidos = perfis.filter(({ nome }) => nome === escolhido);
    const restantes = perfis.filter(({ nome }) => nome !== escolhido);
    if (removidos.length === 0) {
      avisarPerfilAusente(estado);
      return;
    }
    await gravarPerfis(restantes, gravado);
    sessionStorage.removeItem(CHAVES_ARMAZENAMENTO.perfilAtivo);
    apagarChavesDosPerfis(removidos, restantes);
    registrarLog(`Perfil de credencial "${escolhido}" removido.`, "warn");
    mostrarAviso("Perfil removido.", "success");
  });
}

function confirmacaoDeApagarTodos({ estado, perfis, semCifra }) {
  if (SITUACOES_SEM_USO[estado]) {
    return "Os perfis gravados neste navegador serão apagados. A chave no campo também será apagada se for a do perfil ativo. Deseja continuar?";
  }
  const quantidade = juntarPerfis(perfis, semCifra).length;
  const descricao = quantidade === 1
    ? "O perfil deste navegador será apagado, com a API Key dele."
    : `Os ${quantidade} perfis deste navegador serão apagados, com as API Keys deles.`;
  return `${descricao} Se a chave no campo for de um perfil, ela também será apagada. Deseja continuar?`;
}

async function apagarTodosOsPerfis() {
  const antes = await lerSituacao();
  if (antes.estado === "vazio") {
    mostrarAviso("Não há perfis neste navegador.", "info");
    return;
  }
  const confirmou = await pedirConfirmacao("Apagar todos os perfis", confirmacaoDeApagarTodos(antes));
  if (!confirmou) return;
  await naFila(async () => {
    const { estado, perfis, semCifra } = await lerSituacao();
    await apagarChave().catch(registrarFalha);
    CHAVES_DOS_PERFIS.forEach((chave) => localStorage.removeItem(chave));
    deixarPerfilAtivo();
    apagarChavesDosPerfis([...perfis, ...semCifra], []);
    const contagem = SITUACOES_SEM_USO[estado] ? "" : ` (${juntarPerfis(perfis, semCifra).length})`;
    registrarLog(`Todos os perfis de credencial apagados deste navegador${contagem}.`, "warn");
    mostrarAviso("Perfis apagados deste navegador.", "success");
  });
}

export function iniciarCredencial() {
  campoChave = elemento("apiKeyInput");
  seletorPerfil = elemento("perfilSelect");
  campoApelido = elemento("perfilNomeInput");
  distintivoPerfil = elemento("perfilAtivoBadge");
  avisoDosPerfis = elemento("avisoDosPerfis");
  botaoApagar = elemento("apagarPerfisBtn");
  elemento("rotuloPerfis").appendChild(iconeInfo("guarda-api-key", explicarGuardaDaChave, TITULO_DA_GUARDA, "", "?"));

  campoChave.value = chaveDoPerfil || sessionStorage.getItem(CHAVES_ARMAZENAMENTO.apiKey) || "";
  desenharAntesDeLer();
  naFila(abrirPerfis);

  elemento("toggleApiKey").addEventListener("click", () => {
    campoChave.type = campoChave.type === "password" ? "text" : "password";
  });
  campoChave.addEventListener("input", guardarChaveDigitada);
  seletorPerfil.addEventListener("change", escolherPerfil);
  elemento("salvarPerfilBtn").addEventListener("click", salvarPerfil);
  elemento("removerPerfilBtn").addEventListener("click", removerPerfil);
  botaoApagar.addEventListener("click", () => apagarTodosOsPerfis().catch(avisarFalha));
}
