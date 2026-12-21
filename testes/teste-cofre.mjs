const {
  VERSAO_DO_COFRE, ITERACOES_DO_COFRE, ITERACOES_ACEITAS, BYTES_DO_SAL, BYTES_DO_IV, MINIMO_DE_CARACTERES_DA_SENHA, MAXIMO_DE_CARACTERES_DA_SENHA,
  MAXIMO_DE_PERFIS, MAXIMO_DE_CARACTERES_DO_APELIDO, MAXIMO_DE_CARACTERES_DA_CHAVE,
  ErroSenhaDoCofre, ErroCofreIlegivel, ErroCofreTrocado, ErroPerfisForaDoLimite,
  lerConteudoGuardado, juntarPerfis, conferirPendentes, problemaNaSenhaDoCofre, problemaNosPerfis, criarCofre, abrirCofre, lerPerfisDoCofre, regravarCofre
} = await import("../js/cofre.js");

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
const trocarUmByte = (base64) => {
  const conteudo = bytes(base64);
  conteudo[0] ^= 1;
  return conteudo.toString("base64");
};

const SENHA = "cavalo bateria grampo correto";
const PERFIS = [
  { nome: "Cliente Alfa produção", chave: "chave-ficticia-do-perfil-a" },
  { nome: "Cliente Beta", chave: "chave-ficticia-do-perfil-b" }
];

console.log("\n== parâmetros da cifra ==");
conferir("PBKDF2-HMAC-SHA-256 com 600.000 iterações (OWASP) e faixa aceita na leitura",
  ITERACOES_DO_COFRE === 600000 && ITERACOES_ACEITAS.minimo <= ITERACOES_DO_COFRE && ITERACOES_ACEITAS.maximo === 10000000 && VERSAO_DO_COFRE === 1);
conferir("sal de 16 bytes (SP 800-132) e IV de 12 bytes (SP 800-38D)", BYTES_DO_SAL === 16 && BYTES_DO_IV === 12);
conferir("senha de 15 a 256 caracteres (SP 800-63B-4, fator único)", MINIMO_DE_CARACTERES_DA_SENHA === 15 && MAXIMO_DE_CARACTERES_DA_SENHA === 256);

console.log("\n== criação e abertura ==");
const { cofre, aberto } = await criarCofre(SENHA, PERFIS);
const gravado = JSON.stringify(cofre);
conferir("conteúdo gravado sem apelido, API Key nem senha em claro",
  !/Cliente|chave-ficticia|cavalo|bateria/.test(gravado), gravado.slice(0, 120));
conferir("cabeçalho guarda esquema, hash, iterações e sal",
  cofre.versao === 1 && cofre.kdf.nome === "PBKDF2" && cofre.kdf.hash === "SHA-256" && cofre.kdf.iteracoes === 600000 && bytes(cofre.kdf.sal).length === 16);
const blocos = [cofre.verificador, ...cofre.perfis.flatMap((perfil) => [perfil.apelido, perfil.chave])];
conferir("cada campo tem IV próprio de 12 bytes e nenhum IV se repete",
  blocos.every((bloco) => bytes(bloco.iv).length === 12) && new Set(blocos.map((bloco) => bloco.iv)).size === blocos.length);
conferir("cifra da API Key tem o tamanho do texto mais a etiqueta de 128 bits",
  bytes(cofre.perfis[0].chave.cifra).length === Buffer.byteLength(PERFIS[0].chave) + 16);
conferir("chave do cofre não extraível, AES-GCM de 256 bits, só para cifrar e decifrar",
  aberto.chaveDoCofre.extractable === false && aberto.chaveDoCofre.algorithm.name === "AES-GCM" && aberto.chaveDoCofre.algorithm.length === 256
  && [...aberto.chaveDoCofre.usages].sort().join() === "decrypt,encrypt");
conferir("ids dos perfis aleatórios e sem repetição", cofre.perfis.every(({ id }) => /^[A-Za-z0-9_-]{16}$/.test(id)) && cofre.perfis[0].id !== cofre.perfis[1].id);
conferir("o que foi gravado é reconhecido como cofre", lerConteudoGuardado(gravado).tipo === "cofre");
const lidos = await lerPerfisDoCofre(cofre, aberto);
conferir("perfis lidos com a chave da criação, na ordem", JSON.stringify(semId(lidos)) === JSON.stringify(PERFIS));
const reaberto = await abrirCofre(JSON.parse(gravado), SENHA);
conferir("a mesma senha abre o cofre gravado e devolve os perfis",
  JSON.stringify(semId(reaberto.perfis)) === JSON.stringify(PERFIS) && reaberto.cofreReforcado === null && reaberto.aberto.sal === cofre.kdf.sal);
