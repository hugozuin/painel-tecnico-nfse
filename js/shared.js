import { registrarLog } from "./registro.js";

export { registrarLog, limparLogs, textoDosLogs } from "./registro.js";

export const elemento = (id) => document.getElementById(id);

export function criar(tag, atributos = {}, filhos = []) {
  const alvo = document.createElement(tag);
  Object.entries(atributos).forEach(([chave, valor]) => {
    if (valor === undefined || valor === null || valor === false) return;
    if (chave === "class") alvo.className = valor;
    else if (chave === "texto") alvo.textContent = valor;
    else if (chave === "dados") Object.entries(valor).forEach(([nome, conteudo]) => { alvo.dataset[nome] = conteudo; });
    else if (chave === "aoClicar") alvo.addEventListener("click", valor);
    else if (chave === "aoMudar") alvo.addEventListener("change", valor);
    else if (chave === "aoDigitar") alvo.addEventListener("input", valor);
    else alvo[chave] = valor;
  });
  (Array.isArray(filhos) ? filhos : [filhos]).forEach((filho) => {
    if (filho === null || filho === undefined || filho === false) return;
    alvo.appendChild(typeof filho === "string" ? document.createTextNode(filho) : filho);
  });
  return alvo;
}

const PREFIXO_ARMAZENAMENTO = "resolve-tools:";

export const CHAVES_ARMAZENAMENTO = {
  apiKey: `${PREFIXO_ARMAZENAMENTO}apiKey`,
  lembrarApiKey: `${PREFIXO_ARMAZENAMENTO}lembrarApiKey`,
  perfisSemCifra: `${PREFIXO_ARMAZENAMENTO}perfis`,
  perfisCifrados: `${PREFIXO_ARMAZENAMENTO}perfisCifrados`,
  perfilAtivo: `${PREFIXO_ARMAZENAMENTO}perfilAtivo`,
  idsResolve: `${PREFIXO_ARMAZENAMENTO}ids`,
  modoIdentificacao: `${PREFIXO_ARMAZENAMENTO}modo`,
  tentativas: `${PREFIXO_ARMAZENAMENTO}tentativas`,
  intervalo: `${PREFIXO_ARMAZENAMENTO}intervalo`,
  nacional: `${PREFIXO_ARMAZENAMENTO}nacional`,
  esperaEvento: `${PREFIXO_ARMAZENAMENTO}esperaEvento`,
  verificarAposResolve: `${PREFIXO_ARMAZENAMENTO}verificar`,
  verificacoes: `${PREFIXO_ARMAZENAMENTO}verificacoes`,
  intervaloVerificacao: `${PREFIXO_ARMAZENAMENTO}intervaloVerificacao`,
  ambienteNacional: `${PREFIXO_ARMAZENAMENTO}ambienteNacional`,
  variantes: `${PREFIXO_ARMAZENAMENTO}variantes`,
  leiaute: `${PREFIXO_ARMAZENAMENTO}leiaute`,
  usuario: `${PREFIXO_ARMAZENAMENTO}usuario`,
  tema: `${PREFIXO_ARMAZENAMENTO}tema`
};

export const chaveDaVariante = (idTela) => `${CHAVES_ARMAZENAMENTO.variantes}:${idTela}`;

const GUARDADOS_SO_NA_ABA = ["apiKey", "perfilAtivo", "idsResolve"].map((nome) => CHAVES_ARMAZENAMENTO[nome]);

export function levarDadosSensiveisParaAba() {
  const gravados = GUARDADOS_SO_NA_ABA.filter((chave) => localStorage.getItem(chave) !== null);
  gravados.forEach((chave) => {
    if (sessionStorage.getItem(chave) === null) sessionStorage.setItem(chave, localStorage.getItem(chave));
    localStorage.removeItem(chave);
  });
  localStorage.removeItem(CHAVES_ARMAZENAMENTO.lembrarApiKey);
  return gravados.length;
}

export const pausar = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function aguardarDigitacao(acao, espera = 300) {
  let temporizador = null;
  return (...argumentos) => {
    clearTimeout(temporizador);
    temporizador = setTimeout(() => acao(...argumentos), espera);
  };
}

