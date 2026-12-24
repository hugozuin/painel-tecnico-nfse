import { JSDOM } from "jsdom";
import { readFileSync } from "node:fs";

const dom = new JSDOM('<!DOCTYPE html><body><div id="lista"></div><div id="toastContainer"></div></body>', { url: "https://demo.local/", pretendToBeVisual: true });
global.window = dom.window;
global.document = dom.window.document;
global.localStorage = dom.window.localStorage;
let copiado = "";
Object.defineProperty(global, "navigator", { value: { clipboard: { writeText: async (texto) => { copiado = texto; } } }, configurable: true });

const { definicoes } = await import("../js/definicoes.js");
const { juntarLeiaute, chaveDaTag } = await import("../js/leiautes.js");
const { iconeDaTag } = await import("../js/tags.js");
const { iniciarInfo, estadoDoPopup } = await import("../js/info.js");

const ler = (nome) => JSON.parse(readFileSync(`./definicoes/${nome}.json`, "utf8"));
definicoes.situacao = ler("situacao-nt009");
const plugnotas = ler("plugnotas-nacional");
const leiautes = ["nacional-101", "nacional-102"].map((nome) => juntarLeiaute(ler(nome), plugnotas));
const [, leiauteNovo] = leiautes;
iniciarInfo();

let falhas = 0;
const conferir = (titulo, condicao, extra = "") => {
  if (condicao) console.log(`  ok   ${titulo}`);
  else { console.log(`  FALHA ${titulo} ${extra}`); falhas++; }
};
const esperar = (ms) => new Promise((pronto) => setTimeout(pronto, ms));
const evento = (tipo, alvo, extra = {}) => alvo.dispatchEvent(new dom.window.MouseEvent(tipo, { bubbles: true, cancelable: true, ...extra }));
const CLIQUE_DO_MOUSE = { detail: 1 };
const tecla = (nome) => document.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: nome, bubbles: true }));
const corpo = () => document.querySelector(".info-popup-corpo");
const botaoCopiar = () => [...document.querySelectorAll(".info-popup button")].find((botao) => botao.textContent === "Copiar");
const colocarNaPagina = (leiaute, entrada, consulta) => {
  tecla("Escape");
  const icone = iconeDaTag(leiaute, entrada, consulta);
  document.getElementById("lista").replaceChildren(icone);
  return icone;
};
const abrirTag = (leiaute, entrada, consulta) => {
  evento("click", colocarNaPagina(leiaute, entrada, consulta), CLIQUE_DO_MOUSE);
  return corpo();
};
const gruposDe = (conteudo) => [...conteudo.querySelectorAll(".popup-grupo")];
const tituloDo = (grupo) => grupo.querySelector("h4").textContent;
const rejeicoesDe = (conteudo) => [...conteudo.querySelectorAll("details.popup-rejeicao")];
const resumoDa = (rejeicao) => rejeicao.querySelector("summary .popup-regra-resumo").textContent;
const mostrar = (lista) => `${lista.length}: ${lista.slice(0, 5).join(" | ")}`;

const ORDEM_DOS_GRUPOS = ["Descrição", "Valores e geração", "Rejeições", "Situação na NT 009", "No leiaute", "XSD e Anexo I diferentes", "Fontes"];
const TRECHO_VISIVEL = 100;

