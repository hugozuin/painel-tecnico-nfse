import { JSDOM } from "jsdom";
import { readFileSync } from "node:fs";

const dom = new JSDOM(readFileSync("./index.html", "utf8"), { url: "https://demo.local/", pretendToBeVisual: true });
global.window = dom.window;
global.document = dom.window.document;
global.localStorage = dom.window.localStorage;
global.sessionStorage = dom.window.sessionStorage;
global.location = dom.window.location;
global.history = dom.window.history;
global.Blob = dom.window.Blob;
global.FileReader = dom.window.FileReader;
global.URL.createObjectURL = () => "blob:teste";
global.URL.revokeObjectURL = () => {};
Object.defineProperty(global, "navigator", { value: dom.window.navigator, configurable: true });

const ler = (nome) => JSON.parse(readFileSync(`./definicoes/${nome}.json`, "utf8"));
global.fetch = async (url) => {
  const endereco = String(url);
  if (endereco.startsWith("https://raw.githubusercontent.com")) return { ok: false, status: 404, json: async () => ({}) };
  const local = endereco.match(/^definicoes\/(.+)\.json$/);
  if (local) return { ok: true, status: 200, json: async () => ler(local[1]) };
  return { ok: false, status: 404, json: async () => ({}) };
};

let falhas = 0;
const conferir = (titulo, condicao, extra = "") => {
  if (condicao) console.log(`  ok   ${titulo}`);
  else { console.log(`  FALHA ${titulo} ${extra}`); falhas++; }
};
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const evento = (tipo, alvo, extra = {}) => alvo.dispatchEvent(new dom.window.MouseEvent(tipo, { bubbles: true, ...extra }));
const tecla = (nome) => document.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: nome, bubbles: true }));
const digitar = async (campo, valor) => { campo.value = valor; campo.dispatchEvent(new dom.window.Event("input")); await esperar(320); };
const erros = [];
dom.window.addEventListener("error", (e) => erros.push(e.message));

const { registrarLog: registrarAntesDaAbertura } = await import("../js/shared.js");
registrarAntesDaAbertura("Registro feito antes da abertura do painel.", "warn");
await import("../js/app.js");
const { estadoDoPopup } = await import("../js/info.js");
const aguardarAte = async (condicao, limiteMs = 5000) => {
  const fim = Date.now() + limiteMs;
  while (!condicao() && Date.now() < fim) await esperar(10);
};
const telaMontada = (id) => {
  const tela = document.querySelector(id ? `.tela[data-rota="${id}"]` : ".tela");
  return tela?.childElementCount > 0 && !tela.textContent.includes("Carregando");
};
document.dispatchEvent(new dom.window.Event("DOMContentLoaded"));
await aguardarAte(() => document.querySelectorAll(".menu-item").length > 0 && telaMontada());
const abrir = async (id) => { document.querySelector(`.menu-item[data-rota="${id}"]`).click(); await aguardarAte(() => telaMontada(id)); };

console.log("\n== identidade ==");
conferir("sem erro de janela", erros.length === 0, erros.join(" | "));
conferir("nome novo no cabeçalho", document.querySelector(".header-titles h1").textContent === "Painel Técnico NFS-e");
conferir("título da aba do navegador", document.title.includes("Painel Técnico NFS-e"), document.title);
conferir("logo nova", document.querySelector(".marca-logo").getAttribute("src") === "assets/logo.svg");
conferir("favicon novo", document.querySelector('link[rel="icon"]').getAttribute("href") === "assets/favicon.svg");
conferir("sem rodapé", !document.querySelector("footer, .app-footer"));
const total = ler("rotas").rotas.filter((r) => !r.oculta).length + ler("rotas-nacional").rotas.length + 4;
conferir("botão Repositório oculto pela configuração entregue", document.getElementById("linkRepositorio").hidden);
conferir("menu com todas as rotas e as quatro telas de Ferramentas", document.querySelectorAll(".menu-item").length === total, String(document.querySelectorAll(".menu-item").length));

console.log("\n== tema e menu lateral ==");
const botaoTema = document.getElementById("themeToggle");
const iconeDoTema = () => ["iconeSol", "iconeLua"].filter((id) => !document.getElementById(id).hasAttribute("hidden")).join(",");
conferir("tema começa claro e o botão informa o estado", document.documentElement.dataset.theme === "light" && botaoTema.getAttribute("aria-pressed") === "false" && iconeDoTema() === "iconeSol", iconeDoTema());
botaoTema.click();
conferir("botão liga o tema escuro, informa o estado e mostra a lua", document.documentElement.dataset.theme === "dark" && botaoTema.getAttribute("aria-pressed") === "true" && iconeDoTema() === "iconeLua", iconeDoTema());
botaoTema.click();
conferir("segundo clique volta ao tema claro", document.documentElement.dataset.theme === "light" && botaoTema.getAttribute("aria-pressed") === "false" && iconeDoTema() === "iconeSol", iconeDoTema());
conferir("logo no topo do menu lateral", Boolean(document.querySelector(".barra-lateral .marca-logo")) && Boolean(document.querySelector(".barra-lateral #menuLateral")));
const casca = document.querySelector(".app-shell");
document.getElementById("alternarMenu").click();
conferir("botão abre o menu do celular", casca.classList.contains("menu-aberto"));
evento("click", document.querySelector(".barra-lateral-marca"));
conferir("clique dentro do menu não fecha", casca.classList.contains("menu-aberto"));
evento("click", document.getElementById("conteudo"));
conferir("clique fora fecha o menu", !casca.classList.contains("menu-aberto"));

console.log("\n== avisos ==");
const { mostrarAviso } = await import("../js/shared.js");
const acharAviso = (texto) => [...document.querySelectorAll(".toast")].find((aviso) => aviso.textContent.includes(texto));
mostrarAviso("Aviso que some sozinho", "success", 20);
const avisoTemporario = acharAviso("Aviso que some sozinho");
conferir("aviso aparece", Boolean(avisoTemporario));
await aguardarAte(() => !avisoTemporario?.isConnected, 2000);
conferir("aviso some sozinho, sem depender do fim da animação", avisoTemporario && !avisoTemporario.isConnected);
mostrarAviso("Aviso para fechar", "error", 60000);
const avisoComFechar = acharAviso("Aviso para fechar");
avisoComFechar?.querySelector(".toast-fechar")?.click();
await aguardarAte(() => !avisoComFechar?.isConnected, 2000);
conferir("botão fecha o aviso", avisoComFechar && !avisoComFechar.isConnected);

