import { criar } from "./shared.js";
import { iconeInfo, conteudoDoPopup, secaoDoPopup, fonteDoPopup } from "./info.js";
import { montarCartao } from "./componentes.js";
import { COLUNAS, colunaDaRegra } from "./colunas-ibscbs.js";
import { agruparRelacoes, indicadorDe, mudancaDoIndOp, POSICAO, relacoesDe, todosOsIndOp } from "./relacao-ibscbs.js";
import { itensDaTabela, textoDaSituacao } from "./situacao.js";
import { dataBrasileira, nomeDoItem } from "./textos-nt009.js";

const LIMITE_LINHAS = 300;
const MUDANCAS = {
  novo: { classe: "badge-info", rotulo: "Novo no anexo VII" },
  mudou: { classe: "badge-info", rotulo: "Mudou no anexo VII" },
  fora: { classe: "badge-warning", rotulo: "Fora do anexo VII" }
};
const NA_TROCA = { entra: "Entra", sai: "Sai", mantido: "Vale antes e depois" };
const GRUPO_APLICADO = "Aplicam-se. No leiaute 1.02, a regra E0860 exige o cIndOp.";
const GRUPO_VEDADO = "Não se aplicam. No leiaute 1.02, a nota com cIndOp (E0859) ou gIBSCBS (E0961) é rejeitada.";
const GRUPO_NO_1_01 = "O XSD 1.01 exige os dois dentro do grupo IBSCBS, em qualquer CST.";

const simOuNao = (valor) => (valor ? "Sim" : "Não");
const percentual = (valor) => (valor ? `${valor}%` : "-");
const vigencia = ({ desde, ate }) => `desde ${dataBrasileira(desde)}${ate ? `, até ${dataBrasileira(ate)}` : ""}`;
const celula = (conteudo) => criar("td", {}, Array.isArray(conteudo) ? conteudo : [conteudo]);

export function montarRecolhido(titulo, conteudo) {
  return criar("section", { class: "card" }, [criar("details", { class: "recolhido" }, [criar("summary", { texto: titulo }), ...conteudo])]);
}