for (const leiaute of leiautes) {
  console.log(`\n== popup das ${leiaute.entradas.length} tags do leiaute ${leiaute.id} ==`);
  const problemas = { ordem: [], semGrupo: [], quantidade: [], abertas: [], cabecalho: [], repetidos: [], incompletas: [], inconsistencias: [], apoio: [] };
  leiaute.entradas.forEach((entrada) => {
    const chave = chaveDaTag(entrada);
    const conteudo = abrirTag(leiaute, entrada);
    const titulos = gruposDe(conteudo).map(tituloDo);
    const posicoes = titulos.map((titulo) => ORDEM_DOS_GRUPOS.findIndex((nome) => titulo.startsWith(nome)));
    if (posicoes.some((posicao, i) => posicao < 0 || (i > 0 && posicao <= posicoes[i - 1]))) problemas.ordem.push(`${chave}: ${titulos.join(", ")}`);
    const temOLadoDoPlugNotas = Boolean(entrada.plugnotas) || !chave.includes("/DPS/");
    const esperados = [entrada.descricao || entrada.notas ? 0 : null, temOLadoDoPlugNotas ? 1 : null, 2, 6].filter((posicao) => posicao !== null);
    if (esperados.some((posicao) => !posicoes.includes(posicao))) problemas.semGrupo.push(`${chave}: ${titulos.join(", ")}`);
    const rejeicoes = rejeicoesDe(conteudo);
    if (rejeicoes.length !== entrada.regras.length || (rejeicoes.length && !titulos.includes(`Rejeições (${rejeicoes.length})`))) problemas.quantidade.push(chave);
    if (rejeicoes.some((rejeicao) => rejeicao.open)) problemas.abertas.push(chave);
    entrada.regras.forEach((regra, i) => {
      const rejeicao = rejeicoes[i];
      const cabecalho = rejeicao?.querySelector("summary").textContent || "";
      if (!rejeicao || !cabecalho.includes(regra.codigo || "") || !resumoDa(rejeicao).trim()) problemas.cabecalho.push(`${chave} ${regra.codigo}`);
      const textoInteiro = rejeicao?.textContent || "";
      if ([regra.mensagem, regra.regra, regra.observacao].some((texto) => texto && !textoInteiro.includes(texto))) problemas.incompletas.push(`${chave} ${regra.codigo}`);
    });
    const comecos = rejeicoes.map((rejeicao) => resumoDa(rejeicao).slice(0, TRECHO_VISIVEL));
    if (new Set(comecos).size < comecos.length) problemas.repetidos.push(chave);
    const quantasInconsistencias = entrada.plugnotas?.inconsistencias?.length || 0;
    const geracao = gruposDe(conteudo).find((grupo) => tituloDo(grupo) === "Valores e geração");
    const blocoDasInconsistencias = [...(geracao?.querySelectorAll("details:not(.popup-rejeicao)") || [])]
      .find((bloco) => bloco.querySelector("summary").textContent === `Inconsistências (${quantasInconsistencias})`);
    const avisa = Boolean(geracao?.querySelector(".popup-inconsistencia")?.textContent.includes("valide nos scripts"));
    if (quantasInconsistencias ? !avisa || !blocoDasInconsistencias || blocoDasInconsistencias.open : avisa) problemas.inconsistencias.push(chave);
    if (conteudo.querySelector(".popup-apoio")?.open) problemas.apoio.push(chave);
  });
  conferir("ordem: descrição, valores e geração, rejeições e só então o resto", problemas.ordem.length === 0, mostrar(problemas.ordem));
  conferir("nenhuma tag sem os grupos que ela tem de ter", problemas.semGrupo.length === 0, mostrar(problemas.semGrupo));
  conferir("uma rejeição por regra, com a quantidade no título", problemas.quantidade.length === 0, mostrar(problemas.quantidade));
  conferir("toda rejeição começa fechada", problemas.abertas.length === 0, mostrar(problemas.abertas));
  conferir("fechada, a rejeição mostra o código e um resumo", problemas.cabecalho.length === 0, mostrar(problemas.cabecalho));
  conferir("rejeições da mesma tag com resumos diferentes", problemas.repetidos.length === 0, mostrar(problemas.repetidos));
  conferir("aberta, a rejeição traz a mensagem, a regra e a observação inteiras", problemas.incompletas.length === 0, mostrar(problemas.incompletas));
  conferir("inconsistência: aviso visível e detalhes recolhidos em Valores e geração", problemas.inconsistencias.length === 0, mostrar(problemas.inconsistencias));
  conferir("fontes de apoio começam recolhidas", problemas.apoio.length === 0, mostrar(problemas.apoio));
}

console.log("\n== popup: resumo de cada rejeição ==");
const tagFicticia = (...regras) => ({ caminho: "NFSe/infNFSe/", tag: "tagDeTeste", titulo: "Tag de teste", descricao: "Descrição da tag.",
  regras: regras.map((regra, i) => ({ codigo: `E000${i + 1}`, ...regra })) });
const resumosDe = (...regras) => rejeicoesDe(abrirTag(leiauteNovo, tagFicticia(...regras))).map(resumoDa);
conferir("o resumo é a mensagem da rejeição",
  resumosDe({ mensagem: "Valor inválido.", regra: "Se A." }, { mensagem: "Data inválida.", regra: "Se B." }).join("|") === "Valor inválido.|Data inválida.");