conferir("senha errada é recusada pela etiqueta do verificador", await lancaComo(() => abrirCofre(cofre, "cavalo bateria grampo errado"), ErroSenhaDoCofre));
const comLigadura = await criarCofre("o ﬁo de prumo e a métrica", PERFIS);
conferir("senha normalizada (NFKC) antes da derivação: ligadura e acento decomposto abrem com o texto comum",
  (await abrirCofre(comLigadura.cofre, "o fio de prumo e a métrica")).perfis.length === 2);

console.log("\n== integridade ==");
const chavesTrocadas = structuredClone(cofre);
[chavesTrocadas.perfis[0].chave, chavesTrocadas.perfis[1].chave] = [cofre.perfis[1].chave, cofre.perfis[0].chave];
conferir("trocar a API Key cifrada entre perfis é detectado (dados adicionais com id e campo)",
  await lancaComo(() => lerPerfisDoCofre(chavesTrocadas, aberto), ErroCofreIlegivel));
const camposTrocados = structuredClone(cofre);
camposTrocados.perfis[0].apelido = cofre.perfis[0].chave;
conferir("trocar o apelido pela API Key no mesmo perfil é detectado", await lancaComo(() => lerPerfisDoCofre(camposTrocados, aberto), ErroCofreIlegivel));
const byteTrocado = structuredClone(cofre);
byteTrocado.perfis[1].chave.cifra = trocarUmByte(cofre.perfis[1].chave.cifra);
conferir("alterar um byte da cifra é detectado", await lancaComo(() => lerPerfisDoCofre(byteTrocado, aberto), ErroCofreIlegivel));
const verificadorAlterado = structuredClone(cofre);
verificadorAlterado.verificador.cifra = trocarUmByte(cofre.verificador.cifra);
conferir("verificador alterado impede a abertura", await lancaComo(() => abrirCofre(verificadorAlterado, SENHA), ErroSenhaDoCofre));

console.log("\n== regravação ==");
const regravado = await regravarCofre(cofre, aberto, [...lidos, { nome: "Cliente Gama", chave: "chave-ficticia-do-perfil-g" }]);
const ivsAntigos = new Set(blocos.map((bloco) => bloco.iv));
const ivsNovos = [regravado.verificador, ...regravado.perfis.flatMap((perfil) => [perfil.apelido, perfil.chave])].map((bloco) => bloco.iv);
conferir("regravar mantém sal e iterações e usa IV novo em todos os campos",
  regravado.kdf.sal === cofre.kdf.sal && regravado.kdf.iteracoes === cofre.kdf.iteracoes && ivsNovos.every((iv) => !ivsAntigos.has(iv)) && new Set(ivsNovos).size === ivsNovos.length);
conferir("regravar mantém o id dos perfis existentes e cria id para o novo",
  regravado.perfis[0].id === cofre.perfis[0].id && regravado.perfis[1].id === cofre.perfis[1].id && new Set(regravado.perfis.map(({ id }) => id)).size === 3);
conferir("perfis regravados são lidos com a mesma chave",
  (await lerPerfisDoCofre(regravado, aberto)).map(({ nome }) => nome).join() === "Cliente Alfa produção,Cliente Beta,Cliente Gama");
const outro = await criarCofre(SENHA, PERFIS);
conferir("a mesma senha gera sal e cifras diferentes", outro.cofre.kdf.sal !== cofre.kdf.sal && outro.cofre.perfis[0].chave.cifra !== cofre.perfis[0].chave.cifra);
conferir("a chave de um cofre não lê nem regrava outro cofre recriado em outra aba",
  await lancaComo(() => lerPerfisDoCofre(outro.cofre, aberto), ErroCofreTrocado) && await lancaComo(() => regravarCofre(outro.cofre, aberto, []), ErroCofreTrocado));
const vazio = await criarCofre(SENHA, []);
conferir("cofre sem perfis guarda a senha pelo verificador", (await abrirCofre(vazio.cofre, SENHA)).perfis.length === 0
  && await lancaComo(() => abrirCofre(vazio.cofre, "outra frase qualquer longa"), ErroSenhaDoCofre));

