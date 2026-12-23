import { criar, aguardarDigitacao, normalizarBusca, termosDaBusca, CHAVES_ARMAZENAMENTO } from "../shared.js";
import { carregarDefinicao } from "../definicoes.js";
import { carregarLeiaute, chaveDaTag } from "../leiautes.js";
import { iconeDaTag } from "../tags.js";
import { montarCartao } from "../componentes.js";
import { resumoDoPlugNotas, temConversao } from "../origem-plugnotas.js";
import { distintivoDoItem, itemPorId } from "../situacao.js";

const POR_PAGINA = 100;
const SEM_FILTRO = "Todas as tags";

export const FILTROS_DO_PLUGNOTAS = {
  preenchidas: { rotulo: "Preenchidas pelo PlugNotas", aceita: (plugnotas) => plugnotas?.situacao === "preenchida" },
  conversao: { rotulo: "Com conversão de valores", aceita: temConversao }
};

export const FILTROS_ENTRE_LEIAUTES = {
  lugar: { rotulo: "Mudou de lugar ou de nome", aceita: (mudanca) => mudanca?.caminhos?.length > 0 },
  ocorrencia: { rotulo: "Mudou a ocorrência", aceita: (mudanca) => Boolean(mudanca?.ocorrencia) },
  ausente: { rotulo: "Não existe no outro leiaute", aceita: (mudanca) => mudanca?.caminhos?.length === 0 }
};

export function grupoDoCaminho(caminho) {
  const partes = String(caminho || "").split("/").filter(Boolean);
  const dps = partes.indexOf("infDPS");
  if (dps >= 0) return partes[dps + 1] ? `DPS · ${partes[dps + 1]}` : "DPS";
  const nfse = partes.indexOf("infNFSe");
  if (nfse >= 0) return partes[nfse + 1] ? `NFS-e · ${partes[nfse + 1]}` : "NFS-e";
  return "NFS-e";
}

export function filtrarDePara(itens, consulta, { situacoes = [], mudancas = [], plugnotas = [], grupos = [] } = {}) {
  const termos = termosDaBusca(consulta);
  const primeiro = termos[0] || "";
  return itens
    .filter(({ entrada, grupo, busca }) => (situacoes.length === 0 || situacoes.includes(entrada.situacao))
      && (mudancas.length === 0 || mudancas.some((nome) => FILTROS_ENTRE_LEIAUTES[nome].aceita(entrada.outroLeiaute)))
      && plugnotas.every((nome) => FILTROS_DO_PLUGNOTAS[nome].aceita(entrada.plugnotas))
      && (grupos.length === 0 || grupos.includes(grupo))
      && termos.every((termo) => busca.includes(termo)))
    .map((item, posicao) => {
      const tag = normalizarBusca(item.entrada.tag);
      const peso = !primeiro ? 2 : tag === primeiro ? 0 : tag.startsWith(primeiro) ? 1 : 2;
      return { item, peso, posicao };
    })
    .sort((primeiroItem, segundo) => primeiroItem.peso - segundo.peso || primeiroItem.posicao - segundo.posicao)
    .map((registro) => registro.item);
}

export function prepararItensDePara(entradas) {
  return entradas.map((entrada) => ({
    entrada,
    grupo: grupoDoCaminho(entrada.caminho),
    busca: normalizarBusca([
      entrada.tag, entrada.titulo, entrada.descricao, chaveDaTag(entrada),
      ...entrada.regras.flatMap((regra) => [regra.codigo, regra.codigoAnterior || ""]),
      ...(entrada.plugnotas?.json || []),
      ...(entrada.outroLeiaute?.caminhos || [])
    ].join(" "))
  }));
}

