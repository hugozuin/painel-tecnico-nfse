import { criar, copiarTexto, mostrarAviso } from "./shared.js";

const MARGEM_DA_JANELA = 8;
const DISTANCIA_DO_ICONE = 6;
const MENOR_ALTURA_LEGIVEL = 240;
const construtores = new Map();
const estado = { popup: null, corpo: null, situacao: null, icone: null, fixado: false, espera: null, devolvendoFoco: false };

export function conteudoDoPopup(titulo, blocos) {
  return criar("div", {}, [criar("p", { class: "popup-titulo" }, titulo), ...blocos]);
}

export function secaoDoPopup(rotulo, texto) {
  return [criar("h4", { texto: rotulo }), criar("p", { class: "popup-texto", texto })];
}

export function grupoDoPopup(titulo, blocos, { inicial = false } = {}) {
  return criar("section", { class: inicial ? "popup-grupo popup-grupo-inicial" : "popup-grupo" }, [criar("h4", { texto: titulo }), ...blocos]);
}

export function blocoRecolhido(resumo, conteudo, { classe = "", aberto = false } = {}) {
  return criar("details", { class: `popup-recolhido ${classe}`.trim(), open: aberto }, [criar("summary", {}, resumo), ...conteudo]);
}

export function fonteDoPopup(fonte) {
  return criar("p", { class: "popup-fonte", texto: `Fonte: ${fonte}` });
}

export function iconeInfo(chave, construir, rotulo = "Ver detalhes", contador = "", letra = "i") {
  construtores.set(chave, construir);
  const icone = criar("button", { type: "button", class: "info-icone", dados: { info: chave } }, [
    criar("span", { class: "info-letra", texto: letra }),
    contador ? criar("span", { class: "info-contador", texto: contador }) : null
  ]);
  icone.setAttribute("aria-label", rotulo);
  return icone;
}

function garantirPopup() {
  if (estado.popup) return;
  estado.situacao = criar("span", { class: "info-popup-situacao" });
  estado.corpo = criar("div", { class: "info-popup-corpo", tabIndex: -1 });
  estado.corpo.addEventListener("click", aoClicarNoConteudo);
  const botaoFechar = criar("button", { type: "button", class: "info-popup-fechar", texto: "×", aoClicar: fecharPopup });
  botaoFechar.setAttribute("aria-label", "Fechar");
  estado.popup = criar("div", { class: "info-popup", hidden: true }, [
    criar("div", { class: "info-popup-topo" }, [
      estado.situacao,
      criar("div", { class: "info-popup-acoes" }, [
        criar("button", { type: "button", class: "btn btn-outline btn-xs", texto: "Copiar", aoClicar: () => copiarComAviso(textoDoConteudo(), "Conteúdo copiado.") }),
        botaoFechar
      ])
    ]),
    estado.corpo
  ]);
  estado.popup.setAttribute("role", "dialog");
  estado.popup.addEventListener("mouseenter", () => clearTimeout(estado.espera));
  estado.popup.addEventListener("mouseleave", () => { if (!estado.fixado) agendarFechamento(); });
  document.body.appendChild(estado.popup);
}

function abrir(icone) {
  const construir = construtores.get(icone.dataset.info);
  if (!construir) return;
  garantirPopup();
  clearTimeout(estado.espera);
  estado.icone = icone;
  estado.fixado = false;
  estado.popup.classList.remove("fixado");
  estado.situacao.textContent = "Shift ou clique no ícone para fixar";
  estado.corpo.replaceChildren(construir());
  estado.popup.hidden = false;
  posicionar(icone);
  rolarAteOGrupoInicial();
}

function rolarAteOGrupoInicial() {
  const { corpo } = estado;
  const grupo = corpo.querySelector(".popup-grupo-inicial");
  corpo.scrollTop = 0;
  if (grupo) corpo.scrollTop = grupo.getBoundingClientRect().top + grupo.clientTop - corpo.getBoundingClientRect().top;
}

function posicionar(icone) {
  const area = icone.getBoundingClientRect();
  const { popup } = estado;
  popup.style.maxHeight = "";
  popup.style.left = "0px";
  popup.style.top = "0px";
  const esquerda = Math.min(area.left, window.innerWidth - popup.offsetWidth - MARGEM_DA_JANELA);
  const espacoAcima = area.top - DISTANCIA_DO_ICONE - MARGEM_DA_JANELA;
  const espacoAbaixo = window.innerHeight - area.bottom - DISTANCIA_DO_ICONE - MARGEM_DA_JANELA;
  const ficaAbaixo = popup.offsetHeight <= espacoAbaixo || espacoAbaixo >= espacoAcima;
  const espaco = ficaAbaixo ? espacoAbaixo : espacoAcima;
  if (popup.offsetHeight > espaco && espaco >= MENOR_ALTURA_LEGIVEL) popup.style.maxHeight = `${espaco}px`;
  popup.style.left = `${Math.max(MARGEM_DA_JANELA, esquerda)}px`;
  popup.style.top = `${ficaAbaixo ? area.bottom + DISTANCIA_DO_ICONE : area.top - DISTANCIA_DO_ICONE - popup.offsetHeight}px`;
  manterNaJanela();
}

