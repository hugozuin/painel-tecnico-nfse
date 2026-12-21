const { criarSessaoRequisicoes, consultarNota, normalizarNota } = await import("../js/plugnotas.js");
const { executarResolve, consultarEventos } = await import("../js/fluxo-resolve.js");
const { criarPoolExecucao } = await import("../js/shared.js");

let falhas = 0;
const conferir = (titulo, condicao, extra = "") => {
  if (condicao) console.log(`  ok   ${titulo}`);
  else { console.log(`  FALHA ${titulo} ${extra}`); falhas++; }
};

const resposta = (status, corpo, cabecalhos = {}) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: (nome) => cabecalhos[nome] ?? null },
  text: async () => (typeof corpo === "string" ? corpo : JSON.stringify(corpo))
});

console.log("\n== resolve com sucesso ==");
global.fetch = async () => resposta(200, { message: "Solicitacao de resolve recebida com sucesso" });
let saida = await executarResolve({ id: "A1", apiKey: "k", sessao: criarSessaoRequisicoes(), tentativas: 3, intervalo: 1 });
conferir("desfecho solicitado", saida.desfecho === "solicitado", JSON.stringify(saida));

console.log("\n== resolve já em execução, depois aceito ==");
let chamadas = 0;
global.fetch = async () => {
  chamadas++;
  return chamadas < 2
    ? resposta(400, { message: "O processo de resolve ja esta sendo executado para esse documento" })
    : resposta(200, { message: "ok" });
};
const { mock } = await import("node:test");
mock.timers.enable({ apis: ["setTimeout"] });
let terminado = null;
executarResolve({ id: "A2", apiKey: "k", sessao: criarSessaoRequisicoes(), tentativas: 3, intervalo: 1 }).then((resultado) => { terminado = resultado; });
const esperaAntesDaSegunda = [];
for (let passo = 0; passo < 20 && !terminado; passo++) {
  await new Promise((pronto) => setImmediate(pronto));
  if (chamadas === 1) esperaAntesDaSegunda.push(passo);
  mock.timers.tick(1000);
}
mock.timers.reset();
saida = terminado || { desfecho: "sem resposta no tempo simulado" };
conferir("aguarda e conclui como solicitado", saida.desfecho === "solicitado", JSON.stringify(saida));
conferir("consumiu duas chamadas", chamadas === 2, `chamadas=${chamadas}`);
conferir("esperou cerca de 10 s simulados antes da segunda chamada", esperaAntesDaSegunda.length >= 10 && esperaAntesDaSegunda.length <= 11, `${esperaAntesDaSegunda.length} s`);

console.log("\n== erro 400 definitivo ==");
global.fetch = async () => resposta(400, { message: "Falha ao buscar NFSE, o ID utilizado e invalido" });
saida = await executarResolve({ id: "A3", apiKey: "k", sessao: criarSessaoRequisicoes(), tentativas: 3, intervalo: 1 });
conferir("desfecho erro sem repetir", saida.desfecho === "erro" && saida.status === 400);

console.log("\n== 429 respeita Retry-After e reduz ritmo ==");
let tentativas429 = 0;
let reduziu = false;
global.fetch = async () => {
  tentativas429++;
  return tentativas429 === 1
    ? resposta(429, { message: "Too many requests" }, { "Retry-After": "0" })
    : resposta(200, { message: "ok" });
};
saida = await executarResolve({
  id: "A4", apiKey: "k", sessao: criarSessaoRequisicoes(), tentativas: 3, intervalo: 5000,
  aoReduzirRitmo: () => { reduziu = true; }
});
conferir("conclui após o 429", saida.desfecho === "solicitado");
conferir("avisou para reduzir concorrência", reduziu);

console.log("\n== cancelamento interrompe ==");
const sessao = criarSessaoRequisicoes();
global.fetch = async () => { sessao.cancelar(); return resposta(500, { message: "erro" }); };
saida = await executarResolve({ id: "A5", apiKey: "k", sessao, tentativas: 3, intervalo: 1 });
conferir("desfecho cancelado", saida.desfecho === "cancelado", JSON.stringify(saida));

