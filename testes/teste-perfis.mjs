import { criarIndexedDbFalso } from "./indexeddb-falso.mjs";

const {
  VERSAO_DO_FORMATO, BYTES_DO_IV, MAXIMO_DE_CARACTERES_DO_APELIDO, MAXIMO_DE_CARACTERES_DA_CHAVE, ErroPerfisIlegiveis,
  lerConteudoGuardado, apelidosComOutraChave, juntarPerfis, problemaNoPerfil, cifrarPerfis, decifrarPerfis
} = await import("../js/perfis.js");
const { ErroChaveIndisponivel, lerChave, obterOuCriarChave, apagarChave } = await import("../js/chave-dos-perfis.js");

let falhas = 0;
const conferir = (titulo, condicao, extra = "") => {
  if (condicao) console.log(`  ok   ${titulo}`);
  else { console.log(`  FALHA ${titulo} ${extra}`); falhas++; }
};

const bytes = (base64) => Buffer.from(base64, "base64");
const lancaComo = async (acao, Classe) => {
  try {
    await acao();
    return false;
  } catch (erro) {
    return erro instanceof Classe;
  }
};
const semId = (perfis) => perfis.map(({ nome, chave }) => ({ nome, chave }));
const lerOuErro = (cifrados, chaveDeCifra) => decifrarPerfis(cifrados, chaveDeCifra).then((perfis) => JSON.stringify(semId(perfis)), (erro) => erro.constructor.name);
const trocarUmByte = (base64) => {
  const conteudo = bytes(base64);
  conteudo[0] ^= 1;
  return conteudo.toString("base64");
};
const criarChaveDeCifra = (extraivel = false, tamanho = 256) => crypto.subtle.generateKey({ name: "AES-GCM", length: tamanho }, extraivel, ["encrypt", "decrypt"]);
const camposDe = (perfis) => perfis.flatMap(({ apelido, chave }) => [apelido, chave]);

const PERFIS = [
  { nome: "Cliente Alfa produção", chave: "chave-ficticia-do-perfil-a" },
  { nome: "Cliente Beta", chave: "chave-ficticia-do-perfil-b" }
];

console.log("\n== formato gravado ==");
const chaveDeCifra = await criarChaveDeCifra();
const gravado = await cifrarPerfis(PERFIS, chaveDeCifra);
const { cifrados } = lerConteudoGuardado(gravado);
conferir("conteúdo gravado sem apelido nem API Key em claro", !/Cliente|chave-ficticia/.test(gravado), gravado.slice(0, 120));
conferir("versão do formato e IV de 12 bytes (SP 800-38D)", VERSAO_DO_FORMATO === 1 && JSON.parse(gravado).versao === 1 && BYTES_DO_IV === 12);
const camposCifrados = camposDe(cifrados);
conferir("cada campo tem IV próprio de 12 bytes e nenhum IV se repete",
  camposCifrados.length === 4 && camposCifrados.every(({ iv }) => bytes(iv).length === 12) && new Set(camposCifrados.map(({ iv }) => iv)).size === 4);
conferir("cifra da API Key tem o tamanho do texto mais a etiqueta de 128 bits",
  bytes(cifrados[0].chave.cifra).length === Buffer.byteLength(PERFIS[0].chave) + 16);
const lidos = await decifrarPerfis(cifrados, chaveDeCifra);
conferir("perfis lidos de volta com a mesma chave, na ordem", JSON.stringify(semId(lidos)) === JSON.stringify(PERFIS));
const regravados = lerConteudoGuardado(await cifrarPerfis([...lidos, { nome: "Cliente Gama", chave: "chave-ficticia-do-perfil-g" }], chaveDeCifra)).cifrados;
const ivsAntigos = new Set(camposCifrados.map(({ iv }) => iv));
conferir("regravar mantém o id dos perfis existentes e cria outro para o novo",
  regravados[0].id === cifrados[0].id && regravados[1].id === cifrados[1].id && new Set(regravados.map(({ id }) => id)).size === 3);
