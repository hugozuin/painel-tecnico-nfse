import { criar, elemento, CHAVES_ARMAZENAMENTO, mostrarAviso, pedirConfirmacao, registrarLog } from "./shared.js";
import { iconeInfo, conteudoDoPopup, secaoDoPopup } from "./info.js";
import {
  MINIMO_DE_CARACTERES_DA_SENHA, ErroSenhaDoCofre, ErroCofreIlegivel, ErroCofreTrocado, ErroPerfisForaDoLimite,
  lerConteudoGuardado, juntarPerfis, conferirPendentes, problemaNaSenhaDoCofre, problemaNosPerfis, criarCofre, abrirCofre, lerPerfisDoCofre, regravarCofre
} from "./cofre.js";

const TITULO_DA_GUARDA = "Como a API Key fica guardada";
const ORIENTACAO_DA_SENHA = `Use pelo menos ${MINIMO_DE_CARACTERES_DA_SENHA} caracteres; uma frase com espaços serve. Sem a senha, os perfis não podem ser recuperados.`;

function explicarGuardaDaChave() {
  return conteudoDoPopup(TITULO_DA_GUARDA, [
    ...secaoDoPopup("Perfis", "Ficam cifrados neste navegador (localStorage) com a senha do cofre, que não é gravada em lugar nenhum. Duram até serem apagados aqui ou até a limpeza dos dados do navegador. Mesmo cifrados, não salve perfis em computador compartilhado."),
    ...secaoDoPopup("Senha do cofre", `Abre os perfis só nesta aba: recarregar ou fechar a aba bloqueia de novo. ${ORIENTACAO_DA_SENHA} Se esquecer, apague todos os perfis e salve de novo.`),
    ...secaoDoPopup("Chave de um perfil", "Carregada no campo, fica só na memória desta aba, sem ser gravada. Bloquear o cofre ou recarregar a página tira a chave do campo; ao desbloquear, a do perfil ativo volta."),
    ...secaoDoPopup("Chave digitada sem perfil", "Fica só nesta aba (sessionStorage) e some quando ela é fechada."),
    ...secaoDoPopup("Envio", "A chave nunca passa pelo servidor desta ferramenta: vai direto do seu navegador para a API PlugNotas.")
  ]);
}

const MODOS_COM_SENHA = {
  criacao: { rotulo: "Crie a senha do cofre", principal: "Criar cofre", confirmacao: true, cancelar: true, preenchimento: "new-password" },
  antigo: { rotulo: "Crie a senha do cofre", principal: "Proteger perfis", confirmacao: true, cancelar: false, preenchimento: "new-password" },
  bloqueado: { rotulo: "Senha do cofre", principal: "Desbloquear", confirmacao: false, cancelar: false, preenchimento: "current-password" },
  troca: { rotulo: "Nova senha do cofre", principal: "Trocar a senha", confirmacao: true, cancelar: true, preenchimento: "new-password" }
};

const AVISOS_DE_COFRE_FECHADO = {
  antigo: "Proteja antes os perfis antigos com a senha do cofre.",
  bloqueado: "Desbloqueie o cofre para usar os perfis.",
  ilegivel: "Os perfis gravados não puderam ser lidos. Apague todos os perfis para salvar de novo."
};

const AVISO_DE_COFRE_OCUPADO = "Aguarde a operação do cofre de perfis terminar.";
const AVISO_DE_OUTRA_CHAVE = "Cofre bloqueado: há perfil com outra API Key gravada fora dele. Desbloqueie para escolher qual fica.";
const MAXIMO_DE_APELIDOS_LISTADOS = 10;

let cofreAberto = null;
let chaveDoPerfil = "";
let criacaoPedida = false;
let trocaPedida = false;
let ocupado = false;
let ultimoDesenho = 0;
let ultimoModo = "";