console.log("\n== pausas que o cancelamento interrompe ==");
const { pausarAteCancelar } = await import("../js/plugnotas.js");
const sessaoDaPausa = criarSessaoRequisicoes();
let inicioDaPausa = performance.now();
await pausarAteCancelar(20, sessaoDaPausa);
conferir("sem cancelamento a pausa dura o tempo pedido e não deixa controlador para trás",
  performance.now() - inicioDaPausa >= 15 && sessaoDaPausa.controladores.size === 0, `${Math.round(performance.now() - inicioDaPausa)} ms`);
inicioDaPausa = performance.now();
setTimeout(() => sessaoDaPausa.cancelar(), 10);
await pausarAteCancelar(60000, sessaoDaPausa);
conferir("cancelar encerra uma pausa de 60 s na hora", performance.now() - inicioDaPausa < 1000, `${Math.round(performance.now() - inicioDaPausa)} ms`);
inicioDaPausa = performance.now();
await pausarAteCancelar(60000, sessaoDaPausa);
conferir("sessão já cancelada não pausa", performance.now() - inicioDaPausa < 50);
const sessaoDoResolveEmAndamento = criarSessaoRequisicoes();
global.fetch = async () => {
  setTimeout(() => sessaoDoResolveEmAndamento.cancelar(), 10);
  return resposta(400, { message: "O processo de resolve ja esta sendo executado para esse documento" });
};
inicioDaPausa = performance.now();
saida = await executarResolve({ id: "A6", apiKey: "k", sessao: sessaoDoResolveEmAndamento, tentativas: 3, intervalo: 1 });
conferir("cancelar durante a espera do resolve em andamento devolve cancelado na hora",
  saida.desfecho === "cancelado" && performance.now() - inicioDaPausa < 1000, `${saida.desfecho}, ${Math.round(performance.now() - inicioDaPausa)} ms`);

console.log("\n== caracterização das tentativas do resolve e dos eventos ==");
const { ouvirLogs: ouvirLogsDoRoteiro } = await import("../js/registro.js");
let eventosDoRoteiro = null;
ouvirLogsDoRoteiro({ aoRegistrar: ({ mensagem, nivel }) => eventosDoRoteiro?.push(`${Date.now()} log ${nivel} ${mensagem}`) });
const respostaDe = {
  ok: () => resposta(200, { message: "Solicitacao de resolve recebida" }),
  muitas: (retryAfter) => () => resposta(429, { message: "Too many requests" }, retryAfter ? { "Retry-After": retryAfter } : {}),
  indisponivel: (retryAfter) => () => resposta(503, { message: "Service Unavailable" }, retryAfter ? { "Retry-After": retryAfter } : {}),
  interno: () => resposta(500, { message: "Internal Server Error" }),
  rede: () => { throw new TypeError("Failed to fetch"); },
  emExecucao: () => resposta(400, { message: "O processo de resolve ja esta sendo executado para esse documento" }),
  emProcessamento: () => resposta(400, { message: "Evento de manifestacao em processamento" })
};
const esvaziarFila = async () => {
  for (let rodada = 0; rodada < 3; rodada++) await new Promise((pronto) => setImmediate(pronto));
};
async function gravarRoteiro({ executar, respostas, cancelarEm = Infinity }) {
  const eventos = [];
  const sessaoDoRoteiro = criarSessaoRequisicoes();
  let chamada = 0;
  global.fetch = async (url, opcoes) => {
    eventos.push(`${Date.now()} ${opcoes.method} ${url} ${opcoes.body ?? "sem corpo"}`);
    return respostas[Math.min(chamada++, respostas.length - 1)]();
  };
  mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  eventosDoRoteiro = eventos;
  let fim = null;
  executar(sessaoDoRoteiro, () => eventos.push(`${Date.now()} reduzir ritmo`)).then((resultado) => { fim = resultado; });
  for (let passo = 0; passo < 400; passo++) {
    await esvaziarFila();
    if (fim) break;
    if (Date.now() >= cancelarEm && !sessaoDoRoteiro.cancelada) { sessaoDoRoteiro.cancelar(); continue; }
    mock.timers.tick(1000);
  }
  eventos.push(fim
    ? `${Date.now()} fim ${fim.desfecho ?? fim.ok} ${fim.status ?? "-"} ${fim.mensagem}`
    : `${Date.now()} sem fim no tempo simulado`);
  eventosDoRoteiro = null;
  mock.timers.reset();
  return eventos;
}
const conferirRoteiro = (titulo, obtido, esperado) => {
  const divergencia = esperado.findIndex((linha, indice) => obtido[indice] !== linha);
  conferir(titulo, obtido.length === esperado.length && divergencia === -1,
    `\n    esperado: ${esperado[divergencia] ?? "(nada)"}\n    obtido:   ${obtido[divergencia === -1 ? esperado.length : divergencia] ?? "(nada)"}`);
};
const urlResolve = "https://api.plugnotas.com.br/nfse/resolve";
const urlEventos = "https://api.plugnotas.com.br/nfse/eventos";
const resolvePor = (id, extras = {}) => (sessaoDoRoteiro, aoReduzirRitmo) =>
  executarResolve({ id, apiKey: "k", sessao: sessaoDoRoteiro, tentativas: 3, intervalo: 1000, aoReduzirRitmo, ...extras });