export async function montar(container) {
  const carregando = criar("p", { class: "field-hint", texto: "Carregando o de-para…" });
  container.appendChild(carregando);
  const catalogo = await carregarDefinicao("situacao-nt009");
  carregando.remove();

  if (!catalogo) {
    container.appendChild(criar("p", { class: "aviso-caixa", texto: "Não foi possível carregar o de-para. Confira o log da sessão." }));
    return;
  }

  let leiaute = null;
  let itens = [];
  let filtros = null;
  let visiveis = POR_PAGINA;
  let desenho = 0;
  const seletor = montarSeletorDeLeiaute(catalogo.leiautes, abrirLeiaute);
  const busca = criar("input", {
    type: "search",
    class: "text-input",
    placeholder: "Busque por tag, descrição, caminho, código de rejeição (ex.: E0580) ou campo do JSON",
    spellcheck: false
  });
  const contador = criar("span", { class: "badge badge-neutral" });
  const ferramentas = criar("div", { class: "table-toolbar" }, [busca, contador]);
  const instrucoes = criar("p", { class: "field-hint" });
  const lista = criar("div", { class: "depara-lista" });
  const botaoMais = criar("button", { type: "button", class: "btn btn-outline", texto: "Mostrar mais", hidden: true });

  container.appendChild(montarCartao({}, [seletor.controles, ferramentas, instrucoes, lista, botaoMais]));
  busca.addEventListener("input", aguardarDigitacao(reiniciar, 200));
  botaoMais.addEventListener("click", () => { visiveis += POR_PAGINA; desenhar(); });
  await abrirLeiaute(seletor.escolhido());

  async function abrirLeiaute(id) {
    leiaute = null;
    contador.hidden = true;
    botaoMais.hidden = true;
    lista.replaceChildren(criar("p", { class: "field-hint", texto: `Carregando o leiaute ${id}…` }));
    const dados = await carregarLeiaute(id);
    if (id !== seletor.escolhido()) return;
    if (!dados) {
      lista.replaceChildren(criar("p", { class: "aviso-caixa", texto: `Não foi possível carregar o leiaute ${id}. Confira o log da sessão.` }));
      return;
    }
    leiaute = dados;
    itens = prepararItensDePara(dados.entradas);
    const anterior = filtros;
    filtros = montarSeletorDeFiltros(secoesDosFiltros(catalogo.situacoes, dados.outro.id, itens), reiniciar, anterior?.valores());
    if (anterior) anterior.seletor.replaceWith(filtros.seletor);
    else busca.after(filtros.seletor);
    const fontes = dados.fontes.nacional.map((fonte) => catalogo.fontes[fonte].titulo).join("; ");
    instrucoes.textContent = "Passe o mouse no ícone de cada tag para ver a descrição, como o PlugNotas preenche a tag e as rejeições. "
      + `Shift ou clique fixam o popup. Fontes: ${fontes}. Gerado em ${new Date(dados.geradoEm).toLocaleDateString("pt-BR")}.`;
    reiniciar();
  }

  function reiniciar() {
    visiveis = POR_PAGINA;
    desenhar();
  }

  function desenhar() {
    if (!leiaute) return;
    desenho += 1;
    const filtrados = filtrarDePara(itens, busca.value, filtros.escolhidos());
    contador.hidden = false;
    contador.textContent = `${filtrados.length} ${filtrados.length === 1 ? "tag" : "tags"}`;
    botaoMais.hidden = filtrados.length <= visiveis;
    botaoMais.textContent = `Mostrar mais (${filtrados.length - visiveis} restantes)`;
    if (filtrados.length === 0) {
      lista.replaceChildren(criar("p", { class: "field-hint", texto: "Nenhuma tag encontrada para essa busca." }));
      procurarNoOutroLeiaute(busca.value, desenho);
      return;
    }
    lista.replaceChildren(...filtrados.slice(0, visiveis).map((item) => montarItemDePara(leiaute, item.entrada, busca.value)));
  }

  async function procurarNoOutroLeiaute(consulta, desenhoDaBusca) {
    if (!consulta.trim()) return;
    const outro = await carregarLeiaute(leiaute.outro.id);
    const quantidade = outro ? filtrarDePara(prepararItensDePara(outro.entradas), consulta).length : 0;
    if (quantidade === 0 || desenhoDaBusca !== desenho || !leiaute) return;
    lista.appendChild(criar("div", { class: "table-toolbar" }, [
      criar("p", { class: "field-hint", texto: `No leiaute ${outro.id}, a busca encontra ${quantidade} ${quantidade === 1 ? "tag" : "tags"}.` }),
      criar("button", { type: "button", class: "btn btn-outline btn-sm", texto: `Ver no ${outro.id}`, aoClicar: () => seletor.escolher(outro.id) })
    ]));
  }
}

function montarSeletorDeLeiaute(leiautes, aoEscolher) {
  const ids = Object.keys(leiautes);
  const gravado = localStorage.getItem(CHAVES_ARMAZENAMENTO.leiaute);
  let escolhido = ids.includes(gravado) ? gravado : ids[0];
  const botoes = ids.map((id) => criar("button", { type: "button", class: "modo-botao", texto: leiautes[id].rotulo, dados: { leiaute: id }, aoClicar: () => escolher(id) }));
  const explicacao = criar("p", { class: "field-hint" });
  const controles = criar("div", { class: "config-field" }, [
    criar("span", { class: "field-label", texto: "Leiaute do XML" }),
    criar("div", { class: "modo-seletor" }, botoes),
    explicacao
  ]);
  marcar();
  return { controles, escolher, escolhido: () => escolhido };

  function marcar() {
    botoes.forEach((botao) => {
      botao.classList.toggle("ativo", botao.dataset.leiaute === escolhido);
      botao.setAttribute("aria-pressed", String(botao.dataset.leiaute === escolhido));
    });
    explicacao.textContent = leiautes[escolhido].significado;
  }

  function escolher(id) {
    escolhido = id;
    localStorage.setItem(CHAVES_ARMAZENAMENTO.leiaute, id);
    marcar();
    aoEscolher(id);
  }
}

