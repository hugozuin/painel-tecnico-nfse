import { mostrarAviso, pedirConfirmacao, registrarLog, criarPoolExecucao, mensagemDeErroInesperado } from "../shared.js";
import { criarSessaoRequisicoes } from "../plugnotas.js";
import { montarCartaoRequisicao, lerPedidoDaTela, travarRequisicao, rotuloAcao } from "./lote/entrada.js";
import { executarItemAItem, executarConjuntoEmPartes, dividirEmPartes } from "./lote/execucao.js";
import { montarCartaoRetorno, prepararTabela, registrarResultado, registrarConjunto, registrarNaoEnviados } from "./lote/retorno.js";

export { textoDoRetorno } from "./lote/retorno.js";

export function montar(container, rota, contexto) {
  const estado = {
    sessao: criarSessaoRequisicoes(),
    pool: criarPoolExecucao(contexto.concorrencia || 5),
    executando: false,
    desmontada: false,
    linhas: [],
    registros: []
  };

  const requisicao = montarCartaoRequisicao(rota, contexto);
  const retorno = montarCartaoRetorno(rota, estado, rotuloAcao(rota));
  container.appendChild(requisicao.cartao);
  container.appendChild(retorno.cartao);

  requisicao.botaoExecutar.addEventListener("click", () => executar());
  requisicao.botaoCancelar.addEventListener("click", () => {
    if (!estado.executando) return;
    estado.sessao.cancelar();
    registrarLog(`${rota.titulo}: cancelamento solicitado.`, "warn");
  });

  async function executar() {
    if (estado.executando) return;
    const pedido = lerPedidoDaTela(rota, contexto, requisicao);
    if (!pedido) return;
    const formulario = requisicao.entrada.tipo === "formulario";

    if (rota.confirmar) {
      const quantidade = formulario ? "" : ` Itens informados: ${pedido.itens.length}.${avisoDePartes(pedido.itens)}`;
      const confirmou = await pedirConfirmacao(rota.titulo, `${rota.confirmar}${quantidade}`);
      if (!confirmou || estado.desmontada) return;
    }

    estado.sessao.reiniciar();
    estado.registros = [];
    estado.linhas = [];
    estado.executando = true;
    travarRequisicao(requisicao, true);
    retorno.area.textContent = "";

    try {
      contexto.travarControles?.(true);
      const bases = contexto.bases(rota);
      const contextoDoLote = { ...contexto, bases: () => bases };
      registrarLog(`${rota.titulo}: iniciando com ${formulario ? "1 requisição" : `${pedido.itens.length} item(ns)`}.`);
      if (requisicao.entrada.tipo === "lote-conjunto") await executarLoteConjunto(pedido, contextoDoLote);
      else await executarLoteItemAItem(pedido, contextoDoLote);
      if (!estado.sessao.cancelada) mostrarAviso(`${rota.titulo} concluída.`, "success");
    } catch (erro) {
      registrarLog(`${rota.titulo}: ${mensagemDeErroInesperado(erro)}.`, "error");
      mostrarAviso(`${rota.titulo}: erro inesperado. Veja os logs.`, "error");
    } finally {
      estado.executando = false;
      travarRequisicao(requisicao, false);
      contexto.travarControles?.(false);
      retorno.botaoExportar.disabled = estado.registros.length === 0;
    }
  }

  async function executarLoteItemAItem({ itens, dados, credencial }, contextoDoLote) {
    const tabela = rota.resultado?.tipo === "tabela" ? prepararTabela(retorno.area, rota, estado, itens) : null;
    await executarItemAItem({
      rota, contexto: contextoDoLote, estado, itens, dados, credencial,
      aoResponder: (resultado) => registrarResultado({ rota, estado, area: retorno.area, tabela }, resultado),
      aoAvancar: (percentual) => { requisicao.barraProgresso.style.width = `${percentual}%`; }
    });
  }

  function avisoDePartes(itens) {
    const limite = rota.entrada?.limitePorRequisicao;
    const partes = dividirEmPartes(itens, limite).length;
    return partes > 1 ? ` Serão ${partes} requisições de até ${limite} itens.` : "";
  }

  async function executarLoteConjunto({ itens, dados, credencial }, contextoDoLote) {
    const destino = { rota, estado, area: retorno.area };
    await executarConjuntoEmPartes({
      rota, contexto: contextoDoLote, estado, itens, dados, credencial,
      aoAvancar: (percentual) => { requisicao.barraProgresso.style.width = `${percentual}%`; },
      aoResponder: ({ inicio, fim, total, partes, cancelada, ...resultado }) => {
        const rotulo = partes > 1 ? `Itens ${inicio} a ${fim} de ${total}` : `${total} item(ns) enviados`;
        if (cancelada) registrarNaoEnviados(destino, rotulo);
        else registrarConjunto(destino, rotulo, resultado);
      }
    });
  }

  return {
    emExecucao: () => estado.executando,
    desmontar() {
      estado.desmontada = true;
      if (estado.executando) estado.sessao.cancelar();
    }
  };
}