let campoChave;
let seletorPerfil;
let campoApelido;
let distintivoPerfil;
let formularioDoCofre;
let textoDoCofre;
let camposDoCofre;
let rotuloDaSenha;
let campoSenha;
let areaDaConfirmacao;
let campoConfirmacao;
let botaoPrincipal;
let botaoCancelar;
let botaoBloquear;
let botaoTrocar;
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
const CHAVES_DOS_PERFIS = [CHAVES_ARMAZENAMENTO.cofrePerfis, CHAVES_ARMAZENAMENTO.perfisSemCifra];
const lerGravado = () => JSON.stringify(CHAVES_DOS_PERFIS.map((chave) => localStorage.getItem(chave)));
const lerGuardados = () => lerConteudoGuardado(...CHAVES_DOS_PERFIS.map((chave) => localStorage.getItem(chave)));

function gravarCofre(cofre, { manterSemCifra = false } = {}) {
  const conteudo = JSON.stringify(cofre);
  if (lerConteudoGuardado(conteudo).tipo !== "cofre") throw new ErroCofreIlegivel("O cofre montado não seria lido de volta; nada foi gravado.");
  localStorage.setItem(CHAVES_ARMAZENAMENTO.cofrePerfis, conteudo);
  if (!manterSemCifra) localStorage.removeItem(CHAVES_ARMAZENAMENTO.perfisSemCifra);
}

function avisarCofreMudou() {
  mostrarAviso("Os perfis mudaram em outra aba deste navegador. Nada foi alterado aqui; confira e tente de novo.", "info");
}

function semMudancaDesde(gravadoAntes) {
  if (lerGravado() === gravadoAntes) return true;
  avisarCofreMudou();
  return false;
}

function tirarChaveDoPerfilDoCampo() {
  const estavaNoCampo = Boolean(chaveDoPerfil) && campoChave?.value === chaveDoPerfil;
  if (estavaNoCampo) campoChave.value = "";
  chaveDoPerfil = "";
  return estavaNoCampo;
}

function fecharCofre() {
  cofreAberto = null;
  trocaPedida = false;
  return tirarChaveDoPerfilDoCampo();
}

function avisarFalhaNoCofre(erro) {
  if (erro instanceof ErroPerfisForaDoLimite) {
    mostrarAviso(`${erro.message} Nada foi gravado.`, "error");
    return;
  }
  registrarLog(`Cofre de perfis: erro inesperado: ${erro?.message || erro}`, "error");
  mostrarAviso("Não foi possível concluir a operação no cofre de perfis.", "error");
}

const protegido = (acao) => (...argumentos) => acao(...argumentos).catch(avisarFalhaNoCofre);

function bloquearPorMudancaExterna(aberto, motivo) {
  if (cofreAberto !== aberto) return false;
  fecharCofre();
  registrarLog(`Cofre de perfis bloqueado nesta aba: ${motivo}`, "warn");
  return true;
}

async function lerSituacao() {
  const guardado = lerGuardados();
  if (guardado.tipo !== "cofre") {
    fecharCofre();
    return { ...guardado, estado: guardado.tipo };
  }
  const bloqueado = { ...guardado, estado: "bloqueado" };
  const aberto = cofreAberto;
  if (!aberto) return bloqueado;
  try {
    const doCofre = await lerPerfisDoCofre(guardado.cofre, aberto);
    if (conferirPendentes(doCofre, guardado.pendentes).trocas.length === 0) {
      return { ...guardado, estado: "aberto", perfis: juntarPerfis(doCofre, guardado.pendentes) };
    }
    if (bloquearPorMudancaExterna(aberto, "há perfil com outra API Key gravada fora dele.")) mostrarAviso(AVISO_DE_OUTRA_CHAVE, "info");
  } catch (erro) {
    if (!(erro instanceof ErroCofreTrocado || erro instanceof ErroCofreIlegivel)) throw erro;
    bloquearPorMudancaExterna(aberto, erro instanceof ErroCofreTrocado
      ? "ele foi recriado ou teve a senha trocada em outra aba."
      : "o conteúdo gravado foi alterado fora do painel.");
  }
  return bloqueado;
}

function quantidadeDePerfis(situacao) {
  return situacao.estado === "bloqueado" ? situacao.cofre.perfis.length + situacao.pendentes.length : situacao.perfis.length;
}

const contarPerfis = (quantidade) => (quantidade === 1 ? "1 perfil" : `${quantidade} perfis`);

