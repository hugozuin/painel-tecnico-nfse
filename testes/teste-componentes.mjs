import { JSDOM } from "jsdom";

const dom = new JSDOM("<!DOCTYPE html><body></body>");
global.window = dom.window;
global.document = dom.window.document;

const { montarCartao, montarInterruptor } = await import("../js/componentes.js");
const { conteudoDoPopup, secaoDoPopup, fonteDoPopup } = await import("../js/info.js");
const { rotuloAcao } = await import("../js/telas/lote/entrada.js");
const { montarEndereco, prepararPedido, executarItemAItem, executarConjunto, executarConjuntoEmPartes } = await import("../js/telas/lote/execucao.js");
const { criarSessaoRequisicoes } = await import("../js/plugnotas.js");
const { criarPoolExecucao } = await import("../js/shared.js");
const { textoDosLogs } = await import("../js/registro.js");
const { textoDoRetorno } = await import("../js/telas/lote/retorno.js");
const { aplicarMascara, mascaraCompleta, mascaraValida, exemploDaMascara, ligarMascara } = await import("../js/mascaras.js");
const { readFileSync } = await import("node:fs");
const { mock } = await import("node:test");

let falhas = 0;
const conferir = (titulo, condicao, extra = "") => {
  if (condicao) console.log(`  ok   ${titulo}`);
  else { console.log(`  FALHA ${titulo} ${extra}`); falhas++; }
};
const estrutura = (no) => [...no.children].map((filho) => `${filho.tagName.toLowerCase()}${filho.className ? `.${filho.className.replaceAll(" ", ".")}` : ""}`).join(" ");

console.log("\n== componentes: cartão ==");
const botao = document.createElement("button");
const cartao = montarCartao({ titulo: "Resultados", passo: "2", classe: "card-credencial", oculto: true, cabecalho: [botao] }, ["corpo"]);
conferir("cartão é section.card com a classe extra", cartao.tagName === "SECTION" && cartao.className === "card card-credencial");
conferir("cartão oculto usa o atributo hidden", cartao.hidden === true);
conferir("cabeçalho com passo, título e itens extras na ordem", estrutura(cartao.querySelector(".card-header")) === "span.card-step h2 button" && cartao.querySelector("h2").textContent === "Resultados");
conferir("corpo recebe o conteúdo", cartao.querySelector(".card-body").textContent === "corpo");
const semTitulo = montarCartao({}, ["só corpo"]);
conferir("sem título não monta cabeçalho", estrutura(semTitulo) === "div.card-body" && semTitulo.className === "card" && !semTitulo.hidden);
const tituloComNos = montarCartao({ titulo: [document.createElement("code"), " texto"] }, []);
conferir("título aceita nós", tituloComNos.querySelector("h2").innerHTML === "<code></code> texto");

console.log("\n== máscaras dos campos ==");
conferir("código de tributação formatado enquanto digita", aplicarMascara("060401002", "99.99.99.999") === "06.04.01.002");
conferir("valor parcial não ganha separador sobrando", aplicarMascara("0604", "99.99.99.999") === "06.04" && aplicarMascara("06", "99.99.99.999") === "06");
conferir("valor colado com pontos e espaços é refeito", aplicarMascara(" 06.04.01.002 ", "99.99.99.999") === "06.04.01.002");
conferir("dígitos além da máscara são descartados", aplicarMascara("0604010029", "99.99.99.999") === "06.04.01.002");
conferir("letras são descartadas", aplicarMascara("06a04", "99.99.99.999") === "06.04");
conferir("CPF e CNPJ escolhem a máscara pelo tamanho",
  aplicarMascara("12345678901", "cpfCnpj") === "123.456.789-01" && aplicarMascara("12345678000195", "cpfCnpj") === "12.345.678/0001-95");