conferir("regravar usa IV novo em todos os campos", camposDe(regravados).every(({ iv }) => !ivsAntigos.has(iv)) && new Set(camposDe(regravados).map(({ iv }) => iv)).size === 6);
const grandes = [...Array.from({ length: 600 }, (_, indice) => ({ nome: `Perfil ${indice}`, chave: `chave-ficticia-${indice}` })), { nome: "🦉".repeat(3000), chave: "k".repeat(200000) }];
conferir("nenhum tamanho ou quantidade de perfis deixa o conteúdo ilegível: a lista de versão anterior sempre pode ser cifrada",
  JSON.stringify(semId(await decifrarPerfis(lerConteudoGuardado(await cifrarPerfis(grandes, chaveDeCifra)).cifrados, chaveDeCifra))) === JSON.stringify(grandes));

console.log("\n== integridade ==");
const comAlteracao = (alterar) => {
  const copia = structuredClone(cifrados);
  alterar(copia);
  return lancaComo(() => decifrarPerfis(copia, chaveDeCifra), ErroPerfisIlegiveis);
};
conferir("trocar a API Key cifrada entre perfis é detectado (dados adicionais com id e campo)",
  await comAlteracao((copia) => { [copia[0].chave, copia[1].chave] = [copia[1].chave, copia[0].chave]; }));
conferir("trocar o apelido pela API Key no mesmo perfil é detectado", await comAlteracao((copia) => { copia[0].apelido = copia[0].chave; }));
conferir("alterar um byte da cifra é detectado", await comAlteracao((copia) => { copia[1].chave.cifra = trocarUmByte(copia[1].chave.cifra); }));
const outraChaveDeCifra = await criarChaveDeCifra();
conferir("outra chave de cifra, ou nenhuma, não lê os perfis",
  await lancaComo(() => decifrarPerfis(cifrados, outraChaveDeCifra), ErroPerfisIlegiveis) && await lancaComo(() => decifrarPerfis(cifrados, null), ErroPerfisIlegiveis));
const cifrarDeVerdade = crypto.subtle.encrypt;
crypto.subtle.encrypt = function (parametros, _chave, texto) { return cifrarDeVerdade.call(this, parametros, outraChaveDeCifra, texto); };
const cifraDefeituosaRecusada = await lancaComo(() => cifrarPerfis(PERFIS, chaveDeCifra), ErroPerfisIlegiveis);
delete crypto.subtle.encrypt;
conferir("cifra que não seria lida de volta é recusada antes de substituir o que está gravado", cifraDefeituosaRecusada);

console.log("\n== leitura do que está gravado ==");
const LISTA_SEM_CIFRA = JSON.stringify([{ nome: " Antigo ", chave: "chave-ficticia-antiga" }]);
conferir("nada gravado: sem conteúdo cifrado e sem lista antiga, ou com a lista antiga vazia",
  [[null, null], ["", null], [null, ""], [null, "[]"]].every(([cifrado, semCifra]) => lerConteudoGuardado(cifrado, semCifra).tipo === "vazio"));
const soLista = lerConteudoGuardado(null, LISTA_SEM_CIFRA);
conferir("lista em texto puro das versões anteriores é reconhecida para ser cifrada",
  soLista.tipo === "semCifra" && JSON.stringify(soLista.semCifra) === JSON.stringify([{ nome: "Antigo", chave: "chave-ficticia-antiga" }]));
const comPendente = lerConteudoGuardado(gravado, LISTA_SEM_CIFRA);
conferir("lista antiga ao lado dos perfis cifrados fica pendente, sem trocar o conteúdo cifrado",
  comPendente.tipo === "cifrado" && comPendente.cifrados.length === 2 && comPendente.semCifra.map(({ nome }) => nome).join() === "Antigo");