const eventosPor = (id, extras = {}) => (sessaoDoRoteiro, aoReduzirRitmo) =>
  consultarEventos({ id, apiKey: "k", sessao: sessaoDoRoteiro, tentativas: 3, intervalo: 1000, aoReduzirRitmo, ...extras });

conferirRoteiro("resolve: 429 com Retry-After em segundos, 503 sem Retry-After e aceite",
  await gravarRoteiro({ executar: resolvePor("R1", { identificacao: "RPS-1" }), respostas: [respostaDe.muitas("2"), respostaDe.indisponivel(), respostaDe.ok] }),
  [
    `0 log info POST ${urlResolve}/R1 (tentativa 1/3)`,
    `0 POST ${urlResolve}/R1 {"identificacaoNota":"RPS-1"}`,
    "0 reduzir ritmo",
    "0 log warn ID R1: Too many requests. Nova tentativa em 2000ms.",
    `2000 log info POST ${urlResolve}/R1 (tentativa 2/3)`,
    `2000 POST ${urlResolve}/R1 {"identificacaoNota":"RPS-1"}`,
    "2000 log warn ID R1: Service Unavailable. Nova tentativa em 1000ms.",
    `3000 log info POST ${urlResolve}/R1 (tentativa 3/3)`,
    `3000 POST ${urlResolve}/R1 {"identificacaoNota":"RPS-1"}`,
    "3000 log success ID R1: resolve aceito pela API (HTTP 200).",
    "3000 fim solicitado 200 Solicitacao de resolve recebida"
  ]);

conferirRoteiro("resolve: falha de rede em todas as tentativas",
  await gravarRoteiro({ executar: resolvePor("R2"), respostas: [respostaDe.rede] }),
  [
    `0 log info POST ${urlResolve}/R2 (tentativa 1/3)`,
    `0 POST ${urlResolve}/R2 {}`,
    "0 log warn ID R2: Failed to fetch. Nova tentativa em 1000ms.",
    `1000 log info POST ${urlResolve}/R2 (tentativa 2/3)`,
    `1000 POST ${urlResolve}/R2 {}`,
    "1000 log warn ID R2: Failed to fetch. Nova tentativa em 1000ms.",
    `2000 log info POST ${urlResolve}/R2 (tentativa 3/3)`,
    `2000 POST ${urlResolve}/R2 {}`,
    "2000 log error ID R2: resolve falhou (sem resposta): Failed to fetch",
    "2000 fim erro - Failed to fetch"
  ]);