console.log("\n== confirmação ==");
const { pedirConfirmacao } = await import("../js/shared.js");
const perguntaNaTela = () => (document.getElementById("confirmModal").hidden ? "" : document.getElementById("confirmTitle").textContent);
const respostas = [];
pedirConfirmacao("Primeira", "Mensagem da primeira").then((resposta) => respostas.push(`primeira ${resposta}`));
conferir("confirmação abre na hora, com o foco em Confirmar", perguntaNaTela() === "Primeira" && document.activeElement.id === "confirmOk", document.activeElement.id);
pedirConfirmacao("Segunda", "Mensagem da segunda", { focarCancelar: true }).then((resposta) => respostas.push(`segunda ${resposta}`));
await esperar(20);
conferir("confirmação pedida com outra aberta espera, sem trocar a pergunta que está na tela", perguntaNaTela() === "Primeira" && respostas.length === 0, perguntaNaTela());
document.getElementById("confirmOk").click();
await aguardarAte(() => perguntaNaTela() === "Segunda" && respostas.length === 1, 1000);
conferir("a segunda abre depois da resposta da primeira, com o foco em Cancelar quando pedido",
  perguntaNaTela() === "Segunda" && respostas.join() === "primeira true" && document.activeElement.id === "confirmCancel", `${perguntaNaTela()} | ${respostas.join()}`);
tecla("Escape");
await aguardarAte(() => respostas.length === 2, 1000);
conferir("cada confirmação recebe a própria resposta, e Esc recusa", respostas.join() === "primeira true,segunda false" && perguntaNaTela() === "", respostas.join());

console.log("\n== título de cada tela ==");
await abrir("xml");
const cabecalho = document.querySelector(".cabecalho-pagina");
conferir("título da tela visível", cabecalho?.querySelector("h1")?.textContent === "Download de XML");
conferir("legenda da tela", cabecalho?.querySelector("p")?.textContent === ler("rotas").rotas.find((r) => r.id === "xml").resumo);
conferir("grupo acima do título", cabecalho?.querySelector(".cabecalho-grupo")?.textContent === "Notas");
conferir("cartão sem repetir o título", document.querySelector(".tela .card-header h2")?.textContent === "Requisição");

console.log("\n== consulta de notas agrupada ==");
conferir("menu sem as rotas internas", !document.querySelector('.menu-item[data-rota="consulta-id"]') && !document.querySelector('.menu-item[data-rota="consulta-periodo"]'));
await abrir("consulta");
const endereco = () => document.querySelector(".rota-endereco")?.textContent || "";
const modos = [...document.querySelectorAll(".modo-botao")];
const toggle = document.querySelector('.variantes-controles input[type="checkbox"]');
const cartaoRequisicao = document.querySelector(".variantes-controles")?.closest(".card");
conferir("seletor dentro do cartão Requisição", cartaoRequisicao?.querySelector(".card-header h2")?.textContent === "Requisição");
conferir("seletor logo acima do endereço da rota", Boolean(cartaoRequisicao?.querySelector(".variantes-controles + .rota-endereco")));
conferir("sem bloco exclusivo para o seletor", document.querySelectorAll(".tela > .card").length === 2, String(document.querySelectorAll(".tela > .card").length));
conferir("três formas de consulta", modos.map((b) => b.textContent).join("|") === "ID da nota|idIntegracao|Período");
conferir("título da tela agrupada", document.querySelector(".cabecalho-pagina h1")?.textContent === "Consulta de notas");
conferir("começa pelo ID simplificado", modos[0].classList.contains("ativo") && endereco().endsWith("/nfse/consultar/{item}"), endereco());
toggle.checked = true;
toggle.dispatchEvent(new dom.window.Event("change"));
conferir("toggle troca para a consulta completa", endereco().endsWith("/nfse/{item}"), endereco());
modos[1].click();
conferir("idIntegracao usa a rota com CNPJ", endereco().endsWith("/nfse/consultar/{item}/{cnpj}"), endereco());
conferir("toggle desabilitado sem versão completa", toggle.disabled && !toggle.checked);
modos[2].click();
conferir("período mostra datas e não lista", Boolean(document.querySelector('.tela input[type="date"]')) && !document.querySelector(".tela textarea"));
modos[0].click();
conferir("volta ao ID lembrando a escolha completa", endereco().endsWith("/nfse/{item}") && toggle.checked, endereco());
conferir("cartão de retorno presente na subtela", Boolean(document.querySelector(".cartao-retorno")));

console.log("\n== grupo Empresa ==");
const itensDeNotas = [...document.querySelectorAll(".menu-grupo")].find((grupo) => grupo.firstElementChild.textContent === "Notas")?.querySelectorAll(".menu-item");
conferir("arquivos e ciclo de vida dentro de Notas, nessa ordem",
  [...(itensDeNotas || [])].map((item) => item.dataset.rota).join(",") === "resolve,consulta,xml,pdf,pdf-regerar,email,cancelar,cancelar-status,eventos,sincronizar,interromper",
  [...(itensDeNotas || [])].map((item) => item.dataset.rota).join(","));
conferir("grupos do menu na ordem", [...document.querySelectorAll(".menu-grupo-titulo")].map((g) => g.textContent).join(",") === "Notas,Empresa,Nacional,Ferramentas",
  [...document.querySelectorAll(".menu-grupo-titulo")].map((g) => g.textContent).join(","));
conferir("três telas de Empresa no menu, sem relatório", ["empresa", "webhook", "certificado"].every((id) => document.querySelector(`.menu-item[data-rota="${id}"]`)) && !document.querySelector('.menu-item[data-rota="relatorio"]'));
await abrir("empresa");
conferir("cadastro sem toggle", !document.querySelector('.variantes-controles input[type="checkbox"]'));
conferir("formas do cadastro", [...document.querySelectorAll(".modo-botao")].map((b) => b.textContent).join("|") === "Por CNPJ|Todas da conta|Logotipo");
conferir("cadastro por CNPJ usa /empresa/{item}", endereco().endsWith("/empresa/{item}"), endereco());
[...document.querySelectorAll(".modo-botao")][1].click();
conferir("lista usa /empresa", endereco().endsWith("/empresa"), endereco());
await abrir("webhook");
const alternadorWebhook = document.querySelector('.variantes-controles input[type="checkbox"]');
conferir("toggle Enviar um teste", document.querySelector(".variantes-controles .switch-text strong")?.textContent === "Enviar um teste");
conferir("webhook da empresa por padrão", endereco().endsWith("/empresa/{item}/webhook"), endereco());
alternadorWebhook.checked = true;
alternadorWebhook.dispatchEvent(new dom.window.Event("change"));
conferir("teste da empresa usa /webhook/verify", endereco().endsWith("/empresa/{item}/webhook/verify"), endereco());
conferir("teste marcado como sensível", document.querySelector(".tela .card-header")?.textContent.includes("ação sensível"));
[...document.querySelectorAll(".modo-botao")][1].click();
conferir("teste da organização usa /webhook/verify", endereco().endsWith("/webhook/verify") && !endereco().includes("empresa"), endereco());