conferir("lista antiga ilegível ao lado dos perfis cifrados é ignorada", lerConteudoGuardado(gravado, "{").tipo === "cifrado" && lerConteudoGuardado(gravado, "{").semCifra.length === 0);
const ILEGIVEIS_SEM_CIFRA = { "JSON inválido": "{", "lista com item sem chave": JSON.stringify([{ nome: "x" }]), "conteúdo cifrado na chave antiga": gravado, "texto": '"x"' };
const listasNaoRecusadas = Object.entries(ILEGIVEIS_SEM_CIFRA).filter(([, bruto]) => lerConteudoGuardado(null, bruto).tipo !== "ilegivel").map(([nome]) => nome);
conferir("sem perfis cifrados, lista antiga fora do formato é recusada", listasNaoRecusadas.length === 0, listasNaoRecusadas.join(", "));
const conteudo = JSON.parse(gravado);
const comPerfil = (alteracao) => JSON.stringify({ ...conteudo, perfis: [{ ...conteudo.perfis[0], ...alteracao }] });
const ILEGIVEIS = {
  "JSON inválido": "{",
  "nulo": "null",
  "lista em texto puro no lugar dos perfis cifrados": LISTA_SEM_CIFRA,
  "versão desconhecida": JSON.stringify({ ...conteudo, versao: 2 }),
  "sem lista de perfis": JSON.stringify({ versao: 1, perfis: "alterado" }),
  "id repetido": JSON.stringify({ ...conteudo, perfis: [conteudo.perfis[0], conteudo.perfis[0]] }),
  "id fora do formato": comPerfil({ id: "x y" }),
  "perfil com texto em claro": comPerfil({ apelido: "x", chave: "y" }),
  "IV de outro tamanho": comPerfil({ chave: { ...conteudo.perfis[0].chave, iv: Buffer.alloc(16).toString("base64") } }),
  "cifra menor que a etiqueta": comPerfil({ chave: { ...conteudo.perfis[0].chave, cifra: Buffer.alloc(15).toString("base64") } }),
  "cifra fora do base64": comPerfil({ chave: { ...conteudo.perfis[0].chave, cifra: "não é base64" } })
};
const naoRecusados = Object.entries(ILEGIVEIS).filter(([, bruto]) => lerConteudoGuardado(bruto, LISTA_SEM_CIFRA).tipo !== "ilegivel").map(([nome]) => nome);
conferir("formato desconhecido ou alterado é recusado antes de decifrar", naoRecusados.length === 0, naoRecusados.join(", "));

console.log("\n== perfis de versão anterior ==");
const ATUAIS = [{ id: "id-do-perfil-a", nome: "A", chave: "chave-ficticia-a" }, { id: "id-do-perfil-b", nome: "B", chave: "chave-ficticia-b" }];
const SEM_CIFRA = [{ nome: "B", chave: "chave-ficticia-b-nova" }, { nome: "C", chave: "chave-ficticia-c" }, { nome: "C", chave: "chave-ficticia-c-ultima" }];
const juntos = juntarPerfis(ATUAIS, SEM_CIFRA);
conferir("apelido novo entra uma vez só, sem trocar a chave de quem já está gravado",
  JSON.stringify(juntos) === JSON.stringify([...ATUAIS, { nome: "C", chave: "chave-ficticia-c-ultima" }]), JSON.stringify(juntos));
const juntosComTroca = juntarPerfis(ATUAIS, SEM_CIFRA, { trocarChaves: true });
conferir("com a troca confirmada, o mesmo apelido recebe a outra chave e mantém o id",
  JSON.stringify(juntosComTroca) === JSON.stringify([ATUAIS[0], { ...ATUAIS[1], chave: "chave-ficticia-b-nova" }, { nome: "C", chave: "chave-ficticia-c-ultima" }]),
  JSON.stringify(juntosComTroca));