function aoClicarNoConteudo(evento) {
  const resumo = evento.target.closest("summary");
  if (!resumo) return;
  fixar();
  resumo.parentElement.addEventListener("toggle", acompanharOConteudo, { once: true });
}

function acompanharOConteudo() {
  estado.popup.style.maxHeight = "";
  manterNaJanela();
}

function manterNaJanela() {
  const { popup } = estado;
  const topoMaisBaixo = window.innerHeight - popup.offsetHeight - MARGEM_DA_JANELA;
  popup.style.top = `${Math.max(MARGEM_DA_JANELA, Math.min(parseFloat(popup.style.top), topoMaisBaixo))}px`;
}

function fixar() {
  if (!estado.popup || estado.popup.hidden) return;
  estado.fixado = true;
  estado.popup.classList.add("fixado");
  estado.situacao.textContent = "Fixado · Esc para fechar";
}

export function fecharPopup() {
  clearTimeout(estado.espera);
  if (!estado.popup) return;
  const { popup, icone } = estado;
  const tinhaFoco = popup.contains(document.activeElement);
  popup.hidden = true;
  popup.classList.remove("fixado");
  estado.fixado = false;
  estado.icone = null;
  if (tinhaFoco) devolverFoco(icone);
}

function devolverFoco(icone) {
  estado.devolvendoFoco = true;
  icone?.focus({ preventScroll: true });
  estado.devolvendoFoco = false;
}

function agendarFechamento() {
  clearTimeout(estado.espera);
  estado.espera = setTimeout(() => { if (!estado.fixado) fecharPopup(); }, 180);
}

function textoDoConteudo() {
  const fechados = [...estado.corpo.querySelectorAll("details:not([open])")];
  const botoes = [...estado.corpo.querySelectorAll("button")];
  fechados.forEach((bloco) => { bloco.open = true; });
  botoes.forEach((botao) => { botao.hidden = true; });
  const texto = estado.corpo.innerText || estado.corpo.textContent;
  fechados.forEach((bloco) => { bloco.open = false; });
  botoes.forEach((botao) => { botao.hidden = false; });
  return texto;
}

export async function copiarComAviso(texto, confirmacao) {
  const copiou = await copiarTexto(texto);
  mostrarAviso(copiou ? confirmacao : "Não foi possível copiar.", copiou ? "success" : "error");
}

export function estadoDoPopup() {
  return { aberto: Boolean(estado.popup && !estado.popup.hidden), fixado: estado.fixado, texto: estado.corpo?.textContent || "" };
}

export function iniciarInfo() {
  document.addEventListener("mouseover", (evento) => {
    const icone = evento.target.closest?.(".info-icone");
    if (!icone || estado.fixado) return;
    if (estado.icone !== icone) abrir(icone);
    else clearTimeout(estado.espera);
  });
  document.addEventListener("mouseout", (evento) => {
    const icone = evento.target.closest?.(".info-icone");
    if (icone && !estado.fixado && !icone.contains(evento.relatedTarget)) agendarFechamento();
  });
  document.addEventListener("focusin", (evento) => {
    const icone = evento.target.closest?.(".info-icone");
    if (icone && !estado.fixado && !estado.devolvendoFoco && estado.icone !== icone) abrir(icone);
  });
  document.addEventListener("click", (evento) => {
    const icone = evento.target.closest?.(".info-icone");
    if (icone) {
      evento.preventDefault();
      if (estado.icone === icone && estado.fixado) {
        fecharPopup();
        return;
      }
      if (estado.icone !== icone || !estado.popup || estado.popup.hidden) abrir(icone);
      fixar();
      const peloTeclado = evento.detail === 0;
      if (peloTeclado) estado.corpo.focus();
      return;
    }
    if (estado.fixado && estado.popup && !estado.popup.contains(evento.target)) fecharPopup();
  });
  document.addEventListener("keydown", (evento) => {
    if (evento.key === "Shift") fixar();
    if (evento.key === "Escape") fecharPopup();
  });
  window.addEventListener("scroll", (evento) => {
    if (!estado.fixado && estado.popup && !estado.popup.contains(evento.target)) fecharPopup();
  }, true);
}