conferir("CNPJ formatado", aplicarMascara("12345678000195", "cnpj") === "12.345.678/0001-95");
conferir("código IBGE só com dígitos, até 7", aplicarMascara("3504107-9", "9999999") === "3504107");
conferir("completo só com todos os dígitos", mascaraCompleta("06.04.01.002", "99.99.99.999") && !mascaraCompleta("06.04.01", "99.99.99.999"));
conferir("CPF ou CNPJ completo aceita 11 ou 14 dígitos",
  mascaraCompleta("123.456.789-01", "cpfCnpj") && mascaraCompleta("12345678000195", "cpfCnpj") && !mascaraCompleta("1234567890123", "cpfCnpj"));
conferir("exemplo da máscara é neutro", exemploDaMascara("99.99.99.999") === "00.00.00.000" && exemploDaMascara("cnpj") === "00.000.000/0000-00");
conferir("controle: máscara inválida é reconhecida", !mascaraValida("AA.99") && !mascaraValida("") && mascaraValida("cpfCnpj") && mascaraValida("99.99.99.999"));
const camposComMascara = ["rotas", "rotas-nacional"]
  .flatMap((nome) => JSON.parse(readFileSync(new URL(`../definicoes/${nome}.json`, import.meta.url), "utf8")).rotas)
  .flatMap((rota) => rota.campos || []).filter((campo) => "mascara" in campo);
conferir("toda máscara do catálogo é válida", camposComMascara.length >= 5 && camposComMascara.every((campo) => mascaraValida(campo.mascara)),
  camposComMascara.map((campo) => campo.mascara).join(", "));
const campoMascarado = document.createElement("input");
ligarMascara(campoMascarado, "99.99.99.999");
campoMascarado.value = "06.0401002";
campoMascarado.setSelectionRange(5, 5);
campoMascarado.dispatchEvent(new dom.window.Event("input"));
conferir("campo ligado formata e limita o tamanho", campoMascarado.value === "06.04.01.002" && campoMascarado.maxLength === 12 && campoMascarado.inputMode === "numeric");
conferir("cursor fica depois do mesmo dígito", campoMascarado.selectionStart === 5, String(campoMascarado.selectionStart));

console.log("\n== componentes: interruptor ==");
const alternador = document.createElement("input");
alternador.type = "checkbox";
const interruptor = montarInterruptor(alternador, "Consulta completa", "Traz o documento inteiro.");
conferir("interruptor é label.switch-row com a mesma árvore das telas", interruptor.tagName === "LABEL" && interruptor.className === "switch-row"
  && estrutura(interruptor) === "span.switch span.switch-text" && estrutura(interruptor.querySelector(".switch")) === "input span.switch-slider");
conferir("texto do interruptor vira strong e small", interruptor.querySelector("strong").textContent === "Consulta completa" && interruptor.querySelector("small").textContent === "Traz o documento inteiro.");
const explicacaoViva = document.createElement("small");
conferir("explicação em nó é usada como está", montarInterruptor(alternador, "x", explicacaoViva).querySelector(".switch-text").lastChild === explicacaoViva);

console.log("\n== componentes: popup ==");
const popup = conteudoDoPopup("Título", [...secaoDoPopup("Descrição", "Texto do anexo"), fonteDoPopup("anexo VI")]);
conferir("popup começa pelo título", popup.firstChild.className === "popup-titulo" && popup.firstChild.textContent === "Título");
conferir("seção do popup é h4 mais parágrafo", estrutura(popup) === "p.popup-titulo h4 p.popup-texto p.popup-fonte" && popup.querySelector(".popup-texto").textContent === "Texto do anexo");
conferir("fonte do popup cita a origem", popup.querySelector(".popup-fonte").textContent === "Fonte: anexo VI");

console.log("\n== lote: entrada e execução ==");
conferir("rótulo da ação por tipo de rota",
  rotuloAcao({ resultado: { tipo: "arquivo" } }) === "Baixar arquivos" && rotuloAcao({ metodo: "GET" }) === "Consultar" && rotuloAcao({}) === "Consultar" && rotuloAcao({ metodo: "POST" }) === "Executar");