const comOutraChave = (semCifra) => apelidosComOutraChave(ATUAIS, semCifra).join();
conferir("a pergunta é só para apelido já gravado com outra chave",
  comOutraChave(SEM_CIFRA) === "B" && comOutraChave([{ nome: "A", chave: "chave-ficticia-a" }, { nome: "C", chave: "chave-ficticia-c" }]) === "" && comOutraChave([]) === ""
  && comOutraChave([{ nome: "A", chave: "outra" }, { nome: "B", chave: "outra" }]) === "A,B");
conferir("apelido repetido na lista antiga é conferido pela última chave, a mesma que seria gravada",
  comOutraChave([{ nome: "A", chave: "outra" }, { nome: "A", chave: "chave-ficticia-a" }]) === ""
  && comOutraChave([{ nome: "A", chave: "chave-ficticia-a" }, { nome: "A", chave: "outra" }]) === "A");

console.log("\n== limites de um perfil novo ==");
conferir("limites: apelido com até 200 caracteres e API Key com até 512, contados por ponto de código",
  MAXIMO_DE_CARACTERES_DO_APELIDO === 200 && MAXIMO_DE_CARACTERES_DA_CHAVE === 512 && problemaNoPerfil({ nome: "🦉".repeat(200), chave: "🦉".repeat(512) }) === "");
const mensagens = [problemaNoPerfil({ nome: "a".repeat(201), chave: "k" }), problemaNoPerfil({ nome: "a", chave: "k".repeat(513) })];
conferir("acima do limite, a mensagem diz o limite, sem travessão",
  mensagens[0].includes("apelido do perfil pode ter até 200 caracteres") && mensagens[1].includes("API Key do perfil pode ter até 512 caracteres") && !/[–—]/.test(mensagens.join()));

console.log("\n== chave que cifra os perfis ==");
const falso = criarIndexedDbFalso();
globalThis.indexedDB = falso.indexedDB;
let chavesGeradas = 0;
const gerarDeVerdade = crypto.subtle.generateKey;
crypto.subtle.generateKey = function (...argumentos) {
  chavesGeradas++;
  return gerarDeVerdade.apply(this, argumentos);
};
conferir("ler não cria chave: sem nada gravado, devolve nulo", await lerChave() === null && chavesGeradas === 0 && falso.valores().length === 0);
const [daPrimeiraAba, daSegundaAba] = await Promise.all([obterOuCriarChave(), obterOuCriarChave()]);
const lidoPelaSegundaAba = await lerOuErro(lerConteudoGuardado(await cifrarPerfis(PERFIS, daPrimeiraAba)).cifrados, daSegundaAba);
conferir("duas abas criando ao mesmo tempo ficam com a mesma chave, a única gravada",
  falso.valores().length === 1 && lidoPelaSegundaAba === JSON.stringify(PERFIS), lidoPelaSegundaAba);
await apagarChave();
const gerarContando = crypto.subtle.generateKey;
let liberarAbaAtrasada;
const primeiraAbaTerminou = new Promise((pronto) => { liberarAbaAtrasada = pronto; });
crypto.subtle.generateKey = async function (...argumentos) {
  crypto.subtle.generateKey = gerarContando;
  const nova = await gerarContando.apply(this, argumentos);
  await primeiraAbaTerminou;
  return nova;
};
const daAbaAtrasada = obterOuCriarChave();
while (crypto.subtle.generateKey !== gerarContando) await new Promise((pronto) => setImmediate(pronto));
const cifradoPelaPrimeira = lerConteudoGuardado(await cifrarPerfis(PERFIS, await obterOuCriarChave())).cifrados;
liberarAbaAtrasada();
const lidoPelaAtrasada = await lerOuErro(cifradoPelaPrimeira, await daAbaAtrasada);
const lidoComAGravada = await lerOuErro(cifradoPelaPrimeira, await lerChave());
conferir("aba que gera a chave atrasada recebe a que a outra já usou para cifrar, e não a troca",
  [lidoPelaAtrasada, lidoComAGravada].every((lido) => lido === JSON.stringify(PERFIS)), `${lidoPelaAtrasada} | ${lidoComAGravada}`);