conferirRoteiro("resolve: 429 na última tentativa reduz o ritmo e encerra como erro",
  await gravarRoteiro({ executar: resolvePor("R3", { tentativas: 2 }), respostas: [respostaDe.muitas("1"), respostaDe.muitas()] }),
  [
    `0 log info POST ${urlResolve}/R3 (tentativa 1/2)`,
    `0 POST ${urlResolve}/R3 {}`,
    "0 reduzir ritmo",
    "0 log warn ID R3: Too many requests. Nova tentativa em 1000ms.",
    `1000 log info POST ${urlResolve}/R3 (tentativa 2/2)`,
    `1000 POST ${urlResolve}/R3 {}`,
    "1000 reduzir ritmo",
    "1000 log error ID R3: resolve falhou (429): Too many requests",
    "1000 fim erro 429 Too many requests"
  ]);

conferirRoteiro("resolve: sendo executado até o máximo de 12 verificações, sem consumir tentativa",
  await gravarRoteiro({ executar: resolvePor("R4"), respostas: [respostaDe.emExecucao] }),
  [
    ...Array.from({ length: 12 }, (_, verificacao) => [
      `${verificacao * 10000} log info POST ${urlResolve}/R4 (tentativa 1/3)`,
      `${verificacao * 10000} POST ${urlResolve}/R4 {}`,
      `${verificacao * 10000} log warn ID R4: resolve em andamento na API. Nova verificação em 10s (${verificacao + 1}/12).`
    ]).flat(),
    `120000 log info POST ${urlResolve}/R4 (tentativa 1/3)`,
    `120000 POST ${urlResolve}/R4 {}`,
    "120000 fim processando-api 400 Resolve ainda em processamento na API após a espera máxima"
  ]);

conferirRoteiro("resolve: sendo executado entre falhas temporárias devolve a tentativa",
  await gravarRoteiro({ executar: resolvePor("R5"), respostas: [respostaDe.indisponivel(), respostaDe.emExecucao, respostaDe.indisponivel(), respostaDe.ok] }),
  [
    `0 log info POST ${urlResolve}/R5 (tentativa 1/3)`,
    `0 POST ${urlResolve}/R5 {}`,
    "0 log warn ID R5: Service Unavailable. Nova tentativa em 1000ms.",
    `1000 log info POST ${urlResolve}/R5 (tentativa 2/3)`,
    `1000 POST ${urlResolve}/R5 {}`,
    "1000 log warn ID R5: resolve em andamento na API. Nova verificação em 10s (1/12).",
    `11000 log info POST ${urlResolve}/R5 (tentativa 2/3)`,
    `11000 POST ${urlResolve}/R5 {}`,
    "11000 log warn ID R5: Service Unavailable. Nova tentativa em 1000ms.",
    `12000 log info POST ${urlResolve}/R5 (tentativa 3/3)`,
    `12000 POST ${urlResolve}/R5 {}`,
    "12000 log success ID R5: resolve aceito pela API (HTTP 200).",
    "12000 fim solicitado 200 Solicitacao de resolve recebida"
  ]);

conferirRoteiro("resolve: cancelar no meio da pausa de nova tentativa encerra sem novo pedido",
  await gravarRoteiro({ executar: resolvePor("R6", { intervalo: 5000 }), respostas: [respostaDe.interno], cancelarEm: 2000 }),
  [
    `0 log info POST ${urlResolve}/R6 (tentativa 1/3)`,
    `0 POST ${urlResolve}/R6 {}`,
    "0 log warn ID R6: Internal Server Error. Nova tentativa em 5000ms.",
    "2000 fim cancelado - Processamento cancelado pelo usuário"
  ]);

conferirRoteiro("resolve: cancelar no meio da espera de sendo executado encerra sem novo pedido",
  await gravarRoteiro({ executar: resolvePor("R7"), respostas: [respostaDe.emExecucao], cancelarEm: 3000 }),
  [
    `0 log info POST ${urlResolve}/R7 (tentativa 1/3)`,
    `0 POST ${urlResolve}/R7 {}`,
    "0 log warn ID R7: resolve em andamento na API. Nova verificação em 10s (1/12).",
    "3000 fim cancelado - Processamento cancelado pelo usuário"
  ]);