console.log("\n== de-para por tag ==");
await abrir("depara");
conferir("tags listadas", document.querySelectorAll(".depara-item").length === 100, String(document.querySelectorAll(".depara-item").length));
conferir("botão para mostrar mais", !document.querySelector(".tela .btn.btn-outline:not([hidden])")?.hidden);
const busca = document.querySelector('.tela input[type="search"]');
await digitar(busca, "tpRetISSQN");
const primeiro = document.querySelector(".depara-item");
conferir("busca pela tag traz a tag primeiro", primeiro?.querySelector(".tag-nome")?.textContent === "tpRetISSQN");
conferir("tag com a referência do anexo", primeiro?.querySelector(".tag-titulo")?.textContent === "Tipo de retencao do ISSQN");
conferir("lado do PlugNotas informado com o campo do JSON e o selo de conversão",
  primeiro?.textContent.includes("servico[].iss.retido") && primeiro?.textContent.includes("Convertido"), primeiro?.textContent);
conferir("sem selos de confirmação da ligação",
  !["Confirmada em", "Ligação inferida", "Pela documentação"].some((texto) => document.querySelector(".depara-lista").textContent.includes(texto)));
conferir("cada selo explica o que significa ao passar o mouse",
  [...document.querySelectorAll(".depara-selo")].every((selo) => selo.title.length > 20) && document.querySelectorAll(".depara-selo").length > 0,
  [...document.querySelectorAll(".depara-selo")].map((selo) => `${selo.textContent}: ${selo.title}`).join(" | "));
conferir("nome do TX2 fora da lista", !primeiro?.textContent.includes("IssRetido"));
await digitar(busca, "E0580");
conferir("busca por código de rejeição", [...document.querySelectorAll(".tag-nome")].some((t) => t.textContent === "tpRetISSQN"));
const abrirTagDaLista = (tag) => {
  const alvo = [...document.querySelectorAll(".depara-item")].find((item) => item.querySelector(".tag-nome").textContent === tag).querySelector(".info-icone");
  evento("mouseover", alvo);
  return [...document.querySelectorAll(".info-popup .popup-rejeicao")].map((rejeicao) => `${rejeicao.querySelector(".badge-info").textContent}${rejeicao.open ? " aberta" : ""}`);
};
await digitar(busca, "e0650");
const comOCodigoBuscado = abrirTagDaLista("tpRetISSQN");
conferir("buscar o código e abrir a tag traz a rejeição dele em primeiro, já aberta",
  comOCodigoBuscado[0] === "E0650 aberta" && comOCodigoBuscado.filter((rejeicao) => rejeicao.endsWith("aberta")).length === 1, comOCodigoBuscado.join(", "));
await digitar(busca, "tpRetISSQN");
const semCodigoBuscado = abrirTagDaLista("tpRetISSQN");
conferir("buscar pela tag traz as rejeições na ordem do anexo, todas fechadas",
  semCodigoBuscado[0] === "E0580" && semCodigoBuscado.length === comOCodigoBuscado.length && !semCodigoBuscado.some((rejeicao) => rejeicao.endsWith("aberta")), semCodigoBuscado.join(", "));
await digitar(busca, "retencao do issqn");
conferir("busca pela descrição", [...document.querySelectorAll(".tag-nome")].some((t) => t.textContent === "tpRetISSQN"));
await digitar(busca, "tpRetISSQN");

const icone = document.querySelector(".depara-item .info-icone");
evento("mouseover", icone);
await esperar(30);
conferir("popup abre ao passar o mouse", estadoDoPopup().aberto);
conferir("popup traz as rejeições da tag", estadoDoPopup().texto.includes("E0580") && estadoDoPopup().texto.includes("Rejeições ("));
conferir("popup traz a origem no PlugNotas com a tabela de conversão",
  ["Valores e geração", "servico[].iss.retido", "TipoRetIss", "verdadeiro"].every((texto) => estadoDoPopup().texto.includes(texto)),
  estadoDoPopup().texto.slice(0, 400));
conferir("popup sem a contagem de notas em que o valor bateu", !estadoDoPopup().texto.includes("bateu em"));
tecla("Shift");
conferir("Shift fixa o popup", estadoDoPopup().fixado && document.querySelector(".info-popup").classList.contains("fixado"));
evento("mouseout", icone, { relatedTarget: document.body });
await esperar(260);
conferir("popup fixado continua aberto", estadoDoPopup().aberto);
tecla("Escape");
conferir("Esc fecha", !estadoDoPopup().aberto);
evento("click", icone);
conferir("clique também fixa", estadoDoPopup().fixado);
evento("click", document.querySelector(".cabecalho-pagina"));
conferir("clique fora fecha", !estadoDoPopup().aberto);
evento("mouseover", icone);
evento("mouseout", icone, { relatedTarget: document.body });
await esperar(260);
conferir("sem fixar, fecha ao sair", !estadoDoPopup().aberto);

await digitar(busca, "cMotivo");
const comInconsistencia = document.querySelector(".depara-item");
conferir("aviso discreto de inconsistência na tag", comInconsistencia?.querySelector(".depara-inconsistencia")?.title.includes("valide nos scripts"));

await digitar(busca, "");
const seletorDeFiltros = () => document.querySelector(".seletor-multiplo");
const resumoDosFiltros = () => seletorDeFiltros().querySelector("summary").textContent;
const contarTags = () => Number(document.querySelector(".tela .table-toolbar .badge-neutral").textContent.split(" ")[0]);
const alternarFiltro = async (valor) => {
  const caixa = seletorDeFiltros().querySelector(`input[value="${valor}"]`);
  caixa.checked = !caixa.checked;
  caixa.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
  await esperar(50);
};
const todas = contarTags();
conferir("um único seletor de filtros, sem o de inconsistência",
  document.querySelectorAll(".tela select").length === 0 && resumoDosFiltros() === "Todas as tags"
  && !seletorDeFiltros().textContent.includes("inconsistência") && seletorDeFiltros().querySelectorAll('input[type="checkbox"]').length > 2);