function modoDoCofre(situacao) {
  if (situacao.estado === "vazio") return criacaoPedida ? "criacao" : "";
  if (situacao.estado === "aberto") return trocaPedida ? "troca" : "aberto";
  return situacao.estado;
}

function explicarPendentes(quantidade) {
  if (quantidade === 0) return "";
  return quantidade === 1
    ? " 1 perfil salvo sem cifra por versão anterior entra no cofre ao desbloquear."
    : ` ${quantidade} perfis salvos sem cifra por versão anterior entram no cofre ao desbloquear.`;
}

function explicarModo(modo, situacao) {
  if (modo === "criacao") return `Os perfis ficam cifrados neste navegador com uma senha só sua, que não é gravada. ${ORIENTACAO_DA_SENHA}`;
  if (modo === "antigo") {
    const quantidade = situacao.perfis.length;
    const sujeito = quantidade === 1 ? "1 perfil salvo por versão anterior está" : `${quantidade} perfis salvos por versão anterior estão`;
    return `${sujeito} sem proteção neste navegador. Crie a senha do cofre para cifrar e voltar a usar. ${ORIENTACAO_DA_SENHA}`;
  }
  if (modo === "bloqueado") {
    const quantidade = situacao.cofre.perfis.length;
    const conteudo = quantidade === 0
      ? "Cofre sem perfis neste navegador."
      : `${contarPerfis(quantidade)} ${quantidade === 1 ? "cifrado" : "cifrados"} neste navegador.`;
    return `${conteudo}${explicarPendentes(situacao.pendentes.length)} Digite a senha do cofre para usar nesta aba.`;
  }
  if (modo === "aberto") return "Cofre aberto nesta aba. Recarregar ou fechar a aba bloqueia de novo.";
  if (modo === "troca") return `Os perfis serão cifrados de novo com a nova senha. ${ORIENTACAO_DA_SENHA}`;
  return "Os perfis gravados neste navegador não puderam ser lidos: formato desconhecido ou alterado fora do painel. Apague todos os perfis para salvar de novo.";
}

function desenharSeletor(situacao, selecionado) {
  const nomes = situacao.estado === "aberto"
    ? situacao.perfis.map(({ nome }) => nome)
    : ["antigo", "bloqueado"].includes(situacao.estado) && selecionado ? [selecionado] : [];
  seletorPerfil.replaceChildren(criar("option", { value: "", texto: "Chave digitada agora" }), ...nomes.map((nome) => criar("option", { value: nome, texto: nome })));
  seletorPerfil.value = nomes.includes(selecionado) ? selecionado : "";
  seletorPerfil.disabled = ["antigo", "bloqueado", "ilegivel"].includes(situacao.estado);
}

function textoDoDistintivo(situacao, selecionado) {
  if (situacao.estado === "vazio") return "Nenhum perfil neste navegador";
  if (situacao.estado === "antigo") return "Perfis sem proteção";
  if (situacao.estado === "ilegivel") return "Perfis ilegíveis";
  const ativo = selecionado && (situacao.estado === "bloqueado" || situacao.perfis.some(({ nome }) => nome === selecionado));
  if (ativo) return `Perfil ativo: ${selecionado}`;
  if (situacao.estado === "bloqueado") return "Cofre bloqueado";
  const quantidade = quantidadeDePerfis(situacao);
  return quantidade === 0 ? "Cofre sem perfis" : `${contarPerfis(quantidade)} no cofre`;
}

const controlesDoCofre = () => [campoSenha, campoConfirmacao, botaoPrincipal, botaoCancelar, botaoBloquear, botaoTrocar, botaoApagar];

function desenharCofre(situacao) {
  const modo = modoDoCofre(situacao);
  const comSenha = MODOS_COM_SENHA[modo];
  if (MODOS_COM_SENHA[ultimoModo] && ultimoModo !== modo) lerSenhasDoFormulario();
  ultimoModo = modo;
  formularioDoCofre.hidden = modo === "";
  textoDoCofre.textContent = modo ? explicarModo(modo, situacao) : "";
  camposDoCofre.hidden = !comSenha;
  botaoPrincipal.hidden = !comSenha;
  botaoCancelar.hidden = !comSenha?.cancelar;
  botaoBloquear.hidden = modo !== "aberto";
  botaoTrocar.hidden = modo !== "aberto";
  if (comSenha) {
    rotuloDaSenha.textContent = comSenha.rotulo;
    areaDaConfirmacao.hidden = !comSenha.confirmacao;
    campoSenha.setAttribute("autocomplete", comSenha.preenchimento);
    botaoPrincipal.textContent = comSenha.principal;
  }
  controlesDoCofre().forEach((controle) => {
    controle.disabled = ocupado;
  });
  botaoApagar.disabled = ocupado || situacao.estado === "vazio";
}