function secoesDosFiltros(situacoes, idDoOutro, itens) {
  const usadas = new Set(itens.map(({ entrada }) => entrada.situacao));
  const grupos = [...new Set(itens.map(({ grupo }) => grupo))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const rotulosDe = (filtros) => Object.entries(filtros).map(([valor, { rotulo }]) => ({ valor, rotulo }));
  return [
    { tipo: "situacoes", titulo: "Situação na NT 009", opcoes: rotulosDe(situacoes).filter(({ valor }) => usadas.has(valor)) },
    { tipo: "mudancas", titulo: `Em relação ao ${idDoOutro}`, opcoes: rotulosDe(FILTROS_ENTRE_LEIAUTES) },
    { tipo: "plugnotas", titulo: "No PlugNotas", opcoes: rotulosDe(FILTROS_DO_PLUGNOTAS) },
    { tipo: "grupos", titulo: "Grupo", opcoes: grupos.map((grupo) => ({ valor: grupo, rotulo: grupo })) }
  ].filter(({ opcoes }) => opcoes.length > 0);
}

function montarSeletorDeFiltros(secoes, aoMudar, marcados = []) {
  const opcao = (tipo, { valor, rotulo }) => criar("label", { class: "checkbox-row" }, [
    criar("input", { type: "checkbox", value: valor, dados: { tipo }, checked: marcados.includes(valor) }),
    criar("span", { texto: rotulo })
  ]);
  const resumo = criar("summary", { class: "text-input select-input", texto: SEM_FILTRO });
  const seletor = criar("details", { class: "seletor-multiplo filtro-tipo" }, [
    resumo,
    criar("div", { class: "seletor-multiplo-opcoes" }, secoes.flatMap(({ tipo, titulo, opcoes }) => [
      criar("p", { class: "seletor-multiplo-titulo", texto: titulo }),
      ...opcoes.map((escolha) => opcao(tipo, escolha))
    ]))
  ]);

  const marcadas = () => [...seletor.querySelectorAll("input:checked")];
  const escolhidos = () => Object.fromEntries(secoes.map(({ tipo }) =>
    [tipo, marcadas().filter((caixa) => caixa.dataset.tipo === tipo).map((caixa) => caixa.value)]));
  const resumir = () => {
    const rotulos = marcadas().map((caixa) => caixa.nextSibling.textContent);
    resumo.textContent = rotulos.length === 0 ? SEM_FILTRO : rotulos.length === 1 ? rotulos[0] : `${rotulos.length} filtros`;
  };
  resumir();
  seletor.addEventListener("change", () => {
    resumir();
    aoMudar();
  });
  seletor.addEventListener("keydown", (evento) => { if (evento.key === "Escape") seletor.open = false; });
  const fecharAoClicarFora = (evento) => {
    if (!seletor.isConnected) {
      document.removeEventListener("click", fecharAoClicarFora);
      return;
    }
    if (seletor.open && !seletor.contains(evento.target)) seletor.open = false;
  };
  document.addEventListener("click", fecharAoClicarFora);
  return { seletor, escolhidos, valores: () => marcadas().map((caixa) => caixa.value) };
}

function linhaDaMudanca(idDoOutro, { caminhos, doGrupo } = {}) {
  if (!caminhos) return null;
  if (caminhos.length === 0) return criar("p", { class: "tag-meta", texto: `Não existe no ${idDoOutro}.` });
  return criar("p", { class: "tag-meta" }, [
    `No ${idDoOutro}${doGrupo ? ", no grupo" : ""}: `,
    ...caminhos.flatMap((caminho, posicao) => [posicao ? " e " : "", criar("code", { class: "tag-caminho", texto: caminho })])
  ]);
}

function montarItemDePara(leiaute, entrada, consulta) {
  const { id: idDoOutro } = leiaute.outro;
  const mudanca = entrada.outroLeiaute;
  const item = itemPorId(entrada.item);
  const meta = [
    `Elemento ${entrada.elemento}`,
    entrada.tipo ? `Tipo ${entrada.tipo}` : "",
    `Ocorrência ${entrada.ocorrencia}${mudanca?.ocorrencia ? ` (no ${idDoOutro}, ${mudanca.ocorrencia})` : ""}`,
    entrada.tamanho ? `Tamanho ${entrada.tamanho}` : ""
  ].filter(Boolean).join(" · ");

  return criar("article", { class: "depara-item" }, [
    criar("header", {}, [
      criar("code", { class: "tag-nome", texto: entrada.tag }),
      criar("span", { class: "tag-titulo", texto: entrada.titulo }),
      iconeDaTag(leiaute, entrada, consulta),
      item ? distintivoDoItem(item) : null
    ]),
    criar("p", { class: "tag-caminho", texto: chaveDaTag(entrada) }),
    linhaDaMudanca(idDoOutro, mudanca),
    criar("p", { class: "tag-meta", texto: meta }),
    resumoDoPlugNotas(entrada)
  ]);
}