await alternarFiltro("preenchidas");
const preenchidas = contarTags();
conferir("filtro de tags preenchidas pelo PlugNotas", preenchidas > 0 && preenchidas < todas && resumoDosFiltros() === "Preenchidas pelo PlugNotas", String(preenchidas));
await alternarFiltro("conversao");
const comConversao = contarTags();
conferir("características do PlugNotas precisam valer todas", comConversao > 0 && comConversao <= preenchidas && resumoDosFiltros() === "2 filtros", String(comConversao));
await alternarFiltro("DPS · prest");
await alternarFiltro("DPS · toma");
const caminhos = [...document.querySelectorAll(".depara-item")].map((item) => item.querySelector(".tag-caminho").textContent);
conferir("grupos marcados somam as tags", caminhos.length > 0 && caminhos.length <= comConversao
  && caminhos.every((caminho) => caminho.includes("/prest/") || caminho.includes("/toma/"))
  && caminhos.some((caminho) => caminho.includes("/prest/")) && caminhos.some((caminho) => caminho.includes("/toma/")), String(caminhos.length));
for (const valor of ["preenchidas", "conversao", "DPS · prest", "DPS · toma"]) await alternarFiltro(valor);
conferir("sem filtros volta a mostrar todas", contarTags() === todas && resumoDosFiltros() === "Todas as tags");
seletorDeFiltros().open = true;
evento("click", document.querySelector(".cabecalho-pagina"));
conferir("clique fora fecha o seletor", !seletorDeFiltros().open);
conferir("tags da NFS-e marcadas como geradas pelo Nacional", [...document.querySelectorAll(".depara-item")].some((item) => item.textContent.includes("Gerada pelo Nacional")));

console.log("\n== de-para: escolha do leiaute ==");
const { leiautes: leiautesDoCatalogo } = ler("situacao-nt009");
const chaveDoLeiaute = "resolve-tools:leiaute";
const botoesDeLeiaute = () => [...document.querySelectorAll(".tela .modo-botao")];
const leiauteNaTela = () => botoesDeLeiaute().filter((botao) => botao.getAttribute("aria-pressed") === "true").map((botao) => botao.dataset.leiaute).join();
const nomesNaLista = () => [...document.querySelectorAll(".depara-item .tag-nome")].map((nome) => nome.textContent);
const abrirPopupDaTag = async (caminho) => {
  const item = [...document.querySelectorAll(".depara-item")].find((candidato) => candidato.querySelector(".tag-caminho").textContent.endsWith(caminho));
  evento("mouseover", item.querySelector(".info-icone"));
  await esperar(30);
  const { texto } = estadoDoPopup();
  tecla("Escape");
  return texto;
};
conferir("abre no leiaute da NT 009, com o ambiente em que ele vale",
  leiauteNaTela() === "1.02" && botoesDeLeiaute().length === 2 && document.querySelector(".tela").textContent.includes(leiautesDoCatalogo["1.02"].significado));
conferir("contagem igual ao arquivo do leiaute", contarTags() === ler("nacional-102").entradas.length, String(contarTags()));
await digitar(busca, "vAjusteBC/documentos/docAjusteBC/tpAjusteBC");
const popupDoAjuste = await abrirPopupDaTag("docAjusteBC/tpAjusteBC");
conferir("popup diz a posição e o campo do JSON no outro leiaute",
  ["No leiaute 1.01", "docDedRed/tpDedRed", "NT 009, item 2.3", "documentosReferenciados[].tipoOperacao"].every((texto) => popupDoAjuste.includes(texto)), popupDoAjuste.slice(0, 500));
conferir("popup diz que o campo só vale com RTC009", popupDoAjuste.includes("Só vale com versaoEsquema RTC009"), popupDoAjuste.slice(0, 900));
conferir("popup traz as fontes do leiaute com link", ["XSD 1.02", "Anexo I 1.02", "conferida em"].every((texto) => popupDoAjuste.includes(texto)), popupDoAjuste.slice(-700));
await digitar(busca, "docAjusteBC/dFeNacional/chaveDFe");
const popupDaChave = await abrirPopupDaTag("dFeNacional/chaveDFe");
conferir("popup diz qual campo do JSON foi trocado",
  popupDaChave.includes("Entra no lugar de servico[].ibscbs.valores.operacao.documentosReferenciados[].nacional.chave."), popupDaChave.slice(0, 700));

const itemDaLista = (caminho) => [...document.querySelectorAll(".depara-item")].find((item) => item.querySelector(".tag-caminho").textContent.endsWith(caminho));
await digitar(busca, "IBSCBS/valores/trib/CST");
const tagQueMudou = itemDaLista("IBSCBS/valores/trib/CST");
conferir("a lista mostra a situação e o item da NT 009, com o assunto e as datas ao passar o mouse",
  tagQueMudou.querySelector(".situacao").textContent === "Em produçãoNT 009, item 2.16"
  && ["CST e cClassTrib", "Produção desde 08/12/2026"].every((texto) => tagQueMudou.querySelector(".situacao").title.includes(texto)), tagQueMudou.textContent);
conferir("a lista mostra a posição no outro leiaute",
  tagQueMudou.textContent.includes("No 1.01: NFSe/infNFSe/DPS/infDPS/IBSCBS/valores/trib/gIBSCBS/CST"), tagQueMudou.textContent);
const popupDaSituacao = await abrirPopupDaTag("IBSCBS/valores/trib/CST");
conferir("popup traz situação, datas, situação no PlugNotas e a fonte do cronograma",
  ["Situação na NT 009", "Em produção", "item 2.16", "Produção restrita desde 20/10/2026. Produção desde 08/12/2026. Release 1.", "No PlugNotas: ", "Cronograma"]
    .every((texto) => popupDaSituacao.includes(texto)), popupDaSituacao);
const datasDosInsumos = ler("plugnotas-nacional").fontes;
conferir("popup diz quando a lib e o componente foram lidos",
  [["lida em", datasDosInsumos.insumosLidosEm], ["nomes do componente, lidos em", datasDosInsumos.componenteLidoEm]]
    .every(([texto, data]) => popupDaSituacao.includes(`${texto} ${data.split("-").reverse().join("/")}`)), popupDaSituacao);
await digitar(busca, "toma/xNome");
conferir("a lista mostra a ocorrência no outro leiaute", itemDaLista("/toma/xNome").textContent.includes("(no 1.01, 1-1)"), itemDaLista("/toma/xNome").textContent);
await digitar(busca, "E0433");
const popupDaRegra = await abrirPopupDaTag(document.querySelector(".depara-item .tag-caminho").textContent);
conferir("regra ligada a um item da NT 009 diz a situação e as datas",
  popupDaRegra.includes("NT 009, item 2.6: Operações com bens imóveis e locação (99.03). Em produção."), popupDaRegra.slice(0, 1200));
