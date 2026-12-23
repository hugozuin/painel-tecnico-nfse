import { criar, aguardarDigitacao, normalizarBusca, CHAVES_ARMAZENAMENTO } from "../shared.js";
import { carregarDefinicao } from "../definicoes.js";
import { carregarLeiaute, chaveDaTag } from "../leiautes.js";
import { iconeDaTag } from "../tags.js";
import { montarCartao } from "../componentes.js";
import { resumoDoPlugNotas, temConversao } from "../origem-plugnotas.js";

const POR_PAGINA = 100;
const SEM_FILTRO = "Todas as tags";

export const FILTROS_DO_PLUGNOTAS = {
  preenchidas: { rotulo: "Preenchidas pelo PlugNotas", aceita: (plugnotas) => plugnotas?.situacao === "preenchida" },
  conversao: { rotulo: "Com conversão de valores", aceita: temConversao }
};

export function grupoDoCaminho(caminho) {
  const partes = String(caminho || "").split("/").filter(Boolean);
  const dps = partes.indexOf("infDPS");
  if (dps >= 0) return partes[dps + 1] ? `DPS · ${partes[dps + 1]}` : "DPS";
  const nfse = partes.indexOf("infNFSe");
  if (nfse >= 0) return partes[nfse + 1] ? `NFS-e · ${partes[nfse + 1]}` : "NFS-e";
  return "NFS-e";
}

export function filtrarDePara(itens, consulta, filtros = {}) {
  const termos = normalizarBusca(consulta).split(/\s+/).filter(Boolean);
  const primeiro = termos[0] || "";
  const grupos = filtros.grupos || [];
  const criterios = (filtros.plugnotas || []).map((nome) => FILTROS_DO_PLUGNOTAS[nome]?.aceita).filter(Boolean);
  return itens
    .filter((item) => (grupos.length === 0 || grupos.includes(item.grupo))
      && criterios.every((aceita) => aceita(item.entrada.plugnotas))
      && termos.every((termo) => item.busca.includes(termo)))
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
    const grupos = [...new Set(itens.map((item) => item.grupo))].sort((a, b) => a.localeCompare(b, "pt-BR"));
    const anterior = filtros;
    filtros = montarSeletorDeFiltros(grupos, reiniciar, anterior?.valores());
    if (anterior) anterior.seletor.replaceWith(filtros.seletor);
    else busca.after(filtros.seletor);
    const fontes = dados.fontes.nacional.map((fonte) => catalogo.fontes[fonte].titulo).join("; ");
    instrucoes.textContent = "Passe o mouse no ícone de cada tag para ver as regras de negócio e como o PlugNotas preenche a tag. "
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
    lista.replaceChildren(...filtrados.slice(0, visiveis).map((item) => montarItemDePara(leiaute, item.entrada)));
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

function montarSeletorDeFiltros(grupos, aoMudar, marcados = []) {
  const opcao = (tipo, valor, rotulo) => criar("label", { class: "checkbox-row" }, [
    criar("input", { type: "checkbox", value: valor, dados: { tipo }, checked: marcados.includes(valor) }),
    criar("span", { texto: rotulo })
  ]);
  const resumo = criar("summary", { class: "text-input select-input", texto: SEM_FILTRO });
  const seletor = criar("details", { class: "seletor-multiplo filtro-tipo" }, [
    resumo,
    criar("div", { class: "seletor-multiplo-opcoes" }, [
      criar("p", { class: "seletor-multiplo-titulo", texto: "No PlugNotas" }),
      ...Object.entries(FILTROS_DO_PLUGNOTAS).map(([valor, filtro]) => opcao("plugnotas", valor, filtro.rotulo)),
      criar("p", { class: "seletor-multiplo-titulo", texto: "Grupo" }),
      ...grupos.map((grupo) => opcao("grupo", grupo, grupo))
    ])
  ]);

  const marcadas = () => [...seletor.querySelectorAll("input:checked")];
  const escolhidos = () => ({
    grupos: marcadas().filter((caixa) => caixa.dataset.tipo === "grupo").map((caixa) => caixa.value),
    plugnotas: marcadas().filter((caixa) => caixa.dataset.tipo === "plugnotas").map((caixa) => caixa.value)
  });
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

function montarItemDePara(leiaute, entrada) {
  const meta = [
    `Elemento ${entrada.elemento}`,
    entrada.tipo ? `Tipo ${entrada.tipo}` : "",
    `Ocorrência ${entrada.ocorrencia}`,
    entrada.tamanho ? `Tamanho ${entrada.tamanho}` : ""
  ].filter(Boolean).join(" · ");

  return criar("article", { class: "depara-item" }, [
    criar("header", {}, [
      criar("code", { class: "tag-nome", texto: entrada.tag }),
      criar("span", { class: "tag-titulo", texto: entrada.titulo }),
      iconeDaTag(leiaute, entrada)
    ]),
    criar("p", { class: "tag-caminho", texto: chaveDaTag(entrada) }),
    criar("p", { class: "tag-meta", texto: meta }),
    resumoDoPlugNotas(entrada)
  ]);
}