conferir("chave AES-GCM de 256 bits, só para cifrar e decifrar", daPrimeiraAba.algorithm.name === "AES-GCM" && daPrimeiraAba.algorithm.length === 256
  && [...daPrimeiraAba.usages].sort().join() === "decrypt,encrypt");
conferir("a chave gravada não pode ser exportada", falso.valores()[0].extractable === false
  && await crypto.subtle.exportKey("raw", falso.valores()[0]).then(() => false, () => true) && await crypto.subtle.exportKey("jwk", daPrimeiraAba).then(() => false, () => true));
const geradasNaCriacao = chavesGeradas;
const lidoDepoisDeCriada = await lerOuErro(lerConteudoGuardado(await cifrarPerfis(PERFIS, await obterOuCriarChave())).cifrados, await lerChave());
conferir("depois de criada, a mesma chave é devolvida sem gerar outra", chavesGeradas === geradasNaCriacao && lidoDepoisDeCriada === JSON.stringify(PERFIS), lidoDepoisDeCriada);
const gravacoes = falso.transacoes.filter(({ modo }) => modo === "readwrite");
conferir("a chave é gravada em disco antes de a lista sem cifra sair do navegador (durabilidade strict)",
  gravacoes.length === 4 && gravacoes.every(({ durabilidade }) => durabilidade === "strict"), JSON.stringify(gravacoes));
conferir("nenhuma conexão com o banco fica aberta", falso.conexoesAbertas() === 0);
const naoServem = { "chave exportável": await criarChaveDeCifra(true), "chave de 128 bits": await criarChaveDeCifra(false, 128), "texto": "não é chave", "objeto parecido": { type: "secret", extractable: false } };
const aceitasPorEngano = [];
for (const [nome, valor] of Object.entries(naoServem)) {
  falso.gravar("resolve-tools", "chaves", "perfis", valor);
  if (await lerChave() !== null) aceitasPorEngano.push(`ler: ${nome}`);
  const recriada = await obterOuCriarChave();
  if (recriada.extractable || recriada.algorithm.length !== 256) aceitasPorEngano.push(`criar: ${nome}`);
}
conferir("valor que não é a chave esperada conta como ausente e é trocado na próxima criação", aceitasPorEngano.length === 0, aceitasPorEngano.join(", "));
await Promise.all([obterOuCriarChave(), apagarChave()]);
conferir("apagar tira o banco inteiro do navegador, mesmo com outra aba usando a chave", falso.nomesDosBancos().length === 0 && await lerChave() === null);

const falhasDoNavegador = {};
falso.recusar("banco indisponível");
for (const [nome, acao] of Object.entries({ lerChave, obterOuCriarChave, apagarChave })) falhasDoNavegador[nome] = await lancaComo(acao, ErroChaveIndisponivel);
falso.recusar("");
delete globalThis.indexedDB;
falhasDoNavegador["sem IndexedDB"] = await lancaComo(lerChave, ErroChaveIndisponivel) && await lancaComo(apagarChave, ErroChaveIndisponivel);
globalThis.indexedDB = { ...falso.indexedDB };
const clonarDeVerdade = globalThis.structuredClone;
globalThis.structuredClone = () => { throw new DOMException("a chave não pode ser clonada", "DataCloneError"); };
falhasDoNavegador["navegador que não guarda a chave"] = await lancaComo(obterOuCriarChave, ErroChaveIndisponivel);
globalThis.structuredClone = clonarDeVerdade;
crypto.subtle.generateKey = gerarDeVerdade;
conferir("falha do navegador vira chave indisponível, sem ser confundida com chave ausente",
  Object.values(falhasDoNavegador).every(Boolean), JSON.stringify(falhasDoNavegador));

console.log(falhas === 0 ? "\nTodos os testes dos perfis passaram." : `\n${falhas} teste(s) falharam.`);
process.exit(falhas === 0 ? 0 : 1);