await digitar(busca, "");
await alternarFiltro("indisponivel");
const indisponiveis = ler("nacional-102").entradas.filter((entrada) => entrada.situacao === "indisponivel");
conferir("filtro das tags ainda não disponíveis", contarTags() === indisponiveis.length
  && [...document.querySelectorAll(".depara-item")].every((item) => item.querySelector(".situacao").textContent.startsWith("Ainda não disponível")), String(contarTags()));
await alternarFiltro("indisponivel");
await alternarFiltro("ausente");
conferir("filtro das tags que não existem no outro leiaute", contarTags() > 0
  && [...document.querySelectorAll(".depara-item")].every((item) => item.textContent.includes("Não existe no 1.01.")), String(contarTags()));
await alternarFiltro("ausente");
await digitar(busca, "E0675");
await aguardarAte(() => document.querySelector(".depara-lista button"));
conferir("busca sem resultado diz quantas tags o outro leiaute tem", nomesNaLista().length === 0
  && document.querySelector(".depara-lista").textContent.includes("No leiaute 1.01, a busca encontra 1 tag."), document.querySelector(".depara-lista").textContent);
document.querySelector(".depara-lista button").click();
await aguardarAte(() => nomesNaLista().length > 0);
conferir("botão troca o leiaute e mantém a busca", leiauteNaTela() === "1.01" && busca.value === "E0675" && nomesNaLista().join() === "tribFed", nomesNaLista().join());
conferir("escolha gravada no navegador", localStorage.getItem(chaveDoLeiaute) === "1.01");
const popupDaDesligada = await abrirPopupDaTag("/tribFed");
conferir("no 1.01, o seletor não oferece situação, porque a NT 009 só vale no 1.02",
  ![...document.querySelectorAll(".seletor-multiplo-titulo")].some((titulo) => titulo.textContent.includes("NT 009"))
  && [...document.querySelectorAll(".seletor-multiplo-titulo")].some((titulo) => titulo.textContent === "Em relação ao 1.02"));
conferir("regra desligada com a data e a fonte", ["E0675", "Desligada", "Desligada em produção em 13/03/2026"].every((texto) => popupDaDesligada.includes(texto)), popupDaDesligada.slice(0, 900));
await digitar(busca, "");
await alternarFiltro("preenchidas");
botoesDeLeiaute().find((botao) => botao.dataset.leiaute === "1.02").click();
await aguardarAte(() => nomesNaLista().length > 0);
conferir("trocar de leiaute mantém os filtros", leiauteNaTela() === "1.02"
  && resumoDosFiltros() === "Preenchidas pelo PlugNotas" && contarTags() < ler("nacional-102").entradas.length);
localStorage.setItem(chaveDoLeiaute, "1.01");
await abrir("validador");
await abrir("depara");
conferir("ao voltar, abre no último leiaute escolhido", leiauteNaTela() === "1.01" && contarTags() === ler("nacional-101").entradas.length);
localStorage.setItem(chaveDoLeiaute, "9.99");
await abrir("validador");
await abrir("depara");
conferir("leiaute gravado que não existe mais volta ao padrão", leiauteNaTela() === "1.02");

console.log("\n== situação da NT 009 ==");
await abrir("situacao");
const catalogoDaNota = ler("situacao-nt009");
const linhasDaNota = [...document.querySelectorAll(".tela .data-table tbody tr")];
const celulas = (item) => [...(linhasDaNota.find((linha) => linha.dataset.item === item)?.children || [])].map((celula) => celula.textContent);
conferir("uma linha por item do catálogo, na ordem", linhasDaNota.map((linha) => linha.dataset.item).join() === catalogoDaNota.itens.map((item) => item.id).join());
conferir("data da última conferência na tela", document.querySelector(".tela").textContent.includes(`Conferido em ${catalogoDaNota.conferidoEm.split("-").reverse().join("/")}`));
conferir("item em produção com as duas datas", celulas("2.3").slice(2).join("|") === "Release 1|Em produção|20/10/2026|08/12/2026|Aceito com RTC009", celulas("2.3").join("|"));
conferir("legenda soma todos os itens", [...document.querySelectorAll(".situacao-legenda p")]
  .reduce((soma, linha) => soma + Number(linha.textContent.match(/ (\d+) ite/)?.[1]), 0) === catalogoDaNota.itens.length);
evento("mouseover", linhasDaNota.find((linha) => linha.dataset.item === "2.16").querySelector(".info-icone"));
await esperar(30);
conferir("popup do item com situação, PlugNotas, fontes e datas",
  ["NT 009, item 2.16", "No Nacional", "Em produção", "No PlugNotas", "Fontes", "conferida em"].every((texto) => estadoDoPopup().texto.includes(texto)), estadoDoPopup().texto);
conferir("fontes do popup abrem em outra aba, sem levar a origem",
  [...document.querySelectorAll(".info-popup .lista-de-fontes a")].every((link) => link.href.startsWith("https://") && link.target === "_blank" && link.rel === "noopener noreferrer"));
tecla("Escape");
conferir("todas as fontes do catálogo listadas", document.querySelectorAll(".tela .lista-de-fontes a").length === Object.keys(catalogoDaNota.fontes).length);
const { definicoes } = await import("../js/definicoes.js");
const itensDoCatalogo = definicoes.situacao.itens;
const itemNaoLiberado = (id, previsao) => ({ id, assunto: "Item fictício", release: "", situacao: "indisponivel", restritaDesde: "", producaoDesde: "", previsao,
  plugnotas: { situacao: "recusado", detalhe: "Volta com erro." }, fontes: ["cronograma"], tags: [] });
definicoes.situacao.itens = [itemNaoLiberado("sem-data", ""), itemNaoLiberado("previsto", "2027-01-15")];
await abrir("validador");
await abrir("situacao");
const situacaoEDatas = (item) => [...document.querySelectorAll(`.tela tr[data-item="${item}"] td`)].slice(3).map((celula) => celula.textContent).join("|");
conferir("item sem data não mostra data", situacaoEDatas("sem-data") === "Ainda não disponível|sem data|sem data|Erro 400 com RTC009", situacaoEDatas("sem-data"));
conferir("item previsto mostra a previsão", situacaoEDatas("previsto") === "Ainda não disponível|prevista 15/01/2027|prevista 15/01/2027|Erro 400 com RTC009", situacaoEDatas("previsto"));
definicoes.situacao.itens = itensDoCatalogo;