export function normalizarBusca(texto) {
  return String(texto || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export const termosDaBusca = (consulta) => normalizarBusca(consulta).split(/\s+/).filter(Boolean);

export function separarIdentificadores(textoBruto) {
  const vistos = new Set();
  const lista = [];
  String(textoBruto || "").split(/[\s;,]+/).forEach((parte) => {
    const identificador = parte.trim();
    if (identificador && !vistos.has(identificador)) {
      vistos.add(identificador);
      lista.push(identificador);
    }
  });
  return lista;
}

export const AVISO_SEGMENTO_DE_PONTO = 'Os itens "." e ".." não são aceitos: no endereço da rota eles mudariam o caminho chamado.';

export function temSegmentoDePonto(valores) {
  return valores.some((valor) => valor === "." || valor === "..");
}

const SAIDA_DO_AVISO_MS = 300;

export function mostrarAviso(mensagem, tipo = "info", duracao = 4000) {
  const container = elemento("toastContainer");
  if (!container) return;
  const botaoFechar = criar("button", { type: "button", class: "toast-fechar", texto: "×" });
  botaoFechar.setAttribute("aria-label", "Fechar aviso");
  const aviso = criar("div", { class: `toast ${tipo}` }, [criar("span", { texto: mensagem }), botaoFechar]);
  const fechar = () => {
    aviso.classList.add("leaving");
    setTimeout(() => aviso.remove(), SAIDA_DO_AVISO_MS);
  };
  botaoFechar.addEventListener("click", fechar);
  container.appendChild(aviso);
  setTimeout(fechar, duracao);
}

let confirmacaoAberta = null;

function abrirConfirmacao(titulo, mensagem, focarCancelar) {
  return new Promise((resolve) => {
    const modal = elemento("confirmModal");
    const botaoOk = elemento("confirmOk");
    const botaoCancelar = elemento("confirmCancel");
    elemento("confirmTitle").textContent = titulo;
    elemento("confirmMessage").textContent = mensagem;
    modal.hidden = false;

    const encerrar = (resposta) => {
      modal.hidden = true;
      botaoOk.onclick = null;
      botaoCancelar.onclick = null;
      modal.onclick = null;
      document.removeEventListener("keydown", aoTeclar);
      resolve(resposta);
    };
    const aoTeclar = (evento) => { if (evento.key === "Escape") encerrar(false); };

    botaoOk.onclick = () => encerrar(true);
    botaoCancelar.onclick = () => encerrar(false);
    modal.onclick = (evento) => { if (evento.target === modal) encerrar(false); };
    document.addEventListener("keydown", aoTeclar);
    (focarCancelar ? botaoCancelar : botaoOk).focus();
  });
}

export async function pedirConfirmacao(titulo, mensagem, { focarCancelar = false } = {}) {
  while (confirmacaoAberta) await confirmacaoAberta;
  confirmacaoAberta = abrirConfirmacao(titulo, mensagem, focarCancelar);
  try {
    return await confirmacaoAberta;
  } finally {
    confirmacaoAberta = null;
  }
}

export function iniciarTema() {
  const botao = elemento("themeToggle");
  const aplicar = (tema) => {
    const escuro = tema === "dark";
    document.documentElement.dataset.theme = tema;
    botao.setAttribute("aria-pressed", String(escuro));
    elemento("iconeSol").toggleAttribute("hidden", escuro);
    elemento("iconeLua").toggleAttribute("hidden", !escuro);
  };
  aplicar(localStorage.getItem(CHAVES_ARMAZENAMENTO.tema) || document.documentElement.dataset.theme || "light");
  botao.addEventListener("click", () => {
    const proximo = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    aplicar(proximo);
    localStorage.setItem(CHAVES_ARMAZENAMENTO.tema, proximo);
  });
}

export const identificacao = {
  ler() {
    return localStorage.getItem(CHAVES_ARMAZENAMENTO.usuario) || "";
  },
  gravar(nome) {
    const limpo = String(nome || "").trim();
    if (limpo) localStorage.setItem(CHAVES_ARMAZENAMENTO.usuario, limpo);
    else localStorage.removeItem(CHAVES_ARMAZENAMENTO.usuario);
    atualizarRotuloUsuario();
    return limpo;
  },
  solicitar() {
    return new Promise((resolve) => {
      const modal = elemento("usuarioModal");
      const campo = elemento("usuarioInput");
      const botaoOk = elemento("usuarioOk");
      const botaoCancelar = elemento("usuarioCancel");
      campo.value = identificacao.ler();
      modal.hidden = false;
      campo.focus();

      const encerrar = (valor) => {
        modal.hidden = true;
        botaoOk.onclick = null;
        botaoCancelar.onclick = null;
        modal.onclick = null;
        campo.onkeydown = null;
        document.removeEventListener("keydown", aoTeclar);
        resolve(valor);
      };
      const confirmar = () => {
        const nome = campo.value.trim();
        if (!nome) {
          mostrarAviso("Informe um usuário para continuar.", "error");
          return;
        }
        identificacao.gravar(nome);
        encerrar(nome);
      };
      const aoTeclar = (evento) => { if (evento.key === "Escape") encerrar(""); };

      botaoOk.onclick = confirmar;
      botaoCancelar.onclick = () => encerrar("");
      campo.onkeydown = (evento) => { if (evento.key === "Enter") confirmar(); };
      modal.onclick = (evento) => { if (evento.target === modal) encerrar(""); };
      document.addEventListener("keydown", aoTeclar);
    });
  }
};

export function atualizarRotuloUsuario() {
  const rotulo = elemento("usuarioChipLabel");
  const nome = identificacao.ler();
  if (rotulo) rotulo.textContent = nome || "Identificar-se";
}

export const mensagemDeErroInesperado = (erro) => `Erro inesperado: ${erro?.message || erro}`;

function rodarTarefa(tarefa, aoFalhar, item, posicao) {
  return Promise.resolve()
    .then(() => tarefa(item, posicao))
    .catch((erro) => {
      if (!aoFalhar) throw erro;
      return aoFalhar(item, posicao, erro);
    })
    .catch((erro) => registrarLog(mensagemDeErroInesperado(erro), "error"));
}

export function criarPoolExecucao(limiteInicial = 5) {
  const controle = {
    limite: limiteInicial,
    limiteMaximo: limiteInicial,
    reduzir() {
      if (controle.limite > 1) {
        controle.limite -= 1;
        registrarLog(`Concorrência reduzida para ${controle.limite} requisição(ões) simultânea(s).`, "warn");
      }
    },
    restaurar() {
      if (controle.limite < controle.limiteMaximo) controle.limite = controle.limiteMaximo;
    },
    async executar(itens, tarefa, deveParar = () => false, aoFalhar) {
      let proximo = 0;
      let ativos = 0;
      return new Promise((resolve) => {
        const despachar = () => {
          if (deveParar()) {
            if (ativos === 0) resolve();
            return;
          }
          while (ativos < controle.limite && proximo < itens.length) {
            const posicao = proximo++;
            ativos++;
            rodarTarefa(tarefa, aoFalhar, itens[posicao], posicao).finally(() => {
              ativos--;
              despachar();
            });
          }
          if (ativos === 0 && proximo >= itens.length) resolve();
        };
        if (itens.length === 0) resolve();
        else despachar();
      });
    }
  };
  return controle;
}

export function baixarArquivo(conteudo, nomeArquivo, tipo) {
  const blob = conteudo instanceof Blob ? conteudo : new Blob([conteudo], { type: tipo });
  const endereco = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = endereco;
  link.download = nomeArquivo;
  link.click();
  URL.revokeObjectURL(endereco);
}

export function carimboDeTempo() {
  return new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-");
}

const INICIO_DE_FORMULA = /^[=+\-@\t\r＝＋－＠]/;

export function textoSeguroParaPlanilha(valor) {
  const texto = String(valor ?? "");
  if (typeof valor === "number" || !INICIO_DE_FORMULA.test(texto)) return texto;
  return `'${texto}`;
}

export function montarCsv(cabecalho, linhas) {
  const escapar = (valor) => `"${textoSeguroParaPlanilha(valor).replace(/"/g, '""')}"`;
  const conteudo = [cabecalho.map(escapar).join(";")];
  linhas.forEach((linha) => conteudo.push(linha.map(escapar).join(";")));
  return "\uFEFF" + conteudo.join("\n");
}

export async function copiarTexto(texto) {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = texto;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const copiou = document.execCommand("copy");
    area.remove();
    return copiou;
  }
}

export function lerArquivoTexto(arquivo) {
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => resolve(String(leitor.result || ""));
    leitor.onerror = () => reject(new Error("Falha ao ler o arquivo"));
    leitor.readAsText(arquivo, "UTF-8");
  });
}