const enderecoDeTeste = "https://api.exemplo.invalid";
const dadosVazios = { caminho: {}, corpo: {}, consulta: {} };
conferir("item vai codificado no caminho", montarEndereco({ caminho: "/nfse/{item}" }, enderecoDeTeste, "a b/c", dadosVazios).url === "https://api.exemplo.invalid/nfse/a%20b%2Fc");
conferir("campo de caminho substitui a marcação", montarEndereco({ caminho: "/nfse/consultar/{item}/{cnpj}" }, enderecoDeTeste, "INT1", { ...dadosVazios, caminho: { cnpj: "12345678000195" } }).url
  === "https://api.exemplo.invalid/nfse/consultar/INT1/12345678000195");
conferir("parametroItem e campos de consulta vão na URL", montarEndereco({ caminho: "/nfse/consultar/periodo", parametroItem: "consulta.cpfCnpj" }, enderecoDeTeste, "12345678000195", { ...dadosVazios, consulta: { dataInicial: "2026-01-01" } }).url
  === "https://api.exemplo.invalid/nfse/consultar/periodo?dataInicial=2026-01-01&cpfCnpj=12345678000195");
const rotaSemPrefixo = { caminho: "/dps/{item}", entrada: { removerPrefixo: "DPS" } };
conferir("prefixo declarado na entrada sai do endereço, e item sem ele segue igual",
  ["DPS35041072", "35041072", "35DPS"].map((item) => montarEndereco(rotaSemPrefixo, enderecoDeTeste, item, dadosVazios).url.split("/dps/")[1]).join() === "35041072,35041072,35DPS");
conferir("GET sai sem corpo", montarEndereco({ caminho: "/x", metodo: "GET" }, enderecoDeTeste, "", { ...dadosVazios, corpo: { a: 1 } }).corpo === undefined);
conferir("POST sem campos de corpo sai sem corpo", montarEndereco({ caminho: "/x", metodo: "POST" }, enderecoDeTeste, "", dadosVazios).corpo === undefined);
conferir("POST com campos leva o corpo", JSON.stringify(montarEndereco({ caminho: "/x", metodo: "POST" }, enderecoDeTeste, "", { ...dadosVazios, corpo: { reenvio: true } }).corpo) === '{"reenvio":true}');
conferir("pedido padrão usa método da rota", JSON.stringify(prepararPedido({ metodo: "POST" }, {}, { url: "u", corpo: { a: 1 } })) === '{"url":"u","metodo":"POST","corpo":{"a":1}}');
conferir("contexto pode trocar o pedido (repasse do Nacional)", prepararPedido({}, { prepararPedido: (alvo) => ({ url: `api/proxy?url=${alvo.url}` }) }, { url: "x" }).url === "api/proxy?url=x");

console.log("\n== lote: execução com a API simulada ==");
const pedidos = [];
let aoPedir = () => {};
global.fetch = async (url, opcoes = {}) => {
  pedidos.push({ url: String(url), metodo: opcoes.method, corpo: opcoes.body ? JSON.parse(opcoes.body) : undefined });
  aoPedir();
  return { ok: true, status: 200, headers: { get: () => "application/json" }, text: async () => '{"ok":true}' };
};
const contextoPlugNotas = { bases: () => [{ endereco: "https://api.plugnotas.com.br" }] };
const estadoNovo = () => ({ pool: criarPoolExecucao(2), sessao: criarSessaoRequisicoes(), registros: [] });
const respostas = [];
const progresso = [];
await executarItemAItem({
  rota: { caminho: "/nfse/consultar/{item}", metodo: "GET" }, contexto: contextoPlugNotas, estado: estadoNovo(),
  itens: ["A", "B", "C"], dados: dadosVazios, credencial: "chave",
  aoResponder: (registro) => respostas.push(registro), aoAvancar: (percentual) => progresso.push(percentual)
});
conferir("uma chamada e uma resposta por item, com a URL de destino",
  pedidos.length === 3 && respostas.length === 3 && respostas.every(({ item, resposta: { ok, consultas } }) => ok && consultas.length === 1 && consultas[0].destino.endsWith(`/nfse/consultar/${item}`)));