console.log("\n== situação da NT 009 nas rotas do Nacional ==");
for (const id of ["nfse-chave", "dps"]) {
  await abrir(id);
  await aguardarAte(() => document.querySelector(".tela .situacao"));
  const linhaDaRota = document.querySelector(".tela .situacao");
  conferir(`${id}: distintivo com a situação do ambiente 2`, linhaDaRota?.querySelector(".badge")?.textContent === "Em produção" && linhaDaRota.textContent.includes("Ambiente 2 da produção (/v2)"), linhaDaRota?.textContent);
  conferir(`${id}: aviso com a ordem dos dois ambientes`, document.querySelector(".tela .aviso-caixa")?.textContent.startsWith("Em produção, a consulta começa pelo ambiente 1 (/SefinNacional, leiaute 1.01) e, se ele não encontrar, segue para o ambiente 2 (/v2, leiaute 1.02)"));
  evento("mouseover", linhaDaRota.querySelector(".info-icone"));
  await esperar(30);
  conferir(`${id}: popup com data e fonte`, estadoDoPopup().texto.includes("Produção desde 08/12/2026.") && estadoDoPopup().texto.includes("conferida em"), estadoDoPopup().texto);
  tecla("Escape");
}
await abrir("servicos-municipio");
await aguardarAte(() => document.querySelector(".tela .situacao"));
conferir("serviços do município: distintivo do item dos Parâmetros Municipais", document.querySelector(".tela .situacao")?.textContent.includes("Parâmetros Municipais"), document.querySelector(".tela .situacao")?.textContent);
await abrir("convenio");
await esperar(50);
conferir("rota sem item da nota fica sem distintivo", !document.querySelector(".tela .situacao") && document.querySelector(".tela .situacao-legenda").hidden);

console.log("\n== relação IBS e CBS ==");
const itensDaAtividade = catalogoDaNota.itens.filter(({ tabelas }) => tabelas?.includes("atividadesSN"));
const rotuloDoItem = ({ situacao }) => catalogoDaNota.situacoes[situacao].rotulo;
const dizASituacaoDaAtividade = (texto) => itensDaAtividade.every((item) => texto.includes(item.assunto) && texto.includes(rotuloDoItem(item)));
await abrir("ibscbs");
const campo = document.querySelector('.tela input[type="search"]');
await digitar(campo, "01.01");
const cartao = document.querySelector(".ibscbs-resultado .card");
const abrirColuna = (tabela, titulo) => {
  tecla("Escape");
  evento("mouseover", tabela.querySelector(`th .info-icone[aria-label="Significado da coluna ${titulo}"]`));
  return estadoDoPopup().texto;
};
const conferirColunas = (nome, tabela, titulos) => {
  const nasColunas = [...tabela.querySelectorAll("th")].map((coluna) => {
    const icone = coluna.querySelector(".info-icone");
    const titulo = icone?.getAttribute("aria-label").replace("Significado da coluna ", "");
    const popup = icone ? abrirColuna(tabela, titulo) : "";
    return coluna.textContent === `${titulo}i` && popup.startsWith(titulo) && popup.includes("Fonte: ") ? titulo : `sem explicação: ${coluna.textContent}`;
  });
  tecla("Escape");
  conferir(`${nome}: cada coluna explica o que significa, com a fonte`, nasColunas.join("|") === titulos.join("|"), nasColunas.join("|"));
};
conferirColunas("tabela do item", cartao, ["NBS", "indOp", "Atividade no SN (cAtvSN)", "Local incidência IBS", "cClassTrib"]);
conferir("a coluna da atividade diz a situação dela no Nacional", dizASituacaoDaAtividade(abrirColuna(cartao, "Atividade no SN (cAtvSN)")), estadoDoPopup().texto);
const [todosOsIndOp, regraDosIndOp] = document.querySelectorAll(".recolhido");
conferirColunas("tabela de todos os indOp", todosOsIndOp, ["indOp", "Tipo de operação", "No anexo VII", "Marcado para NFS-e", "No Anexo C", "Na troca do Anexo I 1.02"]);
const { colunaDaRegra } = await import("../js/colunas-ibscbs.js");
conferirColunas("tabela da regra do anexo VIII", regraDosIndOp, ler("ibscbs").regraDosIndOp.colunas
  .map((titulo) => (colunaDaRegra(titulo).explicacao ? titulo : `sem explicação: ${titulo}`)));
tecla("Escape");
conferir("item encontrado com a descrição", cartao?.textContent.includes("Análise E Desenvolvimento De Sistemas."));
conferir("NBS listados", cartao?.textContent.includes("1.1502.10.00") && cartao?.textContent.includes("1.1502.90.00"));
const linha90 = [...cartao.querySelectorAll("tbody tr")].find((l) => l.textContent.includes("1.1502.90.00"));
conferir("três cClassTrib no NBS mesclado", linha90?.querySelectorAll(".chips .codigo-info").length === 3);
const iconeAtividade = [...linha90.querySelectorAll(".info-icone")].find((icone) => icone.dataset.info.startsWith("cAtvSN:"));
evento("mouseover", iconeAtividade);
await esperar(30);
conferir("atividade do Simples Nacional com a descrição e a situação do campo", estadoDoPopup().texto.includes("Prestação de serviços")
  && dizASituacaoDaAtividade(estadoDoPopup().texto), estadoDoPopup().texto);
tecla("Escape");
const selosDaTela = () => [...document.querySelectorAll(".tela .situacao .badge")].map((selo) => selo.textContent).join();
const avisosDaTela = () => document.querySelector(".tela .avisos-recolhidos");
const resumoDosAvisos = () => avisosDaTela()?.querySelector("summary");
conferir("os avisos começam recolhidos numa linha, sem caixa de alerta", avisosDaTela()?.open === false
  && resumoDosAvisos().textContent === "Avisos sobre estas tabelas" && !document.querySelector(".tela .aviso-caixa"));
conferir("busca por item: os avisos trazem o do Portal e a situação da atividade", selosDaTela() === itensDaAtividade.map(rotuloDoItem).join()
  && avisosDaTela()?.textContent.includes("apenas um trabalho inicial") && Boolean(avisosDaTela().querySelector(".situacao .info-icone")));
resumoDosAvisos()?.click();
conferir("um clique abre os avisos", avisosDaTela()?.open === true);
const iconeClass = linha90.querySelector(".chips .info-icone");
evento("mouseover", iconeClass);
await esperar(30);
conferir("popup com o nome do cClassTrib, o CST e o indicador do grupo", estadoDoPopup().texto.includes("Situações tributadas integralmente pelo IBS e CBS.")
  && estadoDoPopup().texto.includes("000 - Tributação integral") && estadoDoPopup().texto.includes("E0860"), estadoDoPopup().texto);