conferir("mensagem igual à de outra rejeição: o resumo passa a ser a regra",
  resumosDe({ mensagem: "Campo não permitido.", regra: "Se A." }, { mensagem: "Campo não permitido.", regra: "Se B." }).join("|") === "Se A.|Se B.");
conferir("sem mensagem, o resumo é a regra", resumosDe({ mensagem: "", regra: "Regra do anexo." }).join() === "Regra do anexo.");
const comecoLongo = `O valor informado para ${"a dedução ou redução da base de cálculo ".repeat(4)}`;
const [doPrimeiro, doSegundo] = resumosDe({ mensagem: `${comecoLongo}do imóvel não confere.`, regra: "Se A." }, { mensagem: `${comecoLongo}da obra não confere.`, regra: "Se B." });
conferir("começo longo e igual ao de outra rejeição é pulado, com reticências",
  doPrimeiro.startsWith("… ") && doPrimeiro.endsWith("do imóvel não confere.") && doSegundo.startsWith("… ") && doSegundo.endsWith("da obra não confere.")
  && doPrimeiro.length < TRECHO_VISIVEL && doPrimeiro !== doSegundo, `${doPrimeiro} | ${doSegundo}`);
const comecoCurto = resumosDe({ mensagem: "Valor da dedução inválido.", regra: "Se A." }, { mensagem: "Valor da dedução ausente.", regra: "Se B." });
conferir("começo curto e igual fica inteiro", comecoCurto.join("|") === "Valor da dedução inválido.|Valor da dedução ausente.");
const semRegra = abrirTag(leiauteNovo, tagFicticia());
conferir("tag sem regra diz isso no grupo das rejeições", rejeicoesDe(semRegra).length === 0
  && gruposDe(semRegra).find((grupo) => tituloDo(grupo) === "Rejeições")?.textContent.includes("não trazem regra de negócio para esta tag"));
const comNotas = (notas) => gruposDe(abrirTag(leiauteNovo, { ...tagFicticia(), notas }))[0].querySelector("details");
conferir("notas explicativas curtas abertas e longas recolhidas", comNotas("Nota curta.").open && !comNotas("Nota longa. ".repeat(40)).open);

console.log("\n== popup: código buscado ==");
const codigoDa = (rejeicao) => rejeicao.querySelector("summary .badge-info").textContent;
const mostrarRejeicoes = (conteudo) => rejeicoesDe(conteudo).map((rejeicao) => `${codigoDa(rejeicao)}${rejeicao.open ? " aberta" : ""}`).join(", ");
const primeiroOsDoCodigo = (lista, codigos, codigo) => [true, false].flatMap((doCodigo) => lista.filter((_, i) => (codigos[i] === codigo) === doCodigo));
for (const leiaute of leiautes) {
  const problemas = [];
  let buscas = 0;
  leiaute.entradas.filter(({ regras }) => regras.length > 0).forEach((entrada) => {
    const codigos = entrada.regras.map(({ codigo }) => codigo);
    const semBusca = rejeicoesDe(abrirTag(leiaute, entrada)).map(({ textContent }) => textContent);
    new Set(codigos).forEach((codigo) => {
      const rejeicoes = rejeicoesDe(abrirTag(leiaute, entrada, codigo));
      const naOrdem = rejeicoes.map(({ textContent }) => textContent).join() === primeiroOsDoCodigo(semBusca, codigos, codigo).join();
      const soAsBuscadasAbertas = rejeicoes.every((rejeicao) => rejeicao.open === (codigoDa(rejeicao) === codigo));
      if (!naOrdem || !soAsBuscadasAbertas) problemas.push(`${chaveDaTag(entrada)} ${codigo}: ${mostrarRejeicoes(corpo())}`);
      buscas += 1;
    });
  });
  conferir(`leiaute ${leiaute.id}: cada código buscado vem em primeiro e aberto, com as outras rejeições na ordem de antes e fechadas`,
    buscas > 400 && problemas.length === 0, mostrar(problemas));
}
const comVariasRegras = leiauteNovo.porChave.get("NFSe/infNFSe/DPS/infDPS/valores/trib/tribMun/tribISSQN");
const codigoDoMeio = comVariasRegras.regras[3].codigo;
const abertasCom = (entrada, consulta) => rejeicoesDe(abrirTag(leiauteNovo, entrada, consulta)).filter((rejeicao) => rejeicao.open).map(codigoDa).join();
conferir("vale em minúsculas e junto de outros termos", abertasCom(comVariasRegras, ` ${comVariasRegras.tag}  ${codigoDoMeio.toLowerCase()} `) === codigoDoMeio);
conferir("parte do código, a tag ou a busca vazia não abrem nada",
  [codigoDoMeio.slice(0, -1), comVariasRegras.tag, "", undefined].every((consulta) => abertasCom(comVariasRegras, consulta) === ""));