async function desenharCredencial(selecionado = perfilAtivo()) {
  const desenho = ++ultimoDesenho;
  const situacao = await lerSituacao();
  if (desenho !== ultimoDesenho) return;
  desenharSeletor(situacao, selecionado);
  distintivoPerfil.textContent = textoDoDistintivo(situacao, selecionado);
  desenharCofre(situacao);
}

function devolverFoco() {
  if (!campoSenha.closest("[hidden]")) campoSenha.focus();
  else if (!seletorPerfil.disabled) seletorPerfil.focus();
  else campoApelido.focus();
}

async function comCofreOcupado(acao) {
  if (ocupado) {
    mostrarAviso(AVISO_DE_COFRE_OCUPADO, "info");
    return;
  }
  ocupado = true;
  controlesDoCofre().forEach((controle) => {
    controle.disabled = true;
  });
  try {
    await acao();
  } catch (erro) {
    avisarFalhaNoCofre(erro);
  } finally {
    ocupado = false;
    await desenharCredencial();
  }
}

function lerSenhasDoFormulario() {
  const senhas = { senha: campoSenha.value, confirmacao: campoConfirmacao.value };
  campoSenha.value = "";
  campoConfirmacao.value = "";
  return senhas;
}

const problemaNaSenhaNova = ({ senha, confirmacao }) => problemaNaSenhaDoCofre(senha) || (senha === confirmacao ? "" : "A confirmação não confere com a senha.");

function apagarChaveDoCampo() {
  campoChave.value = "";
  chaveDoPerfil = "";
  sessionStorage.removeItem(CHAVES_ARMAZENAMENTO.apiKey);
}

function apagarChavesDosPerfis(perfisApagados, perfisRestantes) {
  const aindaEmUso = new Set(perfisRestantes.map((perfil) => perfil.chave));
  const chavesApagadas = new Set(perfisApagados.map((perfil) => perfil.chave).filter((chave) => !aindaEmUso.has(chave)));
  if (chavesApagadas.has(lerApiKey())) campoChave.value = "";
  if (chavesApagadas.has(chaveDoPerfil)) chaveDoPerfil = "";
  if (chavesApagadas.has(sessionStorage.getItem(CHAVES_ARMAZENAMENTO.apiKey))) sessionStorage.removeItem(CHAVES_ARMAZENAMENTO.apiKey);
}

function guardarChaveDigitada() {
  sessionStorage.setItem(CHAVES_ARMAZENAMENTO.apiKey, lerApiKey());
  chaveDoPerfil = "";
  if (!perfilAtivo()) return;
  sessionStorage.removeItem(CHAVES_ARMAZENAMENTO.perfilAtivo);
  desenharCredencial().catch(avisarFalhaNoCofre);
}

function usarChaveDoPerfil(nome, chave) {
  sessionStorage.setItem(CHAVES_ARMAZENAMENTO.perfilAtivo, nome);
  sessionStorage.removeItem(CHAVES_ARMAZENAMENTO.apiKey);
  campoChave.value = chave;
  chaveDoPerfil = chave;
}

function restaurarChaveDoPerfilAtivo(perfis) {
  const perfil = perfis.find(({ nome }) => nome === perfilAtivo());
  if (perfil && ["", perfil.chave].includes(lerApiKey())) usarChaveDoPerfil(perfil.nome, perfil.chave);
}

function concluirSalvamento(nome, chave) {
  usarChaveDoPerfil(nome, chave);
  campoApelido.value = "";
  registrarLog(`Perfil de credencial "${nome}" salvo neste navegador.`);
  mostrarAviso("Perfil salvo neste navegador.", "success");
}