tecla("Escape");
[...document.querySelectorAll(".modo-botao")].find((b) => b.textContent.includes("indOp")).click();
await digitar(document.querySelector('.tela input[type="search"]'), "100301");
const cartaoIndOp = document.querySelector(".ibscbs-resultado .card");
conferirColunas("tabela do indOp", cartaoIndOp, ["Item LC 116", "NBS", "Atividade no SN (cAtvSN)", "cClassTrib"]);
conferir("indOp com o tipo do anexo VII", cartaoIndOp?.textContent.includes("Demais serviços, em operações onerosas"));
conferir("itens que usam o indOp", cartaoIndOp?.textContent.includes("01.01"));
conferir("indOp diz em que lista oficial aparece", cartaoIndOp?.textContent.includes("Anexo C 1.01") && cartaoIndOp?.textContent.includes("Vale antes e depois na troca da tabela"));
await digitar(document.querySelector('.tela input[type="search"]'), "100501");
const cartaoMudou = document.querySelector(".ibscbs-resultado .card");
conferir("indOp que mudou mostra o selo e o valor anterior", cartaoMudou?.querySelector(".card-header .badge")?.textContent === "Mudou no anexo VII"
  && cartaoMudou.textContent.includes("indNFSe, na versão anterior"));
await digitar(document.querySelector('.tela input[type="search"]'), "030103");
conferir("indOp só do Anexo C aparece com o aviso", document.querySelector(".ibscbs-resultado .card-header .badge")?.textContent === "Fora do anexo VII");
const linhaDoIndOp = (codigo) => document.querySelector(`.recolhido tr[data-indop="${codigo}"]`)?.textContent || "";
conferir("tabela completa marca o código novo e o que sai", linhaDoIndOp("020102").includes("Novo no anexo VII") && linhaDoIndOp("050201").endsWith("Sai"));
conferir("busca por indOp: os avisos trazem a situação e a vigência da tabela, e continuam abertos", selosDaTela() === "Em produção"
  && avisosDaTela()?.textContent.includes("Vigência a partir de 01/11/2026") && avisosDaTela().textContent.includes("apenas um trabalho inicial")
  && avisosDaTela().open);
resumoDosAvisos()?.click();
conferir("fontes da tela com endereço oficial", document.querySelectorAll('.tela .lista-de-fontes a[href^="https://www.gov.br/nfse/"]').length >= 4);
await digitar(document.querySelector('.tela input[type="search"]'), "100301");
conferir("regra das operações não onerosas e do exterior disponível", [...document.querySelectorAll(".recolhido")].at(-1)?.textContent.includes("100301"));
[...document.querySelectorAll(".modo-botao")].find((b) => b.textContent.includes("CST")).click();
conferir("trocar o modo da busca limpa o resultado e troca os avisos", document.querySelector(".ibscbs-resultado").textContent === ""
  && document.querySelector(".tela .situacao")?.textContent.includes("CST") && !avisosDaTela()?.textContent.includes("trabalho inicial"));
conferir("avisos fechados continuam fechados na troca", avisosDaTela()?.open === false && document.querySelectorAll(".tela .avisos-recolhidos").length === 1);
const cartaoDoCst = () => document.querySelector(".ibscbs-resultado .card")?.textContent || "";
await digitar(document.querySelector('.tela input[type="search"]'), "400");
conferir("CST sem tributação avisa que o grupo e o cIndOp não se aplicam", cartaoDoCst().includes("Isenção") && cartaoDoCst().includes("Sem gIBSCBS e cIndOp")
  && cartaoDoCst().includes("E0859") && cartaoDoCst().includes("E0961") && cartaoDoCst().includes("No leiaute 1.01"));
await digitar(document.querySelector('.tela input[type="search"]'), "200028");
conferirColunas("tabela do CST", document.querySelector(".ibscbs-resultado .card"), ["cClassTrib", "Nome", "Na NFS-e", "Redução do IBS", "Redução da CBS", "Vigência"]);
conferir("cClassTrib com o grupo aplicável, a redução e a marca de NFS-e", cartaoDoCst().includes("Com gIBSCBS e cIndOp") && cartaoDoCst().includes("60%")
  && document.querySelectorAll(".ibscbs-resultado tbody tr").length === 1);
await digitar(document.querySelector('.tela input[type="search"]'), "220001");
const { criarCartoes } = await import("../js/cartoes-ibscbs.js");
const regraFicticia = { titulo: "Regra", colunas: ["P/S ONEROSA (S/N)", "ADQ EXTERIOR (S/N): NÃO", "ADQ EXTERIOR (S/N): SIM", "Coluna nova"], linhas: [["SIM", "100301", "100302", "-"]] };
const cartoesCom = (mudancas) => criarCartoes({ ...ler("ibscbs"), ...mudancas }, catalogoDaNota.fontes);
const colunasDaRegra = [...cartoesCom({ regraDosIndOp: regraFicticia }).daRegraDosIndOp().querySelectorAll("th")];
conferir("regra do anexo VIII: coluna conhecida com ícone, e a que o anexo criar só com o título",
  colunasDaRegra.map((coluna) => Boolean(coluna.querySelector(".info-icone"))).join() === "true,true,true,false" && colunasDaRegra.at(-1).textContent === "Coluna nova");
for (const [trocaDoIndOpEm, dataNoPopup] of [["", "Em branco no anexo."], ["2027-01-15", "15/01/2027"]]) {
  const comTroca = cartoesCom({ trocaDoIndOpEm }).deTodosOsIndOp();
  document.body.append(comTroca);
  conferir(`coluna da troca da tabela de indOp: ${dataNoPopup}`, abrirColuna(comTroca, "Na troca do Anexo I 1.02").includes(`Data da troca${dataNoPopup}`), estadoDoPopup().texto);
  tecla("Escape");
  comTroca.remove();
}
conferir("cClassTrib fora da NFS-e e com vigência encerrada", cartaoDoCst().includes("fora da NFS-e") && cartaoDoCst().includes("até 01/01/2026"));