conferir("progresso termina em 100%", progresso.at(-1) === 100 && progresso.length === 3, progresso.join());
pedidos.length = 0;
const estadoCancelado = estadoNovo();
aoPedir = () => estadoCancelado.sessao.cancelar();
await executarItemAItem({
  rota: { caminho: "/nfse/xml/{item}", metodo: "GET" }, contexto: contextoPlugNotas, estado: estadoCancelado,
  itens: ["A", "B", "C", "D", "E"], dados: dadosVazios, credencial: "chave", aoResponder: () => {}, aoAvancar: () => {}
});
conferir("cancelamento não despacha novos itens", pedidos.length <= 2, `${pedidos.length} chamadas`);
const estadoComFalhaNoRetorno = estadoNovo();
const progressoComFalha = [];
await executarItemAItem({
  rota: { titulo: "Eventos", caminho: "/nfse/eventos/{item}", metodo: "POST" }, contexto: contextoPlugNotas, estado: estadoComFalhaNoRetorno,
  itens: ["A", "B"], dados: dadosVazios, credencial: "chave", aoAvancar: (percentual) => progressoComFalha.push(percentual),
  aoResponder: ({ item, resposta }) => {
    estadoComFalhaNoRetorno.registros.push({ item, status: resposta.status });
    if (item === "A") throw new Error("falha ao montar o bloco");
  }
});
conferir("item já registrado antes da exceção não entra de novo no retorno",
  estadoComFalhaNoRetorno.registros.filter((registro) => registro.item === "A").length === 1 && estadoComFalhaNoRetorno.registros.length === 2,
  JSON.stringify(estadoComFalhaNoRetorno.registros));
conferir("item já registrado antes da exceção conta no progresso", progressoComFalha.at(-1) === 100, progressoComFalha.join());
await executarItemAItem({
  rota: { titulo: "Teste do webhook", caminho: "/webhook/verify", metodo: "POST" }, contexto: contextoPlugNotas, estado: estadoNovo(),
  itens: [""], dados: dadosVazios, credencial: "chave", aoAvancar: () => {},
  aoResponder: ({ resposta }) => { if (resposta.ok) throw new Error("falha no formulário"); }
});
conferir("formulário com exceção registra o log sem identificador vazio",
  textoDosLogs().includes("Teste do webhook: Erro inesperado: falha no formulário.") && !textoDosLogs().includes("Teste do webhook: : "),
  textoDosLogs());
aoPedir = () => {};
pedidos.length = 0;
const conjunto = await executarConjunto({
  rota: { caminho: "/nfse/sincronizar", metodo: "POST" }, contexto: contextoPlugNotas, estado: estadoNovo(),
  itens: ["S1", "S2"], dados: dadosVazios, credencial: "chave"
});
conferir("conjunto faz uma chamada com a lista no corpo", pedidos.length === 1 && pedidos[0].metodo === "POST"
  && JSON.stringify(pedidos[0].corpo) === '["S1","S2"]' && conjunto.destino === "https://api.plugnotas.com.br/nfse/sincronizar" && conjunto.resposta.ok);

