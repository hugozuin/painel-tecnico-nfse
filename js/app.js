import {
  elemento, criar, iniciarTema, identificacao, atualizarRotuloUsuario,
  mostrarAviso, pedirConfirmacao, baixarArquivo, carimboDeTempo, levarDadosSensiveisParaAba
} from "./shared.js";
import { registrarLog, limparLogs, textoDosLogs, ouvirLogs } from "./registro.js";
import { carregarDefinicoes, definicoes, enderecoRepositorio } from "./definicoes.js";
import { iniciarCredencial } from "./credencial.js";
import { iniciarInfo, fecharPopup } from "./info.js";

const NOME_APLICACAO = "Painel Técnico NFS-e";

const telasFixas = [
  {
    id: "depara", grupo: "Ferramentas", titulo: "De-para do Nacional", tela: "depara", ordem: 1,
    resumo: "Tags do XML do Nacional nos leiautes 1.02 e 1.01, com as regras de negócio e o campo do PlugNotas que preenche cada uma."
  },
  {
    id: "ibscbs", grupo: "Ferramentas", titulo: "Relação IBS e CBS", tela: "ibscbs", ordem: 2,
    resumo: "Pesquise um item da LC 116, um código de operação (indOp) ou um CST e veja os códigos relacionados e quando o grupo do IBS e da CBS se aplica."
  },
  {
    id: "validador", grupo: "Ferramentas", titulo: "Validador de JSON", tela: "validador", ordem: 3,
    resumo: "Confere o corpo de emissão antes do envio. Cada achado informa a fonte: XSD e anexos do Nacional, documentação da API, lib, script ou cálculo."
  },
  {
    id: "situacao", grupo: "Ferramentas", titulo: "Situação da NT 009", tela: "situacao", ordem: 4,
    resumo: "O que cada item da Nota Técnica 009 já permite na produção, na produção restrita e no PlugNotas, com datas e fontes."
  }
];

const ordemGrupos = ["Notas", "Empresa", "Nacional", "Ferramentas"];

let catalogo = [];
let navegacao = 0;
let rotaAtual = null;
let telaAtual = null;
let confirmandoSaida = false;

function montarCatalogo() {
  const plugnotas = (definicoes.rotas?.rotas || []).map((rota) => ({ ...rota, origem: "plugnotas" }));
  const nacional = (definicoes.rotasNacional?.rotas || []).map((rota) => ({ ...rota, origem: "nacional" }));
  catalogo = [...plugnotas, ...nacional, ...telasFixas];
}

function desenharMenu() {
  const menu = elemento("menuLateral");
  menu.textContent = "";
  const posicao = (grupo) => {
    const indice = ordemGrupos.indexOf(grupo);
    return indice === -1 ? ordemGrupos.length : indice;
  };
  const visiveis = catalogo.filter((rota) => !rota.oculta);
  const grupos = [...new Set(visiveis.map((rota) => rota.grupo))].sort((a, b) => posicao(a) - posicao(b));

  grupos.forEach((grupo) => {
    const itens = visiveis
      .filter((rota) => rota.grupo === grupo)
      .sort((primeira, segunda) => (primeira.ordem || 99) - (segunda.ordem || 99));
    menu.appendChild(criar("div", { class: "menu-grupo" }, [
      criar("span", { class: "menu-grupo-titulo", texto: grupo }),
      ...itens.map((rota) => criar("a", { class: "menu-item", href: `#${rota.id}`, dados: { rota: rota.id }, title: rota.resumo || "" }, [
        criar("span", { class: "menu-item-titulo", texto: rota.titulo }),
        rota.sensivel ? criar("span", { class: "menu-marca", texto: "sensível" }) : null
      ]))
    ]));
  });
}

const TELAS = {
  resolve: () => import("./telas/resolve.js"),
  depara: () => import("./telas/depara.js"),
  ibscbs: () => import("./telas/ibscbs.js"),
  validador: () => import("./telas/validador.js"),
  situacao: () => import("./telas/situacao.js"),
  nacional: () => import("./telas/nacional.js"),
  variantes: () => import("./telas/variantes.js"),
  rota: () => import("./telas/lote.js")
};

