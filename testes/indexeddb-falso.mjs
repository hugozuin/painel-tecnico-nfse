const proximaVolta = () => new Promise((pronto) => setImmediate(pronto));

const criarPedido = () => ({ result: undefined, error: null, onsuccess: null, onerror: null, onupgradeneeded: null });

function concluirPedido(pedido, resultado) {
  pedido.result = resultado;
  pedido.onsuccess?.({ target: pedido });
}

function recusarPedido(pedido, erro) {
  pedido.error = erro;
  pedido.onerror?.({ target: pedido });
}

export function criarIndexedDbFalso() {
  const bancos = new Map();
  const transacoes = [];
  let motivoDaRecusa = "";

  function abrirTransacao(banco, nomeDaLoja, modo, opcoes = {}) {
    if (!banco.lojas.has(nomeDaLoja)) throw new DOMException("loja não encontrada", "NotFoundError");
    transacoes.push({ modo, durabilidade: opcoes.durability });
    const transacao = { error: null, oncomplete: null, onabort: null };
    const pendentes = [];
    let registros;
    const pedir = (acao) => {
      const pedido = criarPedido();
      pendentes.push({ pedido, acao });
      return pedido;
    };
    transacao.objectStore = () => ({
      get: (id) => pedir(() => structuredClone(registros.get(id))),
      put: (valor, id) => {
        if (modo !== "readwrite") throw new DOMException("transação só de leitura", "ReadOnlyError");
        const copia = structuredClone(valor);
        return pedir(() => {
          registros.set(id, copia);
          return id;
        });
      }
    });
    banco.fila = banco.fila.then(async () => {
      await proximaVolta();
      registros = new Map(banco.lojas.get(nomeDaLoja));
      while (pendentes.length > 0) {
        const { pedido, acao } = pendentes.shift();
        try {
          concluirPedido(pedido, acao());
        } catch (erro) {
          transacao.error = new DOMException(erro.message, "AbortError");
          transacao.onabort?.();
          return;
        }
        await proximaVolta();
      }
      banco.lojas.set(nomeDaLoja, registros);
      transacao.oncomplete?.();
    });
    return transacao;
  }

  function conectar(banco) {
    banco.conexoes++;
    let aberta = true;
    return {
      createObjectStore: (nome) => banco.lojas.set(nome, new Map()),
      transaction: (nomeDaLoja, modo, opcoes) => {
        if (!aberta) throw new DOMException("conexão fechada", "InvalidStateError");
        return abrirTransacao(banco, nomeDaLoja, modo, opcoes);
      },
      close: () => {
        if (aberta) banco.conexoes--;
        aberta = false;
      }
    };
  }

  function comPedido(acao) {
    const pedido = criarPedido();
    proximaVolta().then(() => (motivoDaRecusa ? recusarPedido(pedido, new DOMException(motivoDaRecusa, "UnknownError")) : acao(pedido)));
    return pedido;
  }

  const indexedDB = {
    open: (nome) => comPedido((pedido) => {
      const novo = !bancos.has(nome);
      if (novo) bancos.set(nome, { lojas: new Map(), fila: Promise.resolve(), conexoes: 0 });
      pedido.result = conectar(bancos.get(nome));
      if (novo) pedido.onupgradeneeded?.({ target: pedido });
      concluirPedido(pedido, pedido.result);
    }),
    deleteDatabase: (nome) => comPedido(async (pedido) => {
      while (bancos.get(nome)?.conexoes > 0) await proximaVolta();
      bancos.delete(nome);
      concluirPedido(pedido, undefined);
    })
  };

  return {
    indexedDB,
    transacoes,
    recusar: (motivo) => { motivoDaRecusa = motivo; },
    nomesDosBancos: () => [...bancos.keys()],
    conexoesAbertas: () => [...bancos.values()].reduce((total, { conexoes }) => total + conexoes, 0),
    valores: () => [...bancos.values()].flatMap(({ lojas }) => [...lojas.values()].flatMap((registros) => [...registros.values()])),
    apagarTudo: () => bancos.clear(),
    gravar: (nome, nomeDaLoja, id, valor) => bancos.get(nome).lojas.get(nomeDaLoja).set(id, valor)
  };
}