console.log("\n== lote: segundo ambiente só quando o primeiro não encontra ==");
const doisAmbientes = { bases: () => [{ rotulo: "Ambiente 1", endereco: `${enderecoDeTeste}/SefinNacional` }, { rotulo: "Ambiente 2", endereco: `${enderecoDeTeste}/v2` }] };
const consultarAmbientes = async (statusDeCadaUm, { aoChamar = () => {}, contexto = doisAmbientes, item = "N1", entrada } = {}) => {
  const fetchAnterior = global.fetch;
  const estado = estadoNovo();
  const enderecos = [];
  const registros = [];
  const avancos = [];
  global.fetch = async (url) => {
    const status = statusDeCadaUm[enderecos.push(String(url)) - 1];
    aoChamar(estado);
    if (!status) throw new Error("conexão recusada");
    return { ok: status === 200, status, headers: { get: () => "application/json" }, text: async () => JSON.stringify({ ambiente: enderecos.length }) };
  };
  await executarItemAItem({
    rota: { titulo: "NFSe por chave", caminho: "/nfse/{item}", metodo: "GET", entrada }, contexto, estado,
    itens: [item], dados: dadosVazios, credencial: "", aoResponder: (registro) => registros.push(registro), aoAvancar: (percentual) => avancos.push(percentual)
  });
  global.fetch = fetchAnterior;
  const [{ resposta }] = registros;
  return {
    chamados: enderecos.map((endereco) => endereco.replace(enderecoDeTeste, "")).join(),
    respostas: resposta.consultas.map(({ rotulo, status }) => `${rotulo}: ${status}`).join(),
    final: `${resposta.status} ${resposta.dados?.ambiente ?? resposta.mensagem}`,
    umSo: registros.length === 1 && avancos.join() === "100"
  };
};
const achouNoPrimeiro = await consultarAmbientes([200]);
conferir("nota no ambiente 1 não chega ao ambiente 2", achouNoPrimeiro.chamados === "/SefinNacional/nfse/N1" && achouNoPrimeiro.respostas === "Ambiente 1: 200" && achouNoPrimeiro.final === "200 1", JSON.stringify(achouNoPrimeiro));
const achouNoSegundo = await consultarAmbientes([404, 200]);
conferir("404 no ambiente 1 consulta o ambiente 2, e vale a resposta dele",
  achouNoSegundo.chamados === "/SefinNacional/nfse/N1,/v2/nfse/N1" && achouNoSegundo.respostas === "Ambiente 1: 404,Ambiente 2: 200" && achouNoSegundo.final === "200 2", JSON.stringify(achouNoSegundo));
conferir("dois ambientes contam como um item no Retorno e no progresso", achouNoSegundo.umSo && achouNoPrimeiro.umSo);
const naoAchou = await consultarAmbientes([404, 404]);
conferir("nota em nenhum dos dois fica com o 404 e o status de cada um", naoAchou.respostas === "Ambiente 1: 404,Ambiente 2: 404" && naoAchou.final === "404 2", JSON.stringify(naoAchou));
for (const status of [400, 403, 500, 502, null]) {
  const falhou = await consultarAmbientes([status, 200]);
  conferir(`${status || "falha de rede"} no ambiente 1 aparece como está, sem consultar o ambiente 2`,
    falhou.chamados === "/SefinNacional/nfse/N1" && falhou.respostas === `Ambiente 1: ${status}` && falhou.final.startsWith(String(status)), JSON.stringify(falhou));
}
const falhouNoSegundo = await consultarAmbientes([404, 502]);
conferir("falha no ambiente 2 não esconde o 404 do ambiente 1", falhouNoSegundo.respostas === "Ambiente 1: 404,Ambiente 2: 502" && falhouNoSegundo.final === "502 2", JSON.stringify(falhouNoSegundo));
const canceladoNoPrimeiro = await consultarAmbientes([404, 200], { aoChamar: (estado) => estado.sessao.cancelar() });
conferir("cancelar durante o ambiente 1 não consulta o ambiente 2", canceladoNoPrimeiro.chamados === "/SefinNacional/nfse/N1", JSON.stringify(canceladoNoPrimeiro));
const [ambiente1, ambiente2] = doisAmbientes.bases();
const primeiroRecusaLetras = { bases: () => [{ ...ambiente1, recusaLetras: true }, ambiente2] };
const comLetras = await consultarAmbientes([200], { contexto: primeiroRecusaLetras, item: "12AB34" });
conferir("identificador com letras vai direto ao ambiente 2 quando o 1 recusa letras",
  comLetras.chamados === "/v2/nfse/12AB34" && comLetras.respostas === "Ambiente 2: 200" && comLetras.final === "200 1" && comLetras.umSo, JSON.stringify(comLetras));