conferirRoteiro("eventos: falha de rede, 429 com Retry-After sem reduzir o ritmo e em processamento como sucesso",
  await gravarRoteiro({ executar: eventosPor("E1"), respostas: [respostaDe.rede, respostaDe.muitas("3"), respostaDe.emProcessamento] }),
  [
    `0 log info POST ${urlEventos}/E1 (consulta de eventos, tentativa 1/3)`,
    `0 POST ${urlEventos}/E1 {"tipo":"consulta"}`,
    "0 log warn ID E1: falha temporária na consulta de eventos. Nova tentativa em 1000ms.",
    `1000 log info POST ${urlEventos}/E1 (consulta de eventos, tentativa 2/3)`,
    `1000 POST ${urlEventos}/E1 {"tipo":"consulta"}`,
    "1000 log warn ID E1: falha temporária na consulta de eventos. Nova tentativa em 3000ms.",
    `4000 log info POST ${urlEventos}/E1 (consulta de eventos, tentativa 3/3)`,
    `4000 POST ${urlEventos}/E1 {"tipo":"consulta"}`,
    "4000 log warn ID E1: evento em processamento no Nacional. Seguindo para a espera.",
    "4000 fim true - Evento de manifestacao em processamento"
  ]);

conferirRoteiro("eventos: 503 em todas as tentativas encerra como falha",
  await gravarRoteiro({ executar: eventosPor("E2"), respostas: [respostaDe.indisponivel()] }),
  [
    `0 log info POST ${urlEventos}/E2 (consulta de eventos, tentativa 1/3)`,
    `0 POST ${urlEventos}/E2 {"tipo":"consulta"}`,
    "0 log warn ID E2: falha temporária na consulta de eventos. Nova tentativa em 1000ms.",
    `1000 log info POST ${urlEventos}/E2 (consulta de eventos, tentativa 2/3)`,
    `1000 POST ${urlEventos}/E2 {"tipo":"consulta"}`,
    "1000 log warn ID E2: falha temporária na consulta de eventos. Nova tentativa em 1000ms.",
    `2000 log info POST ${urlEventos}/E2 (consulta de eventos, tentativa 3/3)`,
    `2000 POST ${urlEventos}/E2 {"tipo":"consulta"}`,
    "2000 log error ID E2: falha na consulta de eventos (503): Service Unavailable",
    "2000 fim false 503 Service Unavailable"
  ]);

conferirRoteiro("eventos: aceite na primeira tentativa",
  await gravarRoteiro({ executar: eventosPor("E3"), respostas: [respostaDe.ok] }),
  [
    `0 log info POST ${urlEventos}/E3 (consulta de eventos, tentativa 1/3)`,
    `0 POST ${urlEventos}/E3 {"tipo":"consulta"}`,
    "0 log success ID E3: evento consultado (HTTP 200).",
    "0 fim true - Solicitacao de resolve recebida"
  ]);

conferirRoteiro("eventos: cancelar no meio da pausa de nova tentativa encerra sem novo pedido",
  await gravarRoteiro({ executar: eventosPor("E4", { intervalo: 5000 }), respostas: [respostaDe.interno], cancelarEm: 1000 }),
  [
    `0 log info POST ${urlEventos}/E4 (consulta de eventos, tentativa 1/3)`,
    `0 POST ${urlEventos}/E4 {"tipo":"consulta"}`,
    "0 log warn ID E4: falha temporária na consulta de eventos. Nova tentativa em 5000ms.",
    "1000 fim false - Cancelado"
  ]);

console.log("\n== normalização da consulta ==");
const notaLista = normalizarNota([{ id: "abc", situacao: "concluido", numeroNfse: "123", codigoVerificacao: "XYZ" }]);
conferir("aceita lista e normaliza situação", notaLista.situacao === "CONCLUIDO" && notaLista.numero === "123");
const notaObjeto = normalizarNota({ situacao: "REJEITADO", mensagem: "erro na prefeitura" });
conferir("aceita objeto", notaObjeto.situacao === "REJEITADO" && notaObjeto.mensagem === "erro na prefeitura");
conferir("retorna nulo sem dados", normalizarNota(null) === null);