async function criarCofreNovo(senhas) {
  const problema = problemaNaSenhaNova(senhas);
  if (problema) {
    mostrarAviso(problema, "error");
    return;
  }
  const gravadoAntes = lerGravado();
  if (lerGuardados().tipo !== "vazio") {
    avisarCofreMudou();
    return;
  }
  const nome = campoApelido.value.trim();
  const apiKey = lerApiKey();
  const perfis = nome && apiKey ? [{ nome, chave: apiKey }] : [];
  const { cofre, aberto } = await criarCofre(senhas.senha, perfis);
  criacaoPedida = false;
  if (!semMudancaDesde(gravadoAntes)) return;
  gravarCofre(cofre);
  cofreAberto = aberto;
  registrarLog("Cofre de perfis criado neste navegador.");
  if (perfis.length) concluirSalvamento(nome, apiKey);
  else mostrarAviso("Cofre de perfis criado.", "success");
}

async function protegerPerfisAntigos(senhas) {
  const problema = problemaNaSenhaNova(senhas);
  if (problema) {
    mostrarAviso(problema, "error");
    return;
  }
  const gravadoAntes = lerGravado();
  const antigo = lerGuardados();
  if (antigo.tipo !== "antigo") {
    avisarCofreMudou();
    return;
  }
  const { cofre, aberto } = await criarCofre(senhas.senha, antigo.perfis);
  const conferidos = await lerPerfisDoCofre(cofre, aberto);
  const iguais = conferidos.length === antigo.perfis.length
    && conferidos.every((perfil, indice) => perfil.nome === antigo.perfis[indice].nome && perfil.chave === antigo.perfis[indice].chave);
  if (!iguais) throw new ErroCofreIlegivel("A conferência dos perfis cifrados falhou; nada foi gravado.");
  if (!semMudancaDesde(gravadoAntes)) return;
  gravarCofre(cofre);
  cofreAberto = aberto;
  restaurarChaveDoPerfilAtivo(conferidos);
  registrarLog(`Perfis antigos cifrados no cofre deste navegador (${antigo.perfis.length}).`);
  mostrarAviso("Perfis protegidos com a senha do cofre.", "success");
}

function listarApelidos(apelidos) {
  const listados = apelidos.slice(0, MAXIMO_DE_APELIDOS_LISTADOS);
  const restantes = apelidos.length - listados.length;
  return new Intl.ListFormat("pt-BR").format(restantes > 0 ? [...listados, `mais ${restantes}`] : listados);
}

function confirmarTrocaDeChaves(apelidos) {
  const nomes = listarApelidos(apelidos);
  const mensagem = apelidos.length === 1
    ? `O perfil ${nomes} tem outra API Key gravada neste navegador fora do cofre, como faz a versão anterior do painel. Confirme só se você salvou essa chave: ela substitui a do cofre. Se cancelar, a chave do cofre continua e a outra é apagada.`
    : `Os perfis ${nomes} têm outra API Key gravada neste navegador fora do cofre, como faz a versão anterior do painel. Confirme só se você salvou todas essas chaves: elas substituem as do cofre. Se cancelar, as chaves do cofre continuam e as outras são apagadas.`;
  return pedirConfirmacao("Trocar a API Key do cofre", mensagem, { focarCancelar: true });
}

function registrarPendentesNoCofre(incluidos, trocas, trocarChaves) {
  if (incluidos > 0) registrarLog(`Perfis salvos sem cifra por versão anterior incluídos no cofre (${incluidos}).`);
  if (trocas.length === 0) return;
  const resultado = trocarChaves
    ? `API Key do cofre trocada pela gravada fora dele: ${listarApelidos(trocas)}.`
    : `API Key do cofre mantida e a gravada fora dele apagada: ${listarApelidos(trocas)}.`;
  registrarLog(resultado, "warn");
  mostrarAviso(resultado, "info");
}