console.log("\n== reforço das iterações ==");
const fraco = await criarCofre(SENHA, PERFIS, 100000);
const reforco = await abrirCofre(fraco.cofre, SENHA);
conferir("cofre com menos iterações que o padrão volta regravado com 600.000 e sal novo ao abrir",
  reforco.cofreReforcado?.kdf.iteracoes === 600000 && reforco.cofreReforcado.kdf.sal !== fraco.cofre.kdf.sal);
conferir("o cofre reforçado mantém perfis e ids e abre com a chave devolvida",
  JSON.stringify(await lerPerfisDoCofre(reforco.cofreReforcado, reforco.aberto)) === JSON.stringify(await lerPerfisDoCofre(fraco.cofre, fraco.aberto)));
conferir("o cofre reforçado abre com a mesma senha", (await abrirCofre(reforco.cofreReforcado, SENHA)).cofreReforcado === null);

console.log("\n== leitura do que está gravado ==");
const LISTA_ANTIGA = JSON.stringify([{ nome: " Antigo ", chave: "chave-ficticia-antiga" }]);
conferir("nada gravado: sem cofre e sem lista antiga, ou com a lista antiga vazia",
  [[null, null], ["", null], [null, ""], [null, "[]"]].every(([doCofre, semCifra]) => lerConteudoGuardado(doCofre, semCifra).tipo === "vazio"));
const antigo = lerConteudoGuardado(null, LISTA_ANTIGA);
conferir("lista em texto puro das versões anteriores, na chave antiga, é reconhecida para a migração",
  antigo.tipo === "antigo" && antigo.perfis.length === 1 && antigo.perfis[0].nome === "Antigo" && antigo.perfis[0].chave === "chave-ficticia-antiga");
const comPendentes = lerConteudoGuardado(gravado, LISTA_ANTIGA);
conferir("com cofre gravado, a lista da versão anterior fica pendente para entrar no cofre, sem trocar o cofre",
  comPendentes.tipo === "cofre" && comPendentes.cofre.kdf.sal === cofre.kdf.sal && comPendentes.pendentes.map(({ nome }) => nome).join() === "Antigo");
conferir("com cofre gravado, lista antiga ilegível é ignorada", lerConteudoGuardado(gravado, "{").tipo === "cofre" && lerConteudoGuardado(gravado, "{").pendentes.length === 0);
const ilegiveisNaChaveAntiga = { "JSON inválido": "{", "lista com item sem chave": JSON.stringify([{ nome: "x" }]), "cofre na chave antiga": gravado };
const antigosNaoRecusados = Object.entries(ilegiveisNaChaveAntiga).filter(([, bruto]) => lerConteudoGuardado(null, bruto).tipo !== "ilegivel").map(([nome]) => nome);
conferir("sem cofre, lista antiga fora do formato é recusada", antigosNaoRecusados.length === 0, antigosNaoRecusados.join(", "));
const ILEGIVEIS = {
  "JSON inválido": "{",
  "lista em texto puro no lugar do cofre": LISTA_ANTIGA,
  "lista vazia no lugar do cofre": "[]",
  "versão desconhecida": JSON.stringify({ ...cofre, versao: 2 }),
  "iterações abaixo da faixa": JSON.stringify({ ...cofre, kdf: { ...cofre.kdf, iteracoes: 1000 } }),
  "iterações acima da faixa": JSON.stringify({ ...cofre, kdf: { ...cofre.kdf, iteracoes: 1e9 } }),
  "iterações fracionárias": JSON.stringify({ ...cofre, kdf: { ...cofre.kdf, iteracoes: 600000.5 } }),
  "hash diferente": JSON.stringify({ ...cofre, kdf: { ...cofre.kdf, hash: "SHA-1" } }),
  "sal curto": JSON.stringify({ ...cofre, kdf: { ...cofre.kdf, sal: Buffer.alloc(8).toString("base64") } }),
  "IV de outro tamanho": JSON.stringify({ ...cofre, verificador: { ...cofre.verificador, iv: Buffer.alloc(16).toString("base64") } }),
  "sem verificador": JSON.stringify({ ...cofre, verificador: undefined }),
  "id repetido": JSON.stringify({ ...cofre, perfis: [cofre.perfis[0], cofre.perfis[0]] }),
  "perfil com texto em claro": JSON.stringify({ ...cofre, perfis: [{ id: cofre.perfis[0].id, apelido: "x", chave: "y" }] }),
  "objeto qualquer": JSON.stringify({ perfis: [] })
};
const naoRecusados = Object.entries(ILEGIVEIS).filter(([, bruto]) => lerConteudoGuardado(bruto).tipo !== "ilegivel").map(([nome]) => nome);
conferir("formato desconhecido ou alterado é recusado antes de derivar a chave", naoRecusados.length === 0, naoRecusados.join(", "));