console.log("\n== consulta monta a URL certa ==");
let urlChamada = "";
global.fetch = async (url) => { urlChamada = url; return resposta(200, { situacao: "CONCLUIDO" }); };
await consultarNota({ identificador: "X1", apiKey: "k", sessao: criarSessaoRequisicoes() });
conferir("resumida usa /nfse/consultar", urlChamada.endsWith("/nfse/consultar/X1"), urlChamada);
await consultarNota({ identificador: "X1", apiKey: "k", sessao: criarSessaoRequisicoes(), tipo: "completa" });
conferir("completa usa /nfse/{id}", urlChamada.endsWith("/nfse/X1"), urlChamada);
await consultarNota({ identificador: "INT1", apiKey: "k", sessao: criarSessaoRequisicoes(), cnpj: "29062609000177" });
conferir("por integração usa id e cnpj", urlChamada.endsWith("/nfse/consultar/INT1/29062609000177"), urlChamada);

console.log("\n== pool respeita o limite e a redução ==");
const pool = criarPoolExecucao(5);
let simultaneos = 0;
let pico = 0;
await pool.executar(Array.from({ length: 30 }, (_, i) => i), async () => {
  simultaneos++;
  pico = Math.max(pico, simultaneos);
  await new Promise((r) => setTimeout(r, 5));
  simultaneos--;
});
conferir("nunca passa de 5 simultâneos", pico <= 5, `pico=${pico}`);
pool.reduzir();
conferir("reduz para 4", pool.limite === 4);
pool.restaurar();
conferir("restaura para 5", pool.limite === 5);

const poolVazio = criarPoolExecucao(3);
await poolVazio.executar([], async () => {});
conferir("lista vazia encerra sem travar", true);

console.log("\n== pool com tarefa que falha ==");
const { textoDosLogs: textoDosLogsDoPool } = await import("../js/registro.js");
const rejeicoesSoltas = [];
const anotarRejeicao = (motivo) => rejeicoesSoltas.push(motivo);
process.on("unhandledRejection", anotarRejeicao);
const terminaAte = (promessa) => Promise.race([
  promessa.then(() => true, () => false),
  new Promise((pronto) => setTimeout(() => pronto(false), 1000))
]);
const executadas = [];
const falhasAvisadas = [];
const resolveuComFalha = await terminaAte(criarPoolExecucao(2).executar(["A", "B", "C", "D"], (item) => {
  if (item === "B") throw new Error("falha síncrona");
  executadas.push(item);
  if (item === "A") return Promise.reject(new Error("falha rejeitada"));
  return new Promise((pronto) => setTimeout(pronto, 5));
}, () => false, (item, posicao, erro) => falhasAvisadas.push(`${item}:${posicao}:${erro.message}`)));
conferir("executar resolve mesmo com tarefa que rejeita e tarefa que lança", resolveuComFalha);
conferir("aoFalhar recebe item, posição e erro de cada falha",
  JSON.stringify(falhasAvisadas.sort()) === '["A:0:falha rejeitada","B:1:falha síncrona"]', JSON.stringify(falhasAvisadas));
conferir("os demais itens são executados", JSON.stringify(executadas) === '["A","C","D"]', JSON.stringify(executadas));
const resolveuComAvisoQueFalha = await terminaAte(criarPoolExecucao(2).executar(["E", "F"], (item) => {
  if (item === "E") throw new Error("falha do item E");
}, () => false, () => { throw new Error("falha no aviso"); }));
const resolveuSemAviso = await terminaAte(criarPoolExecucao(2).executar(["G"], () => Promise.reject(new Error("falha sem aviso"))));
conferir("aoFalhar que lança e falha sem aoFalhar não impedem o fim",
  resolveuComAvisoQueFalha && resolveuSemAviso);