async function desbloquearCofre({ senha }) {
  if (!senha) {
    mostrarAviso("Digite a senha do cofre.", "error");
    return;
  }
  const gravadoAntes = lerGravado();
  const guardado = lerGuardados();
  if (guardado.tipo !== "cofre") return;
  try {
    const { aberto, perfis, cofreReforcado } = await abrirCofre(guardado.cofre, senha);
    const { problema, trocas } = conferirPendentes(perfis, guardado.pendentes);
    const trocarChaves = trocas.length > 0 && await confirmarTrocaDeChaves(trocas);
    const juntos = juntarPerfis(perfis, guardado.pendentes, { trocarChaves });
    const incluirPendentes = guardado.pendentes.length > 0 && problema === "";
    const cofreNovo = incluirPendentes ? await regravarCofre(cofreReforcado || guardado.cofre, aberto, juntos) : cofreReforcado;
    if (!semMudancaDesde(gravadoAntes)) return;
    if (cofreNovo) gravarCofre(cofreNovo, { manterSemCifra: problema !== "" });
    cofreAberto = aberto;
    if (cofreReforcado) registrarLog("Cofre de perfis cifrado de novo com a proteção atual.");
    if (problema) registrarLog(`Perfis salvos sem cifra por versão anterior ficaram fora do cofre: ${problema}`, "warn");
    else registrarPendentesNoCofre(juntos.length - perfis.length, trocas, trocarChaves);
    restaurarChaveDoPerfilAtivo(juntos);
    registrarLog("Cofre de perfis desbloqueado nesta aba.");
    mostrarAviso("Cofre desbloqueado nesta aba.", "success");
  } catch (erro) {
    if (erro instanceof ErroSenhaDoCofre) {
      registrarLog("Senha do cofre de perfis incorreta.", "warn");
      mostrarAviso("Senha do cofre incorreta.", "error");
      return;
    }
    if (erro instanceof ErroCofreIlegivel) {
      registrarLog("Cofre de perfis com conteúdo ilegível.", "warn");
      mostrarAviso(AVISOS_DE_COFRE_FECHADO.ilegivel, "error");
      return;
    }
    throw erro;
  }
}

async function trocarSenhaDoCofre(senhas) {
  const problema = problemaNaSenhaNova(senhas);
  if (problema) {
    mostrarAviso(problema, "error");
    return;
  }
  const gravadoAntes = lerGravado();
  const situacao = await lerSituacao();
  if (situacao.estado !== "aberto") return;
  const { cofre, aberto } = await criarCofre(senhas.senha, situacao.perfis);
  if (!semMudancaDesde(gravadoAntes)) return;
  gravarCofre(cofre);
  cofreAberto = aberto;
  trocaPedida = false;
  registrarLog("Senha do cofre de perfis trocada.");
  mostrarAviso("Senha do cofre trocada.", "success");
}

const ACOES_DO_FORMULARIO = { criacao: criarCofreNovo, antigo: protegerPerfisAntigos, bloqueado: desbloquearCofre, troca: trocarSenhaDoCofre };

async function enviarFormularioDoCofre(evento) {
  evento.preventDefault();
  const senhas = lerSenhasDoFormulario();
  await comCofreOcupado(async () => {
    const acao = ACOES_DO_FORMULARIO[modoDoCofre(await lerSituacao())];
    if (acao) await acao(senhas);
  });
  devolverFoco();
}

async function escolherPerfil() {
  const escolhido = seletorPerfil.value;
  sessionStorage.setItem(CHAVES_ARMAZENAMENTO.perfilAtivo, escolhido);
  if (!escolhido) {
    tirarChaveDoPerfilDoCampo();
    await desenharCredencial("");
    return;
  }
  const situacao = await lerSituacao();
  if (perfilAtivo() !== escolhido) return;
  const perfil = cofreAberto && situacao.estado === "aberto" ? situacao.perfis.find(({ nome }) => nome === escolhido) : undefined;
  if (!perfil) {
    await desenharCredencial();
    return;
  }
  usarChaveDoPerfil(escolhido, perfil.chave);
  await desenharCredencial(escolhido);
  registrarLog(`Perfil de credencial "${escolhido}" carregado.`);
  mostrarAviso(`Perfil ${escolhido} carregado.`, "success");
}

