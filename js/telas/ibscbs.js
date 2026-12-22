import { criar, aguardarDigitacao } from "../shared.js";
import { carregarDefinicao } from "../definicoes.js";
import { iconeInfo, conteudoDoPopup, secaoDoPopup, fonteDoPopup } from "../info.js";
import { montarCartao } from "../componentes.js";
import { agruparRelacoes, buscarIndOp, buscarItens, indicadorDe, mudancaDoIndOp, POSICAO, relacoesDe, todosOsIndOp } from "../relacao-ibscbs.js";
import { dataBrasileira, itensDaTabela, linhaDaSituacao, listaDeFontes, nomeDoItem, textoDaSituacao } from "../situacao.js";

const LIMITE_ITENS = 20;
const LIMITE_LINHAS = 300;
const COLUNA_DA_ATIVIDADE = "Atividade no SN (cAtvSN)";

const MUDANCAS = {
  novo: { classe: "badge-info", rotulo: "Novo no anexo VII" },
  mudou: { classe: "badge-info", rotulo: "Mudou no anexo VII" },
  fora: { classe: "badge-warning", rotulo: "Fora do anexo VII" }
};
const NA_TROCA = { entra: "Entra", sai: "Sai", mantido: "Vale antes e depois" };

export async function montar(container) {
  const carregando = criar("p", { class: "field-hint", texto: "Carregando as tabelas do IBS e da CBS…" });
  container.appendChild(carregando);
  const [dados, situacao] = await Promise.all([carregarDefinicao("ibscbs"), carregarDefinicao("situacao-nt009")]);
  carregando.remove();

  if (!dados || !situacao) {
    container.appendChild(criar("p", { class: "aviso-caixa", texto: "Não foi possível carregar as tabelas. Confira o log da sessão." }));
    return;
  }

  let modo = "item";
  const botaoItem = criar("button", { type: "button", class: "modo-botao ativo", texto: "Item da LC 116" });
  const botaoIndOp = criar("button", { type: "button", class: "modo-botao", texto: "Código de operação (indOp)" });
  const busca = criar("input", { type: "search", class: "text-input", spellcheck: false });
  const sugestoes = criar("datalist", { id: "sugestoesIbsCbs" });
  busca.setAttribute("list", "sugestoesIbsCbs");
  const resultado = criar("div", { class: "ibscbs-resultado" });

  const rotulos = dados.rotulosIndOp;
  const tituloDaFonte = (papel) => situacao.fontes[dados.fontes[papel]]?.titulo || dados.fontes[papel];

  container.appendChild(montarCartao({}, [
      criar("div", { class: "modo-seletor" }, [botaoItem, botaoIndOp]),
      busca,
      sugestoes,
      criar("p", { class: "field-hint", texto: "Passe o mouse no ícone de cada código para ver a descrição." }),
      ...itensDaTabela("indOp").flatMap((item) => [linhaDaSituacao(item), criar("p", { class: "field-hint", texto: item.observacao })]),
      ...itensDaTabela("atividadesSN").map((item) => linhaDaSituacao(item, "Coluna cAtvSN: ")),
      criar("p", { class: "aviso-caixa", texto: situacao.fontes[dados.fontes.correlacao].aviso })
  ]));
  container.appendChild(resultado);

  function trocarModo(novo) {
    modo = novo;
    botaoItem.classList.toggle("ativo", modo === "item");
    botaoIndOp.classList.toggle("ativo", modo === "indop");
    busca.value = "";
    preencherSugestoes();
    desenhar();
    busca.focus();
  }

  function preencherSugestoes() {
    sugestoes.textContent = "";
    busca.placeholder = modo === "item"
      ? "Digite o item (ex.: 01.01 ou 0101) ou parte da descrição"
      : "Digite o indOp (ex.: 100301) ou parte da descrição da operação";
    const opcoes = modo === "item"
      ? Object.entries(dados.itens).map(([codigo, descricao]) => [codigo, descricao])
      : todosOsIndOp(dados).map(([codigo, info]) => [codigo, info.tipoOperacao]);
    const fragmento = document.createDocumentFragment();
    opcoes.forEach(([codigo, descricao]) => fragmento.appendChild(criar("option", { value: codigo, label: descricao })));
    sugestoes.appendChild(fragmento);
  }

  function desenhar() {
    resultado.textContent = "";
    const consulta = busca.value.trim();
    if (!consulta) return;

    const encontrados = modo === "item" ? buscarItens(dados, consulta) : buscarIndOp(dados, consulta);
    if (encontrados.length === 0) {
      resultado.appendChild(montarCartao({}, [criar("p", { class: "field-hint", texto: "Nada encontrado nos anexos para essa pesquisa." })]));
      return;
    }

    const limite = modo === "item" ? LIMITE_ITENS : 10;
    encontrados.slice(0, limite).forEach((codigo) => {
      resultado.appendChild(modo === "item" ? cartaoDoItem(codigo) : cartaoDoIndOp(codigo));
    });
    if (encontrados.length > limite) {
      resultado.appendChild(criar("p", { class: "field-hint", texto: `Mostrando ${limite} de ${encontrados.length} resultados. Refine a pesquisa para ver os demais.` }));
    }
  }

  function codigoComInfo(tipo, codigo, construir) {
    return criar("span", { class: "codigo-info" }, [
      criar("code", { texto: codigo }),
      iconeInfo(`${tipo}:${codigo}`, construir, `Descrição de ${tipo} ${codigo}`)
    ]);
  }

  function popupSimples(titulo, texto, fonte) {
    return () => conteudoDoPopup(titulo, [
      criar("p", { class: "popup-texto", texto: texto || "Sem descrição no anexo." }),
      fonteDoPopup(fonte)
    ]);
  }

  const infoItem = (codigo) => codigoComInfo("item", codigo,
    popupSimples(`Item ${codigo} da LC 116`, dados.itens[codigo], tituloDaFonte("correlacao")));
  const infoNbs = (codigo) => codigoComInfo("NBS", codigo,
    popupSimples(`NBS ${codigo}`, dados.nbs[codigo], tituloDaFonte("correlacao")));
  const infoClassificacao = (codigo) => codigoComInfo("cClassTrib", codigo,
    popupSimples(`cClassTrib ${codigo}`, dados.cClassTrib[codigo], tituloDaFonte("correlacao")));
  const infoAtividade = (codigo) => codigoComInfo("cAtvSN", codigo, () => conteudoDoPopup(`cAtvSN ${codigo}`, [
    criar("p", { class: "popup-texto", texto: dados.atividadesSN[codigo] || "Sem descrição no anexo." }),
    ...itensDaTabela("atividadesSN").flatMap((item) => secaoDoPopup(nomeDoItem(item), textoDaSituacao(item))),
    fonteDoPopup(tituloDaFonte("correlacao"))
  ]));
  const infoIndOp = (codigo) => codigoComInfo("indOp", codigo, () => conteudoIndOp(codigo));

  function conteudoIndOp(codigo) {
    const info = indicadorDe(dados, codigo);
    if (!info) {
      return conteudoDoPopup(`indOp ${codigo}`, [criar("p", { class: "popup-vazio", texto: "Código não encontrado no anexo VII." })]);
    }
    const naTabela = Boolean(dados.indOp[codigo]);
    return conteudoDoPopup(`indOp ${codigo}`, [
      ...Object.entries(rotulos).filter(([campo]) => info[campo]).flatMap(([campo, rotulo]) => secaoDoPopup(rotulo, info[campo])),
      ...secaoDoPopup("Onde o código aparece", ondeAparece(codigo).map(([lugar, texto]) => `${lugar}: ${texto}`).join("\n")),
      fonteDoPopup(tituloDaFonte(naTabela ? "indOp" : "indOpDaProducao"))
    ]);
  }

  function ondeAparece(codigo) {
    const info = indicadorDe(dados, codigo);
    const corte = dados.trocaDoIndOpEm ? ` em ${dataBrasileira(dados.trocaDoIndOpEm)}` : ", com a data de corte em branco";
    return [
      [tituloDaFonte("indOp"), dados.indOp[codigo] ? "Consta" : "Não consta"],
      [tituloDaFonte("indOpDaProducao"), info.noAnexoC ? "Consta" : "Não consta"],
      [tituloDaFonte("trocaDoIndOp"), info.noAnexoI ? `${NA_TROCA[info.noAnexoI]} na troca da tabela${corte}` : "Não consta"]
    ];
  }

  function seloDaMudanca(tipo) {
    return MUDANCAS[tipo] ? criar("span", { class: `badge ${MUDANCAS[tipo].classe}`, texto: MUDANCAS[tipo].rotulo }) : null;
  }

  function montarTabelaDosIndOp() {
    const linhas = todosOsIndOp(dados).map(([codigo, info]) => {
      const { tipo, campos } = mudancaDoIndOp(dados, codigo);
      const mudaram = campos.map(({ rotulo }) => rotulo).join("; ");
      return criar("tr", { dados: { indop: codigo } }, [
        celula(infoIndOp(codigo)),
        celula(info.tipoOperacao),
        celula(tipo === "igual" ? "Sem mudança" : [seloDaMudanca(tipo), mudaram ? ` ${mudaram}` : null]),
        celula(info.indNFSe ? "Sim" : "Não"),
        celula(info.noAnexoC ? "Sim" : "Não"),
        celula(NA_TROCA[info.noAnexoI] || "Não consta")
      ]);
    });
    return montarRecolhido("Todos os códigos de operação: o que mudou e onde cada um aparece", [
      criar("p", { class: "field-hint", texto: `Mudanças: ${tituloDaFonte("indOp")} comparado com ${tituloDaFonte("indOpAnterior")}.` }),
      tabela(["indOp", rotulos.tipoOperacao, "No anexo VII", "Marcado para NFS-e", "No Anexo C", "Na troca do Anexo I 1.02"], linhas)
    ]);
  }

  function tabela(cabecalho, linhas) {
    return criar("div", { class: "table-wrapper" }, [
      criar("table", { class: "data-table tabela-ibscbs" }, [
        criar("thead", {}, [criar("tr", {}, cabecalho.map((titulo) => criar("th", { texto: titulo })))]),
        criar("tbody", {}, linhas)
      ])
    ]);
  }

  function celula(conteudo) {
    return criar("td", {}, Array.isArray(conteudo) ? conteudo : [conteudo]);
  }

  function chips(classificacoes) {
    return criar("div", { class: "chips" }, classificacoes.map((codigo) => infoClassificacao(codigo)));
  }

  const codigoOuTraco = (codigo, montarInfo) => celula(codigo ? montarInfo(codigo) : "-");

  function cartaoDoItem(item) {
    const grupos = agruparRelacoes(relacoesDe(dados, "item", item), ["nbs", "atividade", "indOp", "local"]);
    const linhas = grupos.slice(0, LIMITE_LINHAS).map(({ relacao, classificacoes }) => criar("tr", {}, [
      codigoOuTraco(relacao[POSICAO.nbs], infoNbs),
      codigoOuTraco(relacao[POSICAO.indOp], infoIndOp),
      codigoOuTraco(relacao[POSICAO.atividade], infoAtividade),
      celula(dados.locais[relacao[POSICAO.local]] || "-"),
      celula(chips(classificacoes))
    ]));
    return montarCartao({
      titulo: [infoItem(item)],
      cabecalho: [criar("span", { class: "ibscbs-descricao", texto: dados.itens[item] })]
    }, [
      tabela(["NBS", "indOp", COLUNA_DA_ATIVIDADE, "Local incidência IBS", "cClassTrib"], linhas)
    ]);
  }

  function cartaoDoIndOp(codigo) {
    const info = indicadorDe(dados, codigo);
    const { tipo, campos } = mudancaDoIndOp(dados, codigo);
    const grupos = agruparRelacoes(relacoesDe(dados, "indOp", codigo), ["item", "nbs", "atividade"]);
    const linhas = grupos.slice(0, LIMITE_LINHAS).map(({ relacao, classificacoes }) => criar("tr", {}, [
      codigoOuTraco(relacao[POSICAO.item], infoItem),
      codigoOuTraco(relacao[POSICAO.nbs], infoNbs),
      codigoOuTraco(relacao[POSICAO.atividade], infoAtividade),
      celula(chips(classificacoes))
    ]));
    const detalhes = [
      ...["caracteristica", "local", "localIncidencia", "dispositivoLegal", "observacao"].map((campo) => [rotulos[campo], info[campo]]),
      ["Marcado para NFS-e", info.indNFSe ? "Sim" : "Não"],
      ...ondeAparece(codigo),
      ...campos.map(({ rotulo, antes }) => [`${rotulo}, na versão anterior`, antes || "vazio"])
    ].filter(([, valor]) => valor);
    return montarCartao({
      titulo: [infoIndOp(codigo)],
      cabecalho: [criar("span", { class: "ibscbs-descricao", texto: info.tipoOperacao }), seloDaMudanca(tipo)]
    }, [
        criar("dl", { class: "ibscbs-detalhes" }, detalhes.flatMap(([rotulo, valor]) => [
          criar("dt", { texto: rotulo }), criar("dd", { texto: valor })
        ])),
        grupos.length
          ? tabela(["Item LC 116", "NBS", COLUNA_DA_ATIVIDADE, "cClassTrib"], linhas)
          : criar("p", { class: "field-hint", texto: "Este indOp não aparece na tabela de correlação do anexo VIII." }),
        grupos.length > LIMITE_LINHAS
          ? criar("p", { class: "field-hint", texto: `Mostrando ${LIMITE_LINHAS} de ${grupos.length} linhas.` })
          : null
    ]);
  }

  busca.addEventListener("input", aguardarDigitacao(desenhar, 200));
  botaoItem.addEventListener("click", () => trocarModo("item"));
  botaoIndOp.addEventListener("click", () => trocarModo("indop"));
  preencherSugestoes();

  container.appendChild(montarTabelaDosIndOp());
  container.appendChild(montarRecolhido(dados.regraDosIndOp.titulo, [
    criar("p", { class: "field-hint", texto: `Fonte: ${tituloDaFonte("correlacao")}.` }),
    tabela(dados.regraDosIndOp.colunas, dados.regraDosIndOp.linhas.map((linha) => criar("tr", {}, linha.map((valor) => celula(valor)))))
  ]));
  container.appendChild(montarCartao({ titulo: "Fontes" }, [listaDeFontes([...new Set(Object.values(dados.fontes))])]));
}

function montarRecolhido(titulo, conteudo) {
  return criar("section", { class: "card" }, [criar("details", { class: "recolhido" }, [criar("summary", { texto: titulo }), ...conteudo])]);
}