const soComNumeros = await consultarAmbientes([404, 200], { contexto: primeiroRecusaLetras, item: "123456" });
conferir("identificador só com números continua começando pelo ambiente 1", soComNumeros.chamados === "/SefinNacional/nfse/123456,/v2/nfse/123456", JSON.stringify(soComNumeros));
const comPrefixoDoXml = await consultarAmbientes([200], { contexto: primeiroRecusaLetras, item: "NFS123456", entrada: { removerPrefixo: "NFS" } });
conferir("prefixo que sai do envio não conta como letra", comPrefixoDoXml.chamados === "/SefinNacional/nfse/123456", JSON.stringify(comPrefixoDoXml));

console.log("\n== lote de conjunto em partes ==");
const listaDeIds = (quantidade) => Array.from({ length: quantidade }, (_, indice) => `I${indice + 1}`);
const rotaInterromper = { titulo: "Interrupção", caminho: "/nfse/interromper", metodo: "POST", entrada: { tipo: "lote-conjunto", limitePorRequisicao: 50 } };
const executarEmPartes = async (rota, itens, estado = estadoNovo()) => {
  const partes = [];
  const avancos = [];
  await executarConjuntoEmPartes({
    rota, contexto: contextoPlugNotas, estado, itens, dados: dadosVazios, credencial: "chave",
    aoResponder: (parte) => partes.push(parte), aoAvancar: (percentual) => avancos.push(percentual)
  });
  return { partes, avancos };
};
pedidos.length = 0;
const centoEVinte = listaDeIds(120);
const emTresPartes = await executarEmPartes(rotaInterromper, centoEVinte);
conferir("120 itens com limite 50 saem em 3 POSTs de 50, 50 e 20, na ordem",
  pedidos.length === 3 && pedidos.every((pedido) => pedido.metodo === "POST" && pedido.url.endsWith("/nfse/interromper"))
    && pedidos.map((pedido) => pedido.corpo.length).join() === "50,50,20",
  pedidos.map((pedido) => pedido.corpo?.length).join());
conferir("a união das partes é a lista, sem repetir nem perder item", JSON.stringify(pedidos.flatMap((pedido) => pedido.corpo)) === JSON.stringify(centoEVinte));
conferir("uma resposta por parte com a faixa de itens",
  emTresPartes.partes.map(({ inicio, fim, total, partes }) => `${inicio}-${fim}/${total}:${partes}`).join() === "1-50/120:3,51-100/120:3,101-120/120:3"
    && emTresPartes.partes.every((parte) => parte.resposta.ok && parte.destino.endsWith("/nfse/interromper")),
  JSON.stringify(emTresPartes.partes.map(({ inicio, fim }) => [inicio, fim])));
conferir("progresso avança por parte", emTresPartes.avancos.join() === "42,83,100", emTresPartes.avancos.join());
pedidos.length = 0;
const cinquenta = await executarEmPartes(rotaInterromper, listaDeIds(50));
conferir("50 itens com limite 50 saem num POST só", pedidos.length === 1 && pedidos[0].corpo.length === 50 && cinquenta.partes.length === 1 && cinquenta.partes[0].partes === 1);
pedidos.length = 0;
await executarEmPartes({ ...rotaInterromper, entrada: { tipo: "lote-conjunto" } }, listaDeIds(120));
conferir("sem limite, a lista inteira vai num POST só", pedidos.length === 1 && pedidos[0].corpo.length === 120);
pedidos.length = 0;
const estadoCanceladoNaParte = estadoNovo();
aoPedir = () => estadoCanceladoNaParte.sessao.cancelar();
const canceladoNaParte = await executarEmPartes(rotaInterromper, listaDeIds(120), estadoCanceladoNaParte);
aoPedir = () => {};
conferir("cancelar durante a primeira parte não envia as seguintes", pedidos.length === 1, `${pedidos.length} chamadas`);
conferir("partes não enviadas por cancelamento viram um registro com a faixa restante",
  canceladoNaParte.partes.length === 2 && canceladoNaParte.partes[1].cancelada === true
    && canceladoNaParte.partes[1].inicio === 51 && canceladoNaParte.partes[1].fim === 120 && canceladoNaParte.partes[1].total === 120,
  JSON.stringify(canceladoNaParte.partes.map(({ inicio, fim, cancelada }) => ({ inicio, fim, cancelada }))));