const comCodigoAnterior = tagFicticia({ mensagem: "Primeira." }, { mensagem: "Segunda.", codigoAnterior: "E0900" });
conferir("o código do outro leiaute também abre a rejeição", abertasCom(comCodigoAnterior, "E0900") === "E0002" && codigoDa(rejeicoesDe(corpo())[0]) === "E0002", mostrarRejeicoes(corpo()));
const comCodigoRepetido = tagFicticia({ mensagem: "Primeira." }, { codigo: "E0800", mensagem: "Segunda." }, { mensagem: "Terceira." }, { codigo: "E0800", mensagem: "Quarta." });
abrirTag(leiauteNovo, comCodigoRepetido, "E0800");
conferir("código repetido na tag abre todas as rejeições dele", mostrarRejeicoes(corpo()) === "E0800 aberta, E0800 aberta, E0001, E0003", mostrarRejeicoes(corpo()));

const TOPO_DO_CORPO = 54;
const ALTURA_DO_GRUPO = 200;
const medirElemento = dom.window.Element.prototype.getBoundingClientRect;
dom.window.Element.prototype.getBoundingClientRect = function medirNoPopup() {
  if (this === corpo()) return { top: TOPO_DO_CORPO };
  const posicao = gruposDe(corpo()).indexOf(this);
  return posicao < 0 ? medirElemento.call(this) : { top: TOPO_DO_CORPO + ALTURA_DO_GRUPO * (posicao + 1) - corpo().scrollTop };
};
const rolagemAoAbrir = (consulta) => {
  corpo().scrollTop = 90;
  abrirTag(leiauteNovo, comVariasRegras, consulta);
  return corpo().scrollTop;
};
const ateAsRejeicoes = ALTURA_DO_GRUPO * (gruposDe(abrirTag(leiauteNovo, comVariasRegras)).findIndex((grupo) => tituloDo(grupo).startsWith("Rejeições")) + 1);
conferir("com o código buscado, o popup abre nas rejeições", ateAsRejeicoes > ALTURA_DO_GRUPO && rolagemAoAbrir(codigoDoMeio) === ateAsRejeicoes, String(corpo().scrollTop));
conferir("sem código buscado, o popup abre na descrição", rolagemAoAbrir("") === 0 && rolagemAoAbrir(comVariasRegras.tag) === 0, String(corpo().scrollTop));
dom.window.Element.prototype.getBoundingClientRect = medirElemento;

console.log("\n== popup: abrir outro depois de rolar ==");
const [iconeDoPrimeiro, iconeDoSegundo] = ["tribISSQN", "tpRetISSQN"]
  .map((tag) => iconeDaTag(leiauteNovo, leiauteNovo.entradas.find((entrada) => entrada.tag === tag)));
document.getElementById("lista").replaceChildren(iconeDoPrimeiro, iconeDoSegundo);
for (const [gesto, tipo] of [["passar o mouse", "mouseover"], ["clicar", "click"]]) {
  tecla("Escape");
  evento(tipo, iconeDoPrimeiro, CLIQUE_DO_MOUSE);
  corpo().scrollTop = 900;
  evento(tipo, iconeDoSegundo, CLIQUE_DO_MOUSE);
  conferir(`${gesto}: o segundo popup abre no início, com o primeiro rolado até o fim`,
    corpo().scrollTop === 0 && corpo().querySelector(".popup-titulo").textContent === "tpRetISSQN", `${corpo().scrollTop} ${corpo().textContent.slice(0, 40)}`);
}