async function salvarPerfil() {
  const nome = campoApelido.value.trim();
  const apiKey = lerApiKey();
  if (!nome) {
    mostrarAviso("Informe um apelido para o perfil.", "error");
    return;
  }
  if (!apiKey) {
    mostrarAviso("Preencha a API Key antes de salvar o perfil.", "error");
    return;
  }
  const problemaNoPerfil = problemaNosPerfis([{ nome, chave: apiKey }]);
  if (problemaNoPerfil) {
    mostrarAviso(problemaNoPerfil, "error");
    return;
  }
  await comCofreOcupado(async () => {
    const gravadoAntes = lerGravado();
    const situacao = await lerSituacao();
    if (situacao.estado === "vazio") {
      criacaoPedida = true;
      mostrarAviso("Crie a senha do cofre para salvar o perfil.", "info");
      return;
    }
    if (situacao.estado !== "aberto") {
      mostrarAviso(AVISOS_DE_COFRE_FECHADO[situacao.estado], "info");
      return;
    }
    const perfis = [...situacao.perfis.filter((perfil) => perfil.nome !== nome), { nome, chave: apiKey }];
    const cofre = await regravarCofre(situacao.cofre, cofreAberto, perfis);
    if (!semMudancaDesde(gravadoAntes)) return;
    gravarCofre(cofre);
    concluirSalvamento(nome, apiKey);
  });
  if (!campoSenha.closest("[hidden]")) campoSenha.focus();
}

async function removerPerfil() {
  const escolhido = seletorPerfil.value;
  if (!escolhido) {
    mostrarAviso("Selecione um perfil salvo para remover.", "info");
    return;
  }
  const antes = await lerSituacao();
  if (antes.estado !== "aberto") {
    mostrarAviso(AVISOS_DE_COFRE_FECHADO[antes.estado] || "Selecione um perfil salvo para remover.", "info");
    return;
  }
  const confirmou = await pedirConfirmacao("Remover perfil",
    `O perfil ${escolhido} será apagado deste navegador. Se a chave dele estiver no campo, ela também será apagada. Deseja continuar?`);
  if (!confirmou) return;
  await comCofreOcupado(async () => {
    const gravadoAntes = lerGravado();
    const situacao = await lerSituacao();
    if (situacao.estado !== "aberto") {
      mostrarAviso(AVISOS_DE_COFRE_FECHADO[situacao.estado] || "O perfil não está mais neste navegador.", "info");
      return;
    }
    const restantes = situacao.perfis.filter((perfil) => perfil.nome !== escolhido);
    const cofre = await regravarCofre(situacao.cofre, cofreAberto, restantes);
    if (!semMudancaDesde(gravadoAntes)) return;
    gravarCofre(cofre);
    sessionStorage.removeItem(CHAVES_ARMAZENAMENTO.perfilAtivo);
    apagarChavesDosPerfis(situacao.perfis.filter((perfil) => perfil.nome === escolhido), restantes);
    registrarLog(`Perfil de credencial "${escolhido}" removido.`, "warn");
    mostrarAviso("Perfil removido.", "success");
  });
}

function confirmacaoDeApagarTodos(situacao) {
  const quantidade = quantidadeDePerfis(situacao);
  const chaveDoAtivo = "A chave no campo também será apagada se for a do perfil ativo.";
  if (situacao.estado === "ilegivel") return `Os perfis ilegíveis deste navegador serão apagados. ${chaveDoAtivo} Deseja continuar?`;
  if (quantidade === 0) return "O cofre deste navegador, sem perfis, será apagado com a senha. Para salvar perfis de novo, crie outra senha. Deseja continuar?";
  if (situacao.estado === "bloqueado") {
    const sujeito = quantidade === 1 ? "O perfil cifrado deste navegador será apagado" : `Os ${quantidade} perfis cifrados deste navegador serão apagados`;
    return `${sujeito}, com o cofre. Use esta opção também se esqueceu a senha: sem ela, os perfis não podem ser recuperados. ${chaveDoAtivo} Deseja continuar?`;
  }
  const descricao = quantidade === 1
    ? "O perfil deste navegador será apagado, com a API Key dele."
    : `Os ${quantidade} perfis deste navegador serão apagados, com as API Keys deles.`;
  return `${descricao} Se a chave no campo for de um perfil, ela também será apagada. Deseja continuar?`;
}