console.log("\n== validador ==");
await abrir("validador");
await esperar(300);
const botao = [...document.querySelectorAll(".tela button")].find((b) => b.textContent === "Analisar JSON");
conferir("liberado após carregar as referências", !botao.disabled);
document.querySelector(".tela textarea").value = JSON.stringify({
  prestador: { cpfCnpj: "29062609000178" },
  servico: [{ codigo: "010101", valor: { servico: 100 }, discriminacao: "teste", iss: { aliquota: 8 },
    retencao: { pis: { valor: 1 }, csll: { valor: 2 } } }]
});
botao.click();
await esperar(80);
const achados = document.querySelectorAll(".finding");
conferir("achados exibidos", achados.length > 0);
conferir("cada achado mostra a fonte", [...achados].every((a) => a.querySelector(".finding-fonte")?.textContent.startsWith("Fonte:")));
const chip = [...document.querySelectorAll(".tag-xml")].find((t) => t.textContent.startsWith("pAliq"));
conferir("chip da tag pAliq", Boolean(chip));
evento("mouseover", chip.querySelector(".info-icone"));
await esperar(30);
conferir("popup da tag no chip, com as rejeições", estadoDoPopup().texto.includes("E0595"));
tecla("Escape");
const cartaoDosAchados = () => document.querySelector(".findings-list").closest(".card");
conferir("diz o leiaute conferido", cartaoDosAchados().textContent.includes("Nota conferida no leiaute 1.01 (sem versaoEsquema).") && cartaoDosAchados().textContent.includes("Tags do XML 1.01:"));
const seletorDeAmbiente = document.getElementById("validadorAmbiente");
const temE1235 = () => document.querySelector(".findings-list").textContent.includes("E1235");
conferir("validador abre em Produção, sem a regra da homologação", seletorDeAmbiente.value === "producao" && cartaoDosAchados().textContent.includes("Ambiente: Produção.") && !temE1235());
seletorDeAmbiente.value = "homologacao";
evento("change", seletorDeAmbiente);
conferir("trocar para Homologação refaz a análise e traz a E1235", temE1235() && cartaoDosAchados().textContent.includes("Ambiente: Homologação."));
seletorDeAmbiente.value = "producao";
evento("change", seletorDeAmbiente);
conferir("voltar para Produção tira a E1235", !temE1235());
const analisarNaTela = async (documento) => {
  document.querySelector(".tela textarea").value = JSON.stringify(documento);
  botao.click();
  await esperar(80);
  return [...document.querySelectorAll(".finding")];
};
const semDestinatario = { codigo: "010101", valor: { servico: 100 }, discriminacao: "teste", iss: { aliquota: 2 }, ibscbs: { destinatario: { razaoSocial: "Y" } } };
const daNt009 = (await analisarNaTela([{ servico: [semDestinatario] }, { versaoEsquema: "RTC009", servico: [semDestinatario] }, { versaoEsquema: "RTC009", servico: [semDestinatario] }]))
  .filter((a) => a.textContent.includes("Destinatário do IBS e da CBS sem identificação"));
conferir("várias notas: diz quantas seguiram cada leiaute",
  cartaoDosAchados().textContent.includes("1 nota conferida no leiaute 1.01 (sem versaoEsquema) e 2 notas conferidas no leiaute 1.02 (versaoEsquema RTC009)."));
conferir("achado ligado à NT 009 mostra a situação, o item e o escopo Nacional", daNt009.length === 3 && !daNt009[0].querySelector(".situacao")
  && daNt009[1].querySelector(".situacao").textContent.includes("Em produção") && daNt009[1].querySelector(".situacao").textContent.includes("NT 009, item 2.11")
  && daNt009[1].querySelector(".finding-fonte").textContent.startsWith("Vale só para nota emitida pelo Nacional."), daNt009.map((a) => a.textContent).join(" | "));
daNt009[1].querySelector(".situacao .info-icone").click();
await esperar(30);
conferir("popup da situação no achado traz datas e fontes", estadoDoPopup().texto.includes("Produção desde 08/12/2026") && estadoDoPopup().texto.includes("conferida em"), estadoDoPopup().texto.slice(0, 300));
tecla("Escape");

console.log("\n== logs ==");
conferir("histórico mantido entre telas", document.getElementById("logsPanel").textContent.includes("pronta para uso"));
conferir("origem das definições registrada no log", document.getElementById("logsPanel").textContent.includes("cópia publicada"));
const linhasDoPainel = [...document.getElementById("logsPanel").children];
const linhaAntesDaAbertura = linhasDoPainel[0];
conferir("registro feito antes da abertura aparece no painel, no formato e na cor do nível",
  linhaAntesDaAbertura?.tagName === "SPAN" && linhaAntesDaAbertura.className === "log-warn"
  && /^\[\d{2}:\d{2}:\d{2}\] Registro feito antes da abertura do painel\.\n$/.test(linhaAntesDaAbertura.textContent),
  `${linhaAntesDaAbertura?.className} ${linhaAntesDaAbertura?.textContent}`);
const totalNoPainel = linhasDoPainel.length;
conferir("contadores contam todas as linhas do painel",
  document.getElementById("logCounter").textContent === String(totalNoPainel)
  && document.getElementById("logContagemPainel").textContent === `${totalNoPainel} registros`,
  `${document.getElementById("logCounter").textContent} / ${totalNoPainel}`);
conferir("linhas de nível info ficam sem classe", linhasDoPainel.some((linha) => linha.textContent.includes("pronta para uso") && linha.className === ""));
conferir("nenhuma aba traz cartão de logs", !document.getElementById("cardLogs") && !document.querySelector(".tela")?.nextElementSibling);
const botaoLogs = document.getElementById("abrirLogs");
conferir("botão de logs no cabeçalho", Boolean(botaoLogs?.closest(".header-actions")));
conferir("contador no botão", Number(document.getElementById("logCounter").textContent) > 0, document.getElementById("logCounter").textContent);
const fundoLogs = document.getElementById("painelLogsFundo");
conferir("painel começa fechado", fundoLogs.hidden);
botaoLogs.click();
conferir("botão abre o painel", !fundoLogs.hidden);
tecla("Escape");
conferir("Esc fecha o painel", fundoLogs.hidden);
botaoLogs.click();
fundoLogs.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
conferir("clique fora fecha o painel", fundoLogs.hidden);
botaoLogs.click();
const rotuloUsuario = document.getElementById("usuarioChipLabel");
conferir("sem identificação o botão mostra Identificar-se", rotuloUsuario.textContent === "Identificar-se", rotuloUsuario.textContent);
document.getElementById("usuarioChip").click();
conferir("identificação abre por cima do painel", !document.getElementById("usuarioModal").hidden);
tecla("Escape");
conferir("Esc fecha só a identificação", document.getElementById("usuarioModal").hidden && !fundoLogs.hidden);
document.getElementById("usuarioChip").click();
document.getElementById("usuarioInput").value = "consultor.teste";
document.getElementById("usuarioOk").click();
conferir("identificação gravada aparece no botão", rotuloUsuario.textContent === "consultor.teste" && document.getElementById("usuarioModal").hidden, rotuloUsuario.textContent);
document.getElementById("fecharLogs").click();
conferir("botão de fechar funciona", fundoLogs.hidden);
document.getElementById("clearLogsBtn").click();
conferir("limpar zera o contador do cabeçalho", document.getElementById("logCounter").textContent === "0");
conferir("limpar zera o contador do painel", document.getElementById("logContagemPainel").textContent === "0 registros");

console.log(falhas === 0 ? "\nTodos os testes de interface passaram." : `\n${falhas} teste(s) falharam.`);
process.exit(falhas === 0 ? 0 : 1);