console.log("\n== popup: abrir e fechar uma rejeição ==");
const icone = colocarNaPagina(leiauteNovo, comVariasRegras);
evento("mouseover", icone);
conferir("passar o mouse abre sem fixar", estadoDoPopup().aberto && !estadoDoPopup().fixado);
const rejeicoes = rejeicoesDe(corpo());
evento("click", rejeicoes[1].querySelector(".popup-regra-resumo"), CLIQUE_DO_MOUSE);
conferir("clicar no quadro da rejeição abre só ela", rejeicoes.map((rejeicao) => rejeicao.open).join() === rejeicoes.map((_, i) => i === 1).join());
conferir("abrir uma rejeição fixa o popup", estadoDoPopup().fixado);
evento("mouseout", icone, { relatedTarget: document.body });
await esperar(260);
conferir("com a rejeição aberta, tirar o mouse não fecha o popup", estadoDoPopup().aberto);
evento("click", rejeicoes[1].querySelector("summary"), CLIQUE_DO_MOUSE);
conferir("clicar de novo fecha a rejeição, com o popup aberto", !rejeicoes[1].open && estadoDoPopup().aberto);

console.log("\n== popup: copiar ==");
Object.defineProperty(dom.window.HTMLElement.prototype, "innerText", { configurable: true, get() {
  const copia = this.cloneNode(true);
  copia.querySelectorAll("details:not([open])").forEach((bloco) => bloco.replaceChildren(bloco.querySelector("summary")));
  copia.querySelectorAll("[hidden]").forEach((escondido) => escondido.remove());
  return copia.textContent;
} });
rejeicoes[0].open = true;
const [regraAberta, regraFechada] = comVariasRegras.regras;
conferir("controle: o texto visível só traz a rejeição aberta", corpo().innerText.includes(regraAberta.regra) && !corpo().innerText.includes(regraFechada.regra));
evento("click", botaoCopiar(), CLIQUE_DO_MOUSE);
await esperar(20);
conferir("Copiar leva também o que está fechado", comVariasRegras.regras.every((regra) => copiado.includes(regra.regra)) && copiado.includes("Fontes"), copiado.slice(0, 200));
conferir("depois de copiar, cada rejeição volta a ficar como estava", rejeicoes.map((rejeicao) => rejeicao.open).join() === rejeicoes.map((_, i) => i === 0).join());
const botaoDa = (rejeicao) => rejeicao.querySelector("button");
conferir("controle: o texto visível traz o botão da rejeição aberta", botaoDa(rejeicoes[0]).textContent === "Copiar rejeição" && corpo().innerText.includes("Copiar rejeição"));
conferir("Copiar não leva o nome dos botões", !copiado.includes("Copiar"));
conferir("depois de copiar, os botões continuam na tela", rejeicoes.every((rejeicao) => !botaoDa(rejeicao).hidden));
delete dom.window.HTMLElement.prototype.innerText;

console.log("\n== popup: copiar uma rejeição ==");
const ultimoAviso = () => document.querySelector("#toastContainer .toast:last-child");
const copiarRejeicaoDe = async (entrada, posicao, leiaute = leiauteNovo) => {
  const rejeicao = rejeicoesDe(abrirTag(leiaute, entrada))[posicao];
  evento("click", rejeicao.querySelector("summary"), CLIQUE_DO_MOUSE);
  evento("click", botaoDa(rejeicao), CLIQUE_DO_MOUSE);
  await esperar(20);
  return rejeicao;
};
const rejeicaoCopiada = await copiarRejeicaoDe(comVariasRegras, 3);
const linhasCopiadas = copiado.split("\n");
const { codigo: codigoCopiado, mensagem: mensagemCopiada, regra: textoDaRegra } = comVariasRegras.regras[3];
conferir("a cópia começa pelo código, o leiaute, a tag e o caminho",
  linhasCopiadas[0] === `Rejeição ${codigoCopiado} no leiaute 1.02 do Nacional` && linhasCopiadas[1] === "Tag tribISSQN: DPS/infDPS/valores/trib/tribMun/tribISSQN", copiado.slice(0, 200));
conferir("a cópia traz a mensagem, a regra e a fonte", copiado.includes(`Mensagem: ${mensagemCopiada}`) && copiado.includes(`Regra: ${textoDaRegra}`)
  && linhasCopiadas.at(-1).startsWith("Fonte: Anexo I 1.02"), copiado);