function tipoDaTela(rota) {
  if (["resolve", "depara", "ibscbs", "validador", "situacao"].includes(rota.tela)) return rota.tela;
  if (rota.origem === "nacional") return "nacional";
  return rota.tela === "variantes" ? "variantes" : "rota";
}

function contextoDaRota(rota) {
  if (rota.origem === "nacional") {
    return { exigeApiKey: false, concorrencia: 3, descricaoBase: "", base: () => "" };
  }
  return {
    exigeApiKey: true,
    concorrencia: 5,
    descricaoBase: definicoes.rotas?.base || "",
    base: () => definicoes.rotas?.base || ""
  };
}

function cabecalhoDaPagina(rota) {
  return criar("header", { class: "cabecalho-pagina" }, [
    criar("span", { class: "cabecalho-grupo", texto: rota.grupo }),
    criar("h1", { texto: rota.titulo }),
    rota.resumo ? criar("p", { texto: rota.resumo }) : null
  ]);
}

function marcarMenu(rota) {
  document.querySelectorAll(".menu-item").forEach((item) => item.classList.toggle("ativo", item.dataset.rota === rota.id));
}

function ficarNaTelaAtual(veioDoEndereco) {
  if (veioDoEndereco && rotaAtual) history.replaceState(null, "", `#${rotaAtual.id}`);
}

async function confirmarSaida() {
  confirmandoSaida = true;
  const confirmou = await pedirConfirmacao("Sair da tela", "Há uma execução em andamento nesta tela. Sair cancela os itens que ainda não foram processados. Deseja sair?");
  confirmandoSaida = false;
  if (!confirmou) return false;
  if (telaAtual.emExecucao()) {
    telaAtual.desmontar();
    registrarLog(`${rotaAtual.titulo}: execução cancelada ao sair da tela.`, "warn");
  }
  return true;
}

async function abrirRota(id, veioDoEndereco = false) {
  if (confirmandoSaida || (telaAtual?.emExecucao?.() && !elemento("confirmModal").hidden)) {
    ficarNaTelaAtual(veioDoEndereco);
    return;
  }
  const rota = catalogo.find((item) => item.id === id) || catalogo[0];
  if (!rota) return;
  if (telaAtual?.emExecucao?.() && !(await confirmarSaida())) {
    ficarNaTelaAtual(veioDoEndereco);
    return;
  }
  telaAtual?.desmontar?.();
  mostrarRota(rota);
}

function mostrarRota(rota) {
  const marca = ++navegacao;
  rotaAtual = rota;
  telaAtual = null;
  fecharPopup();

  const conteudo = elemento("conteudo");
  conteudo.textContent = "";
  document.title = `${rota.titulo} · ${NOME_APLICACAO}`;
  marcarMenu(rota);

  conteudo.appendChild(cabecalhoDaPagina(rota));
  if (rota.origem === "plugnotas") {
    conteudo.appendChild(elemento("tplCredencial").content.cloneNode(true));
    iniciarCredencial();
  }

  const tela = criar("div", { class: "tela", dados: { rota: rota.id } });
  conteudo.appendChild(tela);

  TELAS[tipoDaTela(rota)]()
    .then((modulo) => (marca === navegacao ? modulo.montar(tela, rota, contextoDaRota(rota)) : null))
    .then((controle) => {
      if (marca === navegacao) telaAtual = controle || null;
      else controle?.desmontar?.();
    })
    .catch((erro) => {
      if (marca === navegacao) registrarLog(`Falha ao montar a tela ${rota.titulo}: ${erro.message}`, "error");
    });

  if (location.hash !== `#${rota.id}`) history.replaceState(null, "", `#${rota.id}`);
  document.querySelector(".app-shell")?.classList.remove("menu-aberto");
}

const CLASSE_POR_NIVEL = {
  error: "log-error",
  success: "log-success",
  warn: "log-warn"
};

function mostrarTotalDeLogs(total) {
  elemento("logCounter").textContent = String(total);
  elemento("logContagemPainel").textContent = `${total} registro${total === 1 ? "" : "s"}`;
}