console.log("\n== perfis pendentes e limites ==");
const NO_COFRE = [{ id: "id-do-perfil-a", nome: "A", chave: "chave-ficticia-a" }, { id: "id-do-perfil-b", nome: "B", chave: "chave-ficticia-b" }];
const PENDENTES = [{ nome: "B", chave: "chave-ficticia-b-nova" }, { nome: "C", chave: "chave-ficticia-c" }, { nome: "C", chave: "chave-ficticia-c-ultima" }];
const juntos = juntarPerfis(NO_COFRE, PENDENTES);
conferir("pendentes entram no cofre sem trocar a chave de quem já está nele, e o apelido novo entra uma vez só",
  JSON.stringify(juntos) === JSON.stringify([...NO_COFRE, { nome: "C", chave: "chave-ficticia-c-ultima" }]), JSON.stringify(juntos));
const juntosComTroca = juntarPerfis(NO_COFRE, PENDENTES, { trocarChaves: true });
conferir("com a troca confirmada, o mesmo apelido recebe a chave pendente e mantém o id",
  JSON.stringify(juntosComTroca) === JSON.stringify([NO_COFRE[0], { ...NO_COFRE[1], chave: "chave-ficticia-b-nova" }, { nome: "C", chave: "chave-ficticia-c-ultima" }]),
  JSON.stringify(juntosComTroca));
const trocasDe = (pendentes) => conferirPendentes(NO_COFRE, pendentes).trocas.join();
conferir("troca pendente é só de apelido que já está no cofre com outra chave",
  trocasDe(PENDENTES) === "B" && trocasDe([{ nome: "A", chave: "chave-ficticia-a" }, { nome: "C", chave: "chave-ficticia-c" }]) === "" && trocasDe([]) === ""
  && trocasDe([{ nome: "A", chave: "outra" }, { nome: "B", chave: "outra" }]) === "A,B");
conferir("apelido repetido na lista pendente é conferido pela última chave, a mesma que entraria no cofre",
  trocasDe([{ nome: "A", chave: "outra" }, { nome: "A", chave: "chave-ficticia-a" }]) === "" && trocasDe([{ nome: "A", chave: "chave-ficticia-a" }, { nome: "A", chave: "outra" }]) === "A");
const foraDoLimite = [
  [{ nome: "A", chave: "k".repeat(MAXIMO_DE_CARACTERES_DA_CHAVE + 1) }],
  [{ nome: "A", chave: "outra" }, { nome: "C", chave: "k".repeat(MAXIMO_DE_CARACTERES_DA_CHAVE + 1) }]
].map((pendentes) => conferirPendentes(NO_COFRE, pendentes));
conferir("lista pendente que não cabe no cofre diz o problema e não troca nada",
  foraDoLimite.every(({ problema, trocas }) => problema.includes("até 512 caracteres") && trocas.length === 0) && conferirPendentes(NO_COFRE, PENDENTES).problema === "",
  JSON.stringify(foraDoLimite));
conferir("limites: até 500 perfis, apelido com até 200 caracteres e API Key com até 512",
  MAXIMO_DE_PERFIS === 500 && MAXIMO_DE_CARACTERES_DO_APELIDO === 200 && MAXIMO_DE_CARACTERES_DA_CHAVE === 512);