export function criarCartoes(dados, fontesDoCatalogo) {
  const rotulos = dados.rotulosIndOp;
  const tituloDaFonte = (papel) => fontesDoCatalogo[dados.fontes[papel]].titulo;

  function codigoComInfo(tipo, codigo, construir, nota = "") {
    return criar("span", { class: "codigo-info" }, [
      criar("code", { texto: codigo }),
      nota ? criar("small", { texto: nota }) : null,
      iconeInfo(`${tipo}:${codigo}`, construir, `Descrição de ${tipo} ${codigo}`)
    ]);
  }

  const secoesDaAtividade = () => itensDaTabela("atividadesSN").flatMap((item) => secaoDoPopup(nomeDoItem(item), textoDaSituacao(item)));
  const complementos = new Map([
    [COLUNAS.atividade, secoesDaAtividade],
    [COLUNAS.troca, () => secaoDoPopup("Data da troca", dados.trocaDoIndOpEm ? dataBrasileira(dados.trocaDoIndOpEm) : "Em branco no anexo.")]
  ]);

  function iconeDaColuna(coluna) {
    const { titulo, explicacao, fontes } = coluna;
    return iconeInfo(`coluna:${titulo}`, () => conteudoDoPopup(titulo, [
      criar("p", { class: "popup-texto", texto: explicacao }),
      ...(complementos.get(coluna)?.() || []),
      fonteDoPopup(fontes.map((fonte) => fontesDoCatalogo[fonte].titulo).join("; "))
    ]), `Significado da coluna ${titulo}`);
  }

  function cabecalhoDaColuna(coluna) {
    const palavras = coluna.titulo.split(" ");
    const ultimaPalavra = palavras.pop();
    return criar("th", {}, [criar("div", { class: "titulo-da-coluna" }, [
      ...palavras.map((palavra) => `${palavra} `),
      criar("span", { class: "codigo-info" }, [ultimaPalavra, coluna.explicacao ? iconeDaColuna(coluna) : null])
    ])]);
  }

  function tabela(colunas, linhas) {
    return criar("div", { class: "table-wrapper" }, [
      criar("table", { class: "data-table tabela-ibscbs" }, [
        criar("thead", {}, [criar("tr", {}, colunas.map(cabecalhoDaColuna))]),
        criar("tbody", {}, linhas)
      ])
    ]);
  }

  function popupSimples(titulo, texto) {
    return () => conteudoDoPopup(titulo, [
      criar("p", { class: "popup-texto", texto: texto || "Sem descrição no anexo." }),
      fonteDoPopup(tituloDaFonte("correlacao"))
    ]);
  }

  const infoItem = (codigo) => codigoComInfo("item", codigo, popupSimples(`Item ${codigo} da LC 116`, dados.itens[codigo]));
  const infoNbs = (codigo) => codigoComInfo("NBS", codigo, popupSimples(`NBS ${codigo}`, dados.nbs[codigo]));
  const infoIndOp = (codigo) => codigoComInfo("indOp", codigo, () => conteudoDoIndOp(codigo));
  const infoAtividade = (codigo) => codigoComInfo("cAtvSN", codigo, () => conteudoDoPopup(`cAtvSN ${codigo}`, [
    criar("p", { class: "popup-texto", texto: dados.atividadesSN[codigo] || "Sem descrição no anexo." }),
    ...secoesDaAtividade(),
    fonteDoPopup(tituloDaFonte("correlacao"))
  ]));
  const infoClassificacao = (codigo) => codigoComInfo("cClassTrib", codigo, () => conteudoDaClassificacao(codigo),
    dados.cClassTrib[codigo].nfse ? "" : "fora da NFS-e");

  const codigoOuTraco = (codigo, montarInfo) => celula(codigo ? montarInfo(codigo) : "-");
  const chips = (classificacoes) => criar("div", { class: "chips" }, classificacoes.map(infoClassificacao));
  const textoDoGrupo = (cst) => (dados.cst[cst].exigeGrupo ? GRUPO_APLICADO : GRUPO_VEDADO);

  function conteudoDaClassificacao(codigo) {
    const info = dados.cClassTrib[codigo];
    const cst = codigo.slice(0, 3);
    return conteudoDoPopup(`cClassTrib ${codigo}`, [
      criar("p", { class: "popup-texto", texto: info.nome }),
      ...secaoDoPopup("CST", `${cst} - ${dados.cst[cst].nome}`),
      ...secaoDoPopup("gIBSCBS e cIndOp", textoDoGrupo(cst)),
      ...secaoDoPopup("Na NFS-e", info.nfse ? "Sim" : "Não. A tabela oficial não marca este código para a NFS-e."),
      ...(info.reducaoIbs || info.reducaoCbs ? secaoDoPopup("Redução de alíquota", `IBS ${percentual(info.reducaoIbs)}, CBS ${percentual(info.reducaoCbs)}`) : []),
      ...secaoDoPopup("Vigência", vigencia(info)),
      fonteDoPopup(tituloDaFonte("classificacoes"))
    ]);
  }

  function conteudoDoIndOp(codigo) {
    const info = indicadorDe(dados, codigo);
    if (!info) {
      return conteudoDoPopup(`indOp ${codigo}`, [criar("p", { class: "popup-vazio", texto: "Código não encontrado no anexo VII." })]);
    }
    return conteudoDoPopup(`indOp ${codigo}`, [
      ...Object.entries(rotulos).filter(([campo]) => info[campo]).flatMap(([campo, rotulo]) => secaoDoPopup(rotulo, info[campo])),
      ...secaoDoPopup("Onde o código aparece", ondeAparece(codigo).map(([lugar, texto]) => `${lugar}: ${texto}`).join("\n")),
      fonteDoPopup(tituloDaFonte(dados.indOp[codigo] ? "indOp" : "indOpDaProducao"))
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

  function listaDeDetalhes(detalhes) {
    return criar("dl", { class: "ibscbs-detalhes" }, detalhes.filter(([, valor]) => valor)
      .flatMap(([rotulo, valor]) => [criar("dt", { texto: rotulo }), criar("dd", { texto: valor })]));
  }

  const avisoDoLimite = (total) => (total > LIMITE_LINHAS
    ? criar("p", { class: "field-hint", texto: `Mostrando ${LIMITE_LINHAS} de ${total} linhas.` }) : null);

  function doItem(item) {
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
    }, [tabela([COLUNAS.nbs, COLUNAS.indOp, COLUNAS.atividade, COLUNAS.local, COLUNAS.classificacao], linhas), avisoDoLimite(grupos.length)]);
  }

  function doIndOp(codigo) {
    const info = indicadorDe(dados, codigo);
    const { tipo, campos } = mudancaDoIndOp(dados, codigo);
    const grupos = agruparRelacoes(relacoesDe(dados, "indOp", codigo), ["item", "nbs", "atividade"]);
    const linhas = grupos.slice(0, LIMITE_LINHAS).map(({ relacao, classificacoes }) => criar("tr", {}, [
      codigoOuTraco(relacao[POSICAO.item], infoItem),
      codigoOuTraco(relacao[POSICAO.nbs], infoNbs),
      codigoOuTraco(relacao[POSICAO.atividade], infoAtividade),
      celula(chips(classificacoes))
    ]));
    return montarCartao({
      titulo: [infoIndOp(codigo)],
      cabecalho: [criar("span", { class: "ibscbs-descricao", texto: info.tipoOperacao }), seloDaMudanca(tipo)]
    }, [
      listaDeDetalhes([
        ...["caracteristica", "local", "localIncidencia", "dispositivoLegal", "observacao"].map((campo) => [rotulos[campo], info[campo]]),
        ["Marcado para NFS-e", simOuNao(info.indNFSe)],
        ...ondeAparece(codigo),
        ...campos.map(({ rotulo, antes }) => [`${rotulo}, na versão anterior`, antes || "vazio"])
      ]),
      grupos.length
        ? tabela([COLUNAS.item, COLUNAS.nbs, COLUNAS.atividade, COLUNAS.classificacao], linhas)
        : criar("p", { class: "field-hint", texto: "Este indOp não aparece na tabela de correlação do anexo VIII." }),
      avisoDoLimite(grupos.length)
    ]);
  }

  function doCst({ cst, classificacoes }) {
    const { nome, exigeGrupo } = dados.cst[cst];
    const naOrdem = [...classificacoes].sort((primeiro, segundo) =>
      Number(dados.cClassTrib[segundo].nfse) - Number(dados.cClassTrib[primeiro].nfse) || primeiro.localeCompare(segundo));
    const linhas = naOrdem.map((codigo) => {
      const info = dados.cClassTrib[codigo];
      return criar("tr", {}, [
        celula(infoClassificacao(codigo)),
        celula(info.resumo || info.nome),
        celula(simOuNao(info.nfse)),
        celula(percentual(info.reducaoIbs)),
        celula(percentual(info.reducaoCbs)),
        celula(vigencia(info))
      ]);
    });
    return montarCartao({
      titulo: [criar("code", { texto: `CST ${cst}` })],
      cabecalho: [
        criar("span", { class: "ibscbs-descricao", texto: nome }),
        criar("span", { class: `badge ${exigeGrupo ? "badge-success" : "badge-warning"}`, texto: `${exigeGrupo ? "Com" : "Sem"} gIBSCBS e cIndOp` })
      ]
    }, [
      listaDeDetalhes([["gIBSCBS e cIndOp", textoDoGrupo(cst)], ["No leiaute 1.01", GRUPO_NO_1_01]]),
      tabela([COLUNAS.classificacao, COLUNAS.nome, COLUNAS.naNfse, COLUNAS.reducaoIbs, COLUNAS.reducaoCbs, COLUNAS.vigencia], linhas)
    ]);
  }

  function deTodosOsIndOp() {
    const linhas = todosOsIndOp(dados).map(([codigo, info]) => {
      const { tipo, campos } = mudancaDoIndOp(dados, codigo);
      const mudaram = campos.map(({ rotulo }) => rotulo).join("; ");
      return criar("tr", { dados: { indop: codigo } }, [
        celula(infoIndOp(codigo)),
        celula(info.tipoOperacao),
        celula(tipo === "igual" ? "Sem mudança" : [seloDaMudanca(tipo), mudaram ? ` ${mudaram}` : null]),
        celula(simOuNao(info.indNFSe)),
        celula(simOuNao(info.noAnexoC)),
        celula(NA_TROCA[info.noAnexoI] || "Não consta")
      ]);
    });
    return montarRecolhido("Todos os códigos de operação: o que mudou e onde cada um aparece", [
      criar("p", { class: "field-hint", texto: `Mudanças: ${tituloDaFonte("indOp")} comparado com ${tituloDaFonte("indOpAnterior")}.` }),
      tabela([COLUNAS.indOp, { ...COLUNAS.tipoOperacao, titulo: rotulos.tipoOperacao }, COLUNAS.mudanca, COLUNAS.marcaDaNfse, COLUNAS.anexoC, COLUNAS.troca], linhas)
    ]);
  }

  function daRegraDosIndOp() {
    const { titulo, colunas, linhas } = dados.regraDosIndOp;
    return montarRecolhido(titulo, [
      criar("p", { class: "field-hint", texto: `Fonte: ${tituloDaFonte("correlacao")}.` }),
      tabela(colunas.map(colunaDaRegra), linhas.map((linha) => criar("tr", {}, linha.map((valor) => celula(valor)))))
    ]);
  }

  return { doItem, doIndOp, doCst, deTodosOsIndOp, daRegraDosIndOp };
}