conferir("as duas viram erro no log da sessão",
  textoDosLogsDoPool().includes("Erro inesperado: falha no aviso") && textoDosLogsDoPool().includes("Erro inesperado: falha sem aviso"));
await new Promise((pronto) => setTimeout(pronto, 20));
conferir("nenhuma rejeição fica sem tratamento", rejeicoesSoltas.length === 0, rejeicoesSoltas.map(String).join(", "));
process.off("unhandledRejection", anotarRejeicao);

console.log("\n== registro da sessão sem DOM ==");
const { registrarLog, limparLogs, textoDosLogs, ouvirLogs } = await import("../js/registro.js");
const { registrarLog: registrarPeloShared, limparLogs: limparPeloShared, textoDosLogs: textoPeloShared } = await import("../js/shared.js");
conferir("shared.js reexporta o registro da sessão",
  registrarPeloShared === registrarLog && limparPeloShared === limparLogs && textoPeloShared === textoDosLogs);
limparLogs();
registrarLog("primeiro registro");
registrarLog("segundo registro", "warn");
const entregues = [];
let limpezas = 0;
ouvirLogs({ aoRegistrar: (registro, total) => entregues.push({ ...registro, total }), aoLimpar: () => { limpezas++; } });
conferir("ao assinar, recebe o histórico já existente com o total de cada momento",
  entregues.map(({ mensagem, nivel, total }) => `${mensagem}|${nivel}|${total}`).join(",") === "primeiro registro|info|1,segundo registro|warn|2",
  JSON.stringify(entregues));
registrarLog("terceiro registro", "error");
conferir("registro novo chega ao ouvinte com o total atualizado", entregues.length === 3 && entregues[2].total === 3 && entregues[2].nivel === "error");
conferir("horário pelo relógio pt-BR", entregues.every(({ horario }) => /^\d{2}:\d{2}:\d{2}$/.test(horario)), entregues[0].horario);
conferir("texto dos logs no formato [horário] mensagem, uma linha por registro",
  textoDosLogs() === entregues.map(({ horario, mensagem }) => `[${horario}] ${mensagem}`).join("\n"), textoDosLogs());
limparLogs();
conferir("limpar esvazia o histórico e avisa o ouvinte", textoDosLogs() === "" && limpezas === 1);

console.log("\n== dados pessoais das mensagens da API mascarados no log ==");
const { mascararDadosPessoais } = await import("../js/registro.js");
const cpfDeExemplo = "123.456.789-09";
const cpfSemPontuacao = "12345678909";
const emailDeExemplo = "pessoa.teste@exemplo.com.br";
const textoMascarado = mascararDadosPessoais(`CPF ${cpfDeExemplo}, ${cpfSemPontuacao} (${cpfSemPontuacao}) e ${emailDeExemplo}.`);
conferir("CPF com e sem pontuação e e-mail mascarados, com o domínio e o que vem em volta mantidos",
  textoMascarado === "CPF ***.456.789-**, ***.456.789-** (***.456.789-**) e p***@exemplo.com.br.", textoMascarado);
const semDadoPessoal = [
  "CNPJ 12.345.678/0001-95 e 12345678000195",
  `chave ${"3".repeat(50)}, id ${"0123456789ab".repeat(2)}, valor 123.456.789,00 e protocolo 1234567890`,
  "Falha ao buscar NFSE, o ID utilizado e invalido",
  ""
];
conferir("CNPJ, chave de acesso, ID, valor e texto sem dado pessoal saem como estão",
  semDadoPessoal.every((texto) => mascararDadosPessoais(texto) === texto), semDadoPessoal.map(mascararDadosPessoais).join(" | "));
const idComOnzeDigitos = `5f1a2b3c4d5e${"66778899001"}a`;
const uuidComOnzeDigitos = ["8f14e45f", "ceea", "467a", "9b7d", `${cpfSemPontuacao}a`].join("-");
conferir("ID e UUID com 11 dígitos seguidos entre letras saem inteiros",
  [idComOnzeDigitos, uuidComOnzeDigitos].every((id) => mascararDadosPessoais(`nota ${id} recusada`) === `nota ${id} recusada`),
  mascararDadosPessoais(`${idComOnzeDigitos} ${uuidComOnzeDigitos}`));