const fetchDosComponentes = global.fetch;
const corposComFalha = [];
global.fetch = async (url, opcoes = {}) => {
  corposComFalha.push(JSON.parse(opcoes.body));
  const falha = corposComFalha.length === 2;
  return { ok: !falha, status: falha ? 400 : 200, headers: { get: () => "application/json" }, text: async () => (falha ? '{"message":"lista recusada"}' : '{"ok":true}') };
};
const comFalhaNaSegunda = await executarEmPartes(rotaInterromper, listaDeIds(120));
global.fetch = fetchDosComponentes;
conferir("400 na segunda parte não impede a terceira", corposComFalha.length === 3 && corposComFalha[2].length === 20, String(corposComFalha.length));
conferir("retorno com as três partes e a falha na segunda", comFalhaNaSegunda.partes.map((parte) => parte.resposta.status).join() === "200,400,200"
  && comFalhaNaSegunda.partes[1].resposta.mensagem === "lista recusada");
pedidos.length = 0;
mock.timers.enable({ apis: ["setTimeout"] });
const escoarTarefas = async () => { for (let volta = 0; volta < 20; volta++) await new Promise((pronto) => setImmediate(pronto)); };
const sensivelEmPartes = executarEmPartes({ ...rotaInterromper, sensivel: true }, listaDeIds(120));
await escoarTarefas();
const depoisDaPrimeira = pedidos.length;
mock.timers.tick(149);
await escoarTarefas();
const antesDos150 = pedidos.length;
mock.timers.tick(1);
await escoarTarefas();
const depoisDos150 = pedidos.length;
mock.timers.tick(150);
await escoarTarefas();
await sensivelEmPartes;
mock.timers.reset();
conferir("rota sensível espera 150 ms entre partes", depoisDaPrimeira === 1 && antesDos150 === 1 && depoisDos150 === 2 && pedidos.length === 3,
  `${depoisDaPrimeira}, ${antesDos150}, ${depoisDos150}, ${pedidos.length}`);

console.log("\n== lote: retorno ==");
conferir("retorno com JSON sai indentado", textoDoRetorno({ dados: { a: 1 } }) === '{\n  "a": 1\n}');
conferir("retorno sem JSON usa o texto e depois a mensagem", textoDoRetorno({ dados: null, texto: "<xml/>" }) === "<xml/>" && textoDoRetorno({ dados: null, mensagem: "Falha" }) === "Falha" && textoDoRetorno({}) === "");

console.log("\n== leiaute com o lado do PlugNotas ==");
const { juntarLeiaute } = await import("../js/leiautes.js");
const { chipDaTag } = await import("../js/tags.js");
const entradaDaTag = (caminho, tag) => ({ caminho, tag, titulo: tag, regras: [] });
const blocoDaTag = (...json) => ({ situacao: "preenchida", json, origens: [] });
const nacionalDeTeste = { leiaute: "1.02", geradoEm: "2026-12-22", fontes: ["xsd-1.02"], entradas: [entradaDaTag("DPS/", "infDPS"), entradaDaTag("DPS/infDPS/", "tagNova")] };
const plugnotasDeTeste = {
  campos: { "campo.novo": { tipo: "string" } }, fontes: { api: "api.json 1" },
  leiautes: { "1.01": { "DPS/infDPS/tagAntiga": blocoDaTag("campo.antigo") }, "1.02": { "DPS/infDPS/tagNova": blocoDaTag("campo.novo", "campo.semDocumentacao") } }
};
const leiauteDeTeste = juntarLeiaute(nacionalDeTeste, plugnotasDeTeste);
conferir("tag com o bloco do próprio leiaute e a documentação de cada campo",
  JSON.stringify(leiauteDeTeste.porChave.get("DPS/infDPS/tagNova").plugnotas.documentacao) === '[{"campo":"campo.novo","tipo":"string"}]');