async function apagarTodosOsPerfis() {
  if (ocupado) {
    mostrarAviso(AVISO_DE_COFRE_OCUPADO, "info");
    return;
  }
  const situacao = await lerSituacao();
  if (situacao.estado === "vazio") {
    mostrarAviso("Não há perfis neste navegador.", "info");
    return;
  }
  const confirmou = await pedirConfirmacao("Apagar todos os perfis", confirmacaoDeApagarTodos(situacao));
  if (!confirmou) return;
  await comCofreOcupado(async () => {
    const atual = await lerSituacao();
    CHAVES_DOS_PERFIS.forEach((chave) => localStorage.removeItem(chave));
    apagarChavesDosPerfis([...atual.perfis, ...atual.pendentes], []);
    if (["bloqueado", "ilegivel"].includes(atual.estado) && perfilAtivo()) apagarChaveDoCampo();
    sessionStorage.removeItem(CHAVES_ARMAZENAMENTO.perfilAtivo);
    fecharCofre();
    criacaoPedida = false;
    registrarLog(`Todos os perfis de credencial apagados deste navegador (${quantidadeDePerfis(atual)}).`, "warn");
    mostrarAviso("Perfis apagados deste navegador.", "success");
  });
}

async function bloquearCofre() {
  const chaveSaiuDoCampo = fecharCofre();
  registrarLog("Cofre de perfis bloqueado nesta aba.");
  mostrarAviso(chaveSaiuDoCampo ? "Cofre bloqueado. A chave do perfil saiu do campo." : "Cofre bloqueado.", "info");
  await desenharCredencial();
  devolverFoco();
}

async function cancelarSenhaDoCofre() {
  lerSenhasDoFormulario();
  criacaoPedida = false;
  trocaPedida = false;
  await desenharCredencial();
  devolverFoco();
}

async function pedirTrocaDeSenha() {
  trocaPedida = true;
  await desenharCredencial();
  devolverFoco();
}

export function iniciarCredencial() {
  campoChave = elemento("apiKeyInput");
  seletorPerfil = elemento("perfilSelect");
  campoApelido = elemento("perfilNomeInput");
  distintivoPerfil = elemento("perfilAtivoBadge");
  formularioDoCofre = elemento("cofrePerfis");
  textoDoCofre = elemento("cofreTexto");
  camposDoCofre = elemento("cofreCampos");
  rotuloDaSenha = elemento("rotuloSenhaCofre");
  campoSenha = elemento("senhaCofreInput");
  areaDaConfirmacao = elemento("campoConfirmacaoCofre");
  campoConfirmacao = elemento("confirmacaoSenhaCofreInput");
  botaoPrincipal = elemento("cofrePrincipalBtn");
  botaoCancelar = elemento("cofreCancelarBtn");
  botaoBloquear = elemento("bloquearCofreBtn");
  botaoTrocar = elemento("trocarSenhaCofreBtn");
  botaoApagar = elemento("apagarPerfisBtn");
  elemento("rotuloPerfis").appendChild(iconeInfo("guarda-api-key", explicarGuardaDaChave, TITULO_DA_GUARDA, "", "?"));

  campoChave.value = chaveDoPerfil || sessionStorage.getItem(CHAVES_ARMAZENAMENTO.apiKey) || "";
  desenharCredencial().catch(avisarFalhaNoCofre);

  elemento("toggleApiKey").addEventListener("click", () => {
    campoChave.type = campoChave.type === "password" ? "text" : "password";
  });
  campoChave.addEventListener("input", guardarChaveDigitada);
  seletorPerfil.addEventListener("change", protegido(escolherPerfil));
  elemento("salvarPerfilBtn").addEventListener("click", protegido(salvarPerfil));
  elemento("removerPerfilBtn").addEventListener("click", protegido(removerPerfil));
  botaoApagar.addEventListener("click", protegido(apagarTodosOsPerfis));
  formularioDoCofre.addEventListener("submit", protegido(enviarFormularioDoCofre));
  botaoCancelar.addEventListener("click", protegido(cancelarSenhaDoCofre));
  botaoBloquear.addEventListener("click", protegido(bloquearCofre));
  botaoTrocar.addEventListener("click", protegido(pedirTrocaDeSenha));
}