conferir("CPF colado ao rótulo ou entre aspas continua mascarado",
  mascararDadosPessoais(`CPF${cpfSemPontuacao} CPF${cpfDeExemplo} "${cpfSemPontuacao}"`) === 'CPF***.456.789-** CPF***.456.789-** "***.456.789-**"',
  mascararDadosPessoais(`CPF${cpfSemPontuacao} CPF${cpfDeExemplo} "${cpfSemPontuacao}"`));
conferir("e-mails em sequência saem todos mascarados",
  mascararDadosPessoais(`${emailDeExemplo},${emailDeExemplo};<${emailDeExemplo}>`) === "p***@exemplo.com.br,p***@exemplo.com.br;<p***@exemplo.com.br>");
const trechoSemArroba = "a".repeat(60000);
const inicioDaMascara = performance.now();
const trechoMascarado = mascararDadosPessoais(trechoSemArroba);
const duracaoDaMascara = performance.now() - inicioDaMascara;
conferir("trecho longo sem espaço nem arroba não trava a máscara", trechoMascarado === trechoSemArroba && duracaoDaMascara < 500, `${Math.round(duracaoDaMascara)} ms`);
conferir("valor que não é texto vira texto, como na linha do log", mascararDadosPessoais(undefined) === "undefined" && mascararDadosPessoais(null) === "null");

limparLogs();
global.fetch = async () => resposta(400, { message: `Tomador com CPF ${cpfDeExemplo} e e-mail ${emailDeExemplo} invalidos` });
saida = await executarResolve({ id: "P1", apiKey: "k", sessao: criarSessaoRequisicoes(), tentativas: 1, intervalo: 1 });
conferir("resolve recusado: o log mascara CPF e e-mail da mensagem da API, e a tela recebe a mensagem inteira",
  textoDosLogs().includes("ID P1: resolve falhou (400): Tomador com CPF ***.456.789-** e e-mail p***@exemplo.com.br invalidos")
    && !textoDosLogs().includes(cpfDeExemplo) && !textoDosLogs().includes(emailDeExemplo)
    && saida.mensagem.includes(cpfDeExemplo) && saida.mensagem.includes(emailDeExemplo), textoDosLogs());

limparLogs();
let chamadasComDadoPessoal = 0;
global.fetch = async () => (++chamadasComDadoPessoal === 1
  ? resposta(503, { message: `Falha ao avisar ${emailDeExemplo}` })
  : resposta(200, { message: "ok" }));
saida = await executarResolve({ id: "P2", apiKey: "k", sessao: criarSessaoRequisicoes(), tentativas: 2, intervalo: 1 });
conferir("falha temporária: o log da nova tentativa mascara o e-mail",
  saida.desfecho === "solicitado" && textoDosLogs().includes("ID P2: Falha ao avisar p***@exemplo.com.br. Nova tentativa em 1ms.")
    && !textoDosLogs().includes(emailDeExemplo), textoDosLogs());

limparLogs();
global.fetch = async () => resposta(400, `Documento do CPF ${cpfSemPontuacao} nao encontrado`);
const eventosComDadoPessoal = await consultarEventos({ id: "P3", apiKey: "k", sessao: criarSessaoRequisicoes(), tentativas: 1, intervalo: 1 });
conferir("consulta de eventos recusada, com corpo em texto: o log mascara o CPF e o retorno mantém a mensagem",
  textoDosLogs().includes("ID P3: falha na consulta de eventos (400): Documento do CPF ***.456.789-** nao encontrado")
    && !textoDosLogs().includes(cpfSemPontuacao) && eventosComDadoPessoal.mensagem.includes(cpfSemPontuacao), textoDosLogs());
limparLogs();

console.log(falhas === 0 ? "\nTodos os testes de fluxo passaram." : `\n${falhas} teste(s) falharam.`);
process.exit(falhas === 0 ? 0 : 1);
