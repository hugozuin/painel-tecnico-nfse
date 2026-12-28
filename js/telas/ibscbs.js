import { criar, aguardarDigitacao } from "../shared.js";
import { carregarDefinicao } from "../definicoes.js";
import { montarCartao } from "../componentes.js";
import { blocoRecolhido } from "../info.js";
import { buscarCst, buscarIndOp, buscarItens, todosOsIndOp } from "../relacao-ibscbs.js";
import { criarCartoes } from "../cartoes-ibscbs.js";
import { itensDaTabela, linhaDaSituacao, listaDeFontes } from "../situacao.js";

export async function montar(container) {
  const carregando = criar("p", { class: "field-hint", texto: "Carregando as tabelas do IBS e da CBS…" });
  container.appendChild(carregando);
  const [dados, situacao] = await Promise.all([carregarDefinicao("ibscbs"), carregarDefinicao("situacao-nt009")]);
  carregando.remove();

  if (!dados || !situacao) {
    container.appendChild(criar("p", { class: "aviso-caixa", texto: "Não foi possível carregar as tabelas. Confira o log da sessão." }));
    return;
  }

  const cartoes = criarCartoes(dados, situacao.fontes);
  const modos = modosDaBusca(dados, cartoes, situacao.fontes[dados.fontes.correlacao].aviso);
  let modo = modos[0];
  const botoes = modos.map((opcao) => criar("button", { type: "button", class: "modo-botao", texto: opcao.rotulo, aoClicar: () => trocarModo(opcao, true) }));
  const busca = criar("input", { type: "search", class: "text-input", spellcheck: false });
  const sugestoes = criar("datalist", { id: "sugestoesIbsCbs" });
  busca.setAttribute("list", "sugestoesIbsCbs");
  const avisos = criar("div", { class: "situacao-legenda" });
  const resultado = criar("div", { class: "ibscbs-resultado" });

  container.appendChild(montarCartao({}, [
    criar("div", { class: "modo-seletor" }, botoes),
    busca,
    sugestoes,
    criar("p", { class: "field-hint", texto: "Passe o mouse no ícone de cada código para ver a descrição." }),
    blocoRecolhido("Avisos sobre estas tabelas", [avisos], { classe: "avisos-recolhidos" })
  ]));
  container.appendChild(resultado);
  container.appendChild(cartoes.deTodosOsIndOp());
  container.appendChild(cartoes.daRegraDosIndOp());
  container.appendChild(montarCartao({ titulo: "Fontes" }, [listaDeFontes([...new Set(Object.values(dados.fontes))])]));
  busca.addEventListener("input", aguardarDigitacao(desenhar, 200));
  trocarModo(modo, false);

  function trocarModo(novo, comFoco) {
    modo = novo;
    botoes.forEach((botao, posicao) => botao.classList.toggle("ativo", modos[posicao] === modo));
    busca.value = "";
    busca.placeholder = modo.dica;
    sugestoes.replaceChildren(...modo.opcoes().map(([codigo, descricao]) => criar("option", { value: codigo, label: descricao })));
    avisos.replaceChildren(...modo.avisos());
    desenhar();
    if (comFoco) busca.focus();
  }

  function desenhar() {
    resultado.textContent = "";
    const consulta = busca.value.trim();
    if (!consulta) return;
    const encontrados = modo.buscar(consulta);
    if (encontrados.length === 0) {
      resultado.appendChild(montarCartao({}, [criar("p", { class: "field-hint", texto: "Nada encontrado nas tabelas para essa pesquisa." })]));
      return;
    }
    encontrados.slice(0, modo.limite).forEach((encontrado) => resultado.appendChild(modo.cartao(encontrado)));
    if (encontrados.length > modo.limite) {
      resultado.appendChild(criar("p", { class: "field-hint", texto: `Mostrando ${modo.limite} de ${encontrados.length} resultados. Refine a pesquisa para ver os demais.` }));
    }
  }
}

function modosDaBusca(dados, cartoes, avisoDaCorrelacao) {
  const situacaoDaTabela = (tabela, prefixo) => itensDaTabela(tabela)
    .flatMap((item) => [linhaDaSituacao(item, prefixo), criar("p", { class: "field-hint", texto: item.observacao })]);
  const avisoDoAnexo = () => criar("p", { class: "field-hint", texto: avisoDaCorrelacao });
  return [
    {
      rotulo: "Item da LC 116", dica: "Digite o item (ex.: 01.01 ou 0101) ou parte da descrição", limite: 20,
      opcoes: () => Object.entries(dados.itens), buscar: (consulta) => buscarItens(dados, consulta), cartao: cartoes.doItem,
      avisos: () => [avisoDoAnexo(), ...situacaoDaTabela("atividadesSN", "Coluna cAtvSN: ")]
    },
    {
      rotulo: "Código de operação (indOp)", dica: "Digite o indOp (ex.: 100301) ou parte da descrição da operação", limite: 10,
      opcoes: () => todosOsIndOp(dados).map(([codigo, info]) => [codigo, info.tipoOperacao]),
      buscar: (consulta) => buscarIndOp(dados, consulta), cartao: cartoes.doIndOp,
      avisos: () => [...situacaoDaTabela("indOp"), avisoDoAnexo()]
    },
    {
      rotulo: "CST e cClassTrib", dica: "Digite o CST (ex.: 200), o cClassTrib (ex.: 200028) ou parte da descrição", limite: 10,
      opcoes: () => Object.entries(dados.cst).map(([codigo, { nome }]) => [codigo, nome]),
      buscar: (consulta) => buscarCst(dados, consulta), cartao: cartoes.doCst,
      avisos: () => situacaoDaTabela("cClassTrib")
    }
  ];
}