conferir("tag fora do lado do PlugNotas fica sem bloco", !leiauteDeTeste.porChave.get("DPS/infDPS").plugnotas);
conferir("blocos do outro leiaute à mão, para comparar", leiauteDeTeste.outro.id === "1.01" && leiauteDeTeste.outro.blocos["DPS/infDPS/tagAntiga"].json[0] === "campo.antigo");
conferir("juntar não muda os dados carregados", !nacionalDeTeste.entradas[1].plugnotas && !plugnotasDeTeste.leiautes["1.02"]["DPS/infDPS/tagNova"].documentacao);
const chipConhecido = chipDaTag(leiauteDeTeste, "DPS/infDPS/tagNova");
const chipDesconhecido = chipDaTag(leiauteDeTeste, "DPS/infDPS/tagAntiga");
conferir("chip da tag do leiaute abre o popup; o de tag que não está nele mostra só o nome",
  chipConhecido.querySelector(".info-icone") && !chipDesconhecido.querySelector(".info-icone") && chipDesconhecido.textContent === "tagAntiga");
conferir("sem o leiaute carregado, o chip mostra só o nome", chipDaTag(null, "DPS/infDPS/tagNova").textContent === "tagNova");
const { grupoDaGeracao } = await import("../js/origem-plugnotas.js");
const comLigacaoHerdada = {
  ...entradaDaTag("NFSe/infNFSe/DPS/infDPS/", "tagNova"),
  plugnotas: { situacao: "preenchida", json: ["campo.novo"], origens: [
    { fonte: "lib", chave: "ChaveDeTeste", campos: [{ json: "campo.novo" }], ligacao: "mapping", herdadaDo: "1.01" },
    { fonte: "json", campos: [{ json: "campo.novo" }], ligacao: "documentacao", herdadaDo: "1.01" }
  ] }
};
const notasDaTag = (libComRtc009) => [...grupoDaGeracao(comLigacaoHerdada, libComRtc009).querySelectorAll(".popup-nota")].map((nota) => nota.textContent);
const textosDaHeranca = (libComRtc009) => notasDaTag(libComRtc009).filter((texto) => texto.startsWith("Ligação lida no leiaute 1.01."));
conferir("cada origem diz de onde veio a ligação", notasDaTag(false).includes("Ligação pelo Mapping.json, que liga a chave da lib à tag.")
  && notasDaTag(false).includes("Ligação pela documentação da API."), notasDaTag(false).join(" | "));
const [pelaLibSemRtc009, peloJsonSemRtc009] = textosDaHeranca(false);
const [pelaLibComRtc009, peloJsonComRtc009] = textosDaHeranca(true);
conferir("ligação herdada diz que falta a lib ou uma nota com RTC009", pelaLibSemRtc009.includes("falta confirmar com RTC009, na lib ou em uma nota") && peloJsonSemRtc009 === pelaLibSemRtc009);
conferir("com a lib sondada com RTC009, só a origem da lib diz que o campo foi lido nela",
  pelaLibComRtc009 === "Ligação lida no leiaute 1.01. O campo do JSON foi lido na lib com RTC009." && peloJsonComRtc009 === peloJsonSemRtc009);
const textoDasNotasConferidas = (notas) => grupoDaGeracao({
  ...entradaDaTag("NFSe/infNFSe/DPS/infDPS/", "tagNova"),
  plugnotas: { situacao: "preenchida", json: ["campo.novo"], origens: [{ fonte: "json", campos: [{ json: "campo.novo" }], notas }] }
}).textContent;
conferir("uma nota conferida no singular e mais de uma no plural",
  textoDasNotasConferidas({ semTag: 1 }).includes("Em 1 nota conferida, o campo veio no JSON e a tag não saiu no XML.")
  && textoDasNotasConferidas({ semSinais: 6 }).includes("Em 6 notas conferidas, o texto saiu com sinais"), textoDasNotasConferidas({ semTag: 1, semSinais: 6 }));

console.log(falhas === 0 ? "\nTeste dos componentes passou." : `\n${falhas} teste(s) falharam.`);
process.exit(falhas === 0 ? 0 : 1);