conferir("a cópia não leva outra rejeição nem o nome do botão", comVariasRegras.regras.every(({ codigo, regra }) => codigo === codigoCopiado || !copiado.includes(regra))
  && !copiado.includes("Copiar"), copiado);
conferir("aviso diz qual rejeição foi copiada", ultimoAviso().textContent.includes(`Rejeição ${codigoCopiado} copiada.`) && ultimoAviso().classList.contains("success"), ultimoAviso().textContent);
conferir("copiar a rejeição não a fecha nem fecha o popup", rejeicaoCopiada.open && estadoDoPopup().aberto);
conferir("o botão diz ao leitor de tela qual rejeição copia", botaoDa(rejeicaoCopiada).getAttribute("aria-label") === `Copiar rejeição ${codigoCopiado}`);
const [antigo] = leiautes;
await copiarRejeicaoDe(antigo.porChave.get(chaveDaTag(comVariasRegras)), 0, antigo);
conferir("no leiaute 1.01, a cópia cita o 1.01", copiado.startsWith("Rejeição E0529 no leiaute 1.01 do Nacional") && copiado.split("\n").at(-1).startsWith("Fonte: Anexo I 1.01"), copiado.slice(0, 200));
conferir("regra em vigor: a cópia não traz linha de situação", !copiado.includes("Situação:"), copiado.slice(0, 200));
for (const situacao of ["naoConfirmado", "indisponivel"]) {
  await copiarRejeicaoDe(tagFicticia({ codigo: "EXXX", mensagem: "Ainda sem código.", situacao }), 0);
  const { rotulo } = definicoes.situacao.situacoes[situacao];
  conferir(`regra só do anexo VI: a cópia traz a situação "${rotulo}" e cita o anexo VI`, copiado.split("\n")[1] === `Situação: ${rotulo}`
    && copiado.includes("O Anexo I 1.02 não traz a regra.") && copiado.split("\n").at(-1).startsWith("Fonte: Anexo VI"), copiado);
}
const escreverNaAreaDeTransferencia = navigator.clipboard.writeText;
navigator.clipboard.writeText = async () => { throw new Error("sem permissão"); };
document.execCommand = () => false;
await copiarRejeicaoDe(comVariasRegras, 0);
conferir("se o navegador negar a cópia, o aviso diz", ultimoAviso().textContent.includes("Não foi possível copiar.") && ultimoAviso().classList.contains("error"), ultimoAviso().textContent);
navigator.clipboard.writeText = escreverNaAreaDeTransferencia;

console.log("\n== popup: teclado ==");
const iconeDoTeclado = colocarNaPagina(leiauteNovo, comVariasRegras);
iconeDoTeclado.focus();
conferir("focar o ícone abre o popup e mantém o foco nele", estadoDoPopup().aberto && document.activeElement === iconeDoTeclado);
iconeDoTeclado.click();
conferir("Enter no ícone fixa e leva o foco para o conteúdo", estadoDoPopup().fixado && document.activeElement === corpo());
tecla("Escape");
conferir("Esc fecha, devolve o foco ao ícone e não reabre", !estadoDoPopup().aberto && document.activeElement === iconeDoTeclado);
iconeDoTeclado.blur();
evento("click", iconeDoTeclado, CLIQUE_DO_MOUSE);
conferir("clique com o mouse fixa sem levar o foco para o conteúdo", estadoDoPopup().fixado && document.activeElement !== corpo());