const perfilNoLimite = { nome: "🦉".repeat(MAXIMO_DE_CARACTERES_DO_APELIDO), chave: "🦉".repeat(MAXIMO_DE_CARACTERES_DA_CHAVE) };
const cheio = await criarCofre(SENHA, Array.from({ length: MAXIMO_DE_PERFIS }, () => perfilNoLimite));
conferir("cofre no limite de escrita, com caracteres de 4 bytes, é lido de volta como cofre", lerConteudoGuardado(JSON.stringify(cheio.cofre)).tipo === "cofre");
conferir("perfis no limite não têm problema", problemaNosPerfis([perfilNoLimite]) === "");
const ACIMA_DO_LIMITE = {
  "perfil 501": [Array.from({ length: MAXIMO_DE_PERFIS + 1 }, (_, indice) => ({ nome: `P${indice}`, chave: "k" })), "até 500 perfis"],
  "apelido com 201 caracteres": [[{ nome: "a".repeat(MAXIMO_DE_CARACTERES_DO_APELIDO + 1), chave: "k" }], "apelido do perfil pode ter até 200 caracteres"],
  "API Key com 513 caracteres": [[{ nome: "a", chave: "k".repeat(MAXIMO_DE_CARACTERES_DA_CHAVE + 1) }], "API Key do perfil pode ter até 512 caracteres"],
  "API Key que passaria do limite de leitura": [[{ nome: "a", chave: "k".repeat(9000) }], "API Key do perfil pode ter até 512 caracteres"]
};
const semMensagem = Object.entries(ACIMA_DO_LIMITE).filter(([, [perfis, trecho]]) => !problemaNosPerfis(perfis).includes(trecho)).map(([nome]) => nome);
conferir("acima do limite, a mensagem diz o limite", semMensagem.length === 0, semMensagem.join(", "));
const gravadosAcimaDoLimite = [];
for (const [nome, [perfis]] of Object.entries(ACIMA_DO_LIMITE)) {
  if (!(await lancaComo(() => criarCofre(SENHA, perfis), ErroPerfisForaDoLimite))) gravadosAcimaDoLimite.push(`criar: ${nome}`);
  if (!(await lancaComo(() => regravarCofre(cofre, aberto, perfis), ErroPerfisForaDoLimite))) gravadosAcimaDoLimite.push(`regravar: ${nome}`);
}
conferir("criar e regravar recusam perfis acima do limite, que o cofre não leria de volta", gravadosAcimaDoLimite.length === 0, gravadosAcimaDoLimite.join(", "));
conferir("mensagens dos limites sem travessão", !/[–—]/.test(Object.values(ACIMA_DO_LIMITE).map(([perfis]) => problemaNosPerfis(perfis)).join()));

console.log("\n== senha do cofre ==");
const RECUSADAS = {
  "14 caracteres": "frase curta xy",
  "14 emojis (conta por ponto de código, não por unidade UTF-16)": "🦉🌵🚲🎻🍋🧭🪁🌊🔭🧩🎈🌙🍄🪴",
  "mais de 256 caracteres": "a".repeat(10) + " palavra outra".repeat(18) + "x".repeat(5),
  "um caractere repetido": "a".repeat(20),
  "trecho repetido": "abc1".repeat(5),
  "só espaços": " ".repeat(20),
  "emoji repetido": "🔑".repeat(15),
  "sequência de números": "123456789012345",
  "sequência de números com espaços": "1234 5678 9012 3456",
  "sequência do teclado": "qwertyuiopasdfgh",
  "sequência do alfabeto com separadores": "abcd-efgh-ijkl-mnop",
  "nome do produto e números": "PlugNotas 2026 Painel",
  "só palavras do contexto, com acento": "Painel Técnico NFSe 2026"
};
const ACEITAS = ["cavalo bateria grampo correto", "minha frase de acesso ao painel", "Ação é maçã com pão 47!", "🦉🌵🚲🎻🍋🧭🪁🌊🔭🧩🎈🌙🍄🪴🛶"];
const aceitasPorEngano = Object.entries(RECUSADAS).filter(([, senha]) => problemaNaSenhaDoCofre(senha) === "").map(([nome]) => nome);
conferir("senhas curtas, longas demais, repetidas, em sequência ou só com o nome do produto são recusadas", aceitasPorEngano.length === 0, aceitasPorEngano.join(", "));
const recusadasPorEngano = ACEITAS.filter((senha) => problemaNaSenhaDoCofre(senha) !== "");
conferir("frases sem regra de composição são aceitas: sem exigir número, maiúscula ou símbolo", recusadasPorEngano.length === 0, recusadasPorEngano.join(", "));
conferir("mensagens dizem o mínimo e orientam a usar uma frase",
  problemaNaSenhaDoCofre("curta").includes("pelo menos 15 caracteres") && problemaNaSenhaDoCofre("curta").includes("frase")
  && problemaNaSenhaDoCofre("a".repeat(300)).includes("até 256") && problemaNaSenhaDoCofre("a".repeat(20)).includes("fácil de adivinhar"));
conferir("mensagens sem travessão", !/[–—]/.test([problemaNaSenhaDoCofre("x"), problemaNaSenhaDoCofre("a".repeat(300)), problemaNaSenhaDoCofre("a".repeat(20))].join()));

console.log(falhas === 0 ? "\nTodos os testes do cofre passaram." : `\n${falhas} teste(s) falharam.`);
process.exit(falhas === 0 ? 0 : 1);