function desenharLogs() {
  const painel = elemento("logsPanel");
  ouvirLogs({
    aoRegistrar({ horario, mensagem, nivel }, total) {
      painel.appendChild(criar("span", { class: CLASSE_POR_NIVEL[nivel] || "", texto: `[${horario}] ${mensagem}\n` }));
      painel.scrollTop = painel.scrollHeight;
      mostrarTotalDeLogs(total);
    },
    aoLimpar() {
      painel.textContent = "";
      mostrarTotalDeLogs(0);
    }
  });
}

function ligarLogs() {
  desenharLogs();
  const fundo = elemento("painelLogsFundo");
  const abrir = () => {
    fundo.hidden = false;
    const painel = elemento("logsPanel");
    painel.scrollTop = painel.scrollHeight;
    elemento("fecharLogs").focus();
  };
  const fechar = () => { fundo.hidden = true; };

  elemento("abrirLogs").addEventListener("click", () => (fundo.hidden ? abrir() : fechar()));
  elemento("fecharLogs").addEventListener("click", fechar);
  fundo.addEventListener("click", (evento) => { if (evento.target === fundo) fechar(); });
  document.addEventListener("keydown", (evento) => {
    const modalAberto = !elemento("usuarioModal").hidden || !elemento("confirmModal").hidden;
    if (evento.key === "Escape" && !fundo.hidden && !modalAberto) fechar();
  });

  elemento("usuarioChip").addEventListener("click", () => identificacao.solicitar());
  elemento("clearLogsBtn").addEventListener("click", limparLogs);
  elemento("exportLogsBtn").addEventListener("click", () => {
    const conteudo = textoDosLogs().trim();
    if (!conteudo) {
      mostrarAviso("Não há logs para exportar.", "info");
      return;
    }
    const cabecalho = [
      `Logs da sessao - ${NOME_APLICACAO}`,
      `Usuario: ${identificacao.ler() || "nao identificado"}`,
      `Exportado em: ${new Date().toLocaleString("pt-BR")}`,
      "=".repeat(64),
      "",
      ""
    ].join("\n");
    baixarArquivo(cabecalho + conteudo + "\n", `logs-painel-${carimboDeTempo()}.txt`, "text/plain;charset=utf-8");
    mostrarAviso("Logs exportados.", "success");
  });
}

function ligarNavegacao() {
  window.addEventListener("hashchange", () => abrirRota(location.hash.replace("#", ""), true));
  elemento("menuLateral").addEventListener("click", (evento) => {
    const item = evento.target.closest(".menu-item");
    if (!item) return;
    evento.preventDefault();
    abrirRota(item.dataset.rota);
  });
  elemento("alternarMenu").addEventListener("click", () => {
    document.querySelector(".app-shell")?.classList.toggle("menu-aberto");
  });
  document.addEventListener("click", (evento) => {
    const casca = document.querySelector(".app-shell.menu-aberto");
    if (casca && !evento.target.closest(".barra-lateral, #alternarMenu")) casca.classList.remove("menu-aberto");
  });
}

async function iniciar() {
  iniciarTema();
  iniciarInfo();
  ligarLogs();
  atualizarRotuloUsuario();
  if (levarDadosSensiveisParaAba() > 0) {
    registrarLog("API Key digitada, perfil ativo ou lista do Resolve gravados no navegador por versão anterior foram movidos para esta aba e apagados do navegador.", "warn");
    mostrarAviso("A API Key digitada sem perfil agora fica só nesta aba.", "info");
  }
  ligarNavegacao();
  await carregarDefinicoes();
  montarCatalogo();
  desenharMenu();

  const endereco = enderecoRepositorio();
  if (definicoes.config?.botaoRepositorio === true && endereco) {
    const link = elemento("linkRepositorio");
    link.href = endereco;
    link.hidden = false;
  }

  abrirRota(location.hash.replace("#", ""));
  registrarLog("Ferramenta carregada e pronta para uso.");
}

document.addEventListener("DOMContentLoaded", iniciar);