console.log("\n== popup: posição na janela ==");
const MARGEM = 8;
const LARGURA_DO_POPUP = 480;
const medidas = { alturaDoConteudo: 0 };
const ehPopup = (elemento) => elemento.classList.contains("info-popup");
Object.defineProperties(dom.window.HTMLElement.prototype, {
  offsetWidth: { configurable: true, get() { return ehPopup(this) ? LARGURA_DO_POPUP : 0; } },
  offsetHeight: { configurable: true, get() {
    return ehPopup(this) ? Math.min(medidas.alturaDoConteudo, window.innerHeight * 0.7, parseFloat(this.style.maxHeight) || Infinity) : 0;
  } }
});
const LADO_DO_ICONE = 24;
const areaDoPopup = () => {
  const popup = document.querySelector(".info-popup");
  const [left, top] = [parseFloat(popup.style.left), parseFloat(popup.style.top)];
  return { left, top, right: left + popup.offsetWidth, bottom: top + popup.offsetHeight };
};
const dentroDaJanela = ({ left, top, right, bottom }) => left >= MARGEM && top >= MARGEM && right <= window.innerWidth - MARGEM && bottom <= window.innerHeight - MARGEM;
const cobre = (area, outra) => area.left < outra.right && area.right > outra.left && area.top < outra.bottom && area.bottom > outra.top;
const abrirNaPosicao = (left, top, alturaDoConteudo, entrada = comVariasRegras) => {
  medidas.alturaDoConteudo = alturaDoConteudo;
  const iconeNaPosicao = colocarNaPagina(leiauteNovo, entrada);
  const area = { left, top, right: left + LADO_DO_ICONE, bottom: top + LADO_DO_ICONE };
  iconeNaPosicao.getBoundingClientRect = () => area;
  evento("mouseover", iconeNaPosicao);
  return area;
};
const cobertos = [];
const foraDaJanela = [];
let posicoesConferidas = 0;
for (const alturaDoConteudo of [120, 420, 2000]) {
  for (let topo = MARGEM; topo + LADO_DO_ICONE + MARGEM <= window.innerHeight; topo += 24) {
    for (const esquerda of [MARGEM, 420, window.innerWidth - LADO_DO_ICONE - MARGEM]) {
      const area = abrirNaPosicao(esquerda, topo, alturaDoConteudo);
      const caso = `conteúdo ${alturaDoConteudo}, ícone em ${esquerda},${topo}, popup ${JSON.stringify(areaDoPopup())}`;
      if (cobre(areaDoPopup(), area)) cobertos.push(caso);
      if (!dentroDaJanela(areaDoPopup())) foraDaJanela.push(caso);
      posicoesConferidas += 1;
    }
  }
}
conferir("o popup nunca cobre o próprio ícone", posicoesConferidas > 250 && cobertos.length === 0, mostrar(cobertos));
conferir("o popup fica inteiro na janela", foraDaJanela.length === 0, mostrar(foraDaJanela));
const alturaOriginal = window.innerHeight;
window.innerHeight = 320;
abrirNaPosicao(MARGEM, 150, 2000);
conferir("em janela baixa, a altura legível vale mais que não cobrir o ícone", dentroDaJanela(areaDoPopup()) && document.querySelector(".info-popup").offsetHeight >= 200,
  JSON.stringify(areaDoPopup()));
window.innerHeight = alturaOriginal;
abrirNaPosicao(MARGEM, 560, 180);
const antesDeCrescer = areaDoPopup();
medidas.alturaDoConteudo = 500;
evento("click", rejeicoesDe(corpo())[0].querySelector("summary"), CLIQUE_DO_MOUSE);
await esperar(50);
conferir("abrir uma rejeição que faz o popup crescer o mantém na janela", dentroDaJanela(antesDeCrescer) && dentroDaJanela(areaDoPopup())
  && areaDoPopup().bottom - areaDoPopup().top === 500, `${JSON.stringify(antesDeCrescer)} ${JSON.stringify(areaDoPopup())}`);

const areaDoIcone = abrirNaPosicao(MARGEM, 300, 2000, { ...comVariasRegras, notas: "Nota curta." });
const areaAoAbrir = JSON.stringify(areaDoPopup());
await esperar(50);
conferir("bloco que já começa aberto não move o popup nem cobre o ícone", corpo().querySelector("details[open]") && JSON.stringify(areaDoPopup()) === areaAoAbrir
  && !cobre(areaDoPopup(), areaDoIcone), `${areaAoAbrir} ${JSON.stringify(areaDoPopup())}`);
evento("click", botaoCopiar(), CLIQUE_DO_MOUSE);
await esperar(50);
conferir("Copiar não move o popup", JSON.stringify(areaDoPopup()) === areaAoAbrir, `${areaAoAbrir} ${JSON.stringify(areaDoPopup())}`);

console.log(falhas === 0 ? "\nTeste do popup das tags passou." : `\n${falhas} teste(s) falharam.`);
process.exit(falhas === 0 ? 0 : 1);
