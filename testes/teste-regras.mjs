import { readFileSync } from "node:fs";
import { NOMES_DOS_OPERADORES } from "../js/analise/condicoes.js";
import { criarContexto, esquemaDaNota, leiauteDoEsquema } from "../js/analise/contexto.js";
import { analisarPeloDePara } from "../js/analise/de-para.js";
import { aplicarRegrasDeclarativas, TIPOS_DE_REGRA } from "../js/analise/regras-declarativas.js";
import { juntarLeiaute } from "../js/leiautes.js";

let falhas = 0;
const conferir = (titulo, condicao, extra = "") => {
  if (condicao) console.log(`  ok   ${titulo}`);
  else { console.log(`  FALHA ${titulo} ${extra}`); falhas++; }
};

const ler = (nome) => JSON.parse(readFileSync(`./definicoes/${nome}.json`, "utf8"));
const plugnotas = ler("plugnotas-nacional");
const { regras } = ler("regras-validacao");
const leiautes = { "1.01": juntarLeiaute(ler("nacional-101"), plugnotas), "1.02": juntarLeiaute(ler("nacional-102"), plugnotas) };
const ESQUEMAS = { "1.01": "", "1.02": "RTC009" };
const RAIZ = "NFSe/infNFSe/DPS/infDPS/";

const contextoCom = (lista, esquema) => criarContexto({ regras: { regras: lista }, leiautes }, esquema);
function achadosDe(conferencia, lista, nota) {
  const achados = [];
  conferencia(nota, contextoCom(lista, esquemaDaNota(nota)), (item) => achados.push(item));
  return achados;
}
const aplicar = (regra, nota) => achadosDe(aplicarRegrasDeclarativas, [{ id: "teste", severidade: "erro", titulo: "Teste", mensagem: "Mensagem.", fonte: "Fonte", ...regra }], nota);
const campos = (achados) => achados.map(({ campo }) => campo).join();

function montar(valores) {
  const nota = {};
  Object.entries(valores).forEach(([caminho, valor]) => {
    const partes = caminho.replace(/\[(\d+)\]/g, ".$1").split(".");
    partes.reduce((alvo, parte, posicao) => {
      if (posicao === partes.length - 1) alvo[parte] = valor;
      else alvo[parte] ??= /^\d+$/.test(partes[posicao + 1]) ? [] : {};
      return alvo[parte];
    }, nota);
  });
  return nota;
}

console.log("\n== condições: quando e salvo ==");
const quando = (condicao, nota) => aplicar({ campo: "servico[].marca", tipo: "proibido", quando: [condicao] }, nota).length > 0;
const comCodigo = (codigo) => montar({ "servico[0].marca": "x", "servico[0].codigo": codigo });
const condicoes = [
  ["em compara sem zero à esquerda, número ou texto", { campo: "servico[].codigo", em: ["04"] }, [4, "4", "04", "0004"], ["40", 40, "", null]],
  ["em ignora a pontuação do código", { campo: "servico[].codigo", em: ["990501"] }, ["99.05.01", 990501], ["99.05.02"]],
  ["em com texto ignora caixa e espaço", { campo: "servico[].codigo", em: ["BR"] }, ["br", " BR "], ["AR"]],
  ["foraDe só vale com o campo preenchido", { campo: "servico[].codigo", foraDe: [0] }, [1, "5"], [0, "0", "0.00", "", null]],
  ["comecaCom completa os 6 dígitos do código", { campo: "servico[].codigo", comecaCom: ["02"] }, ["020101", 20101, "02.01.01"], ["200101", "990201"]],
  ["comecaCom com subitem", { campo: "servico[].codigo", comecaCom: ["9903", "12"] }, ["990301", "120101"], ["990101", "", null]],
  ["naoComecaCom só vale com o campo preenchido", { campo: "servico[].codigo", naoComecaCom: ["9905"] }, ["010101"], ["990501", "", null]],
  ["aPartirDe compara data ISO", { campo: "servico[].codigo", aPartirDe: "2026-01-01" }, ["2026-01-01", "2026-05-02T10:00:00"], ["2025-12-31", "01/01/2027", 20270101]],
  ["informado true", { campo: "servico[].codigo", informado: true }, ["1", 0, false], ["", null, {}]],
  ["informado false", { campo: "servico[].codigo", informado: false }, ["", null], ["1", 0]]
];
condicoes.forEach(([titulo, condicao, valem, naoValem]) => {
  const errados = [...valem.filter((valor) => !quando(condicao, comCodigo(valor))), ...naoValem.filter((valor) => quando(condicao, comCodigo(valor)))];
  conferir(titulo, errados.length === 0, JSON.stringify(errados));
});
conferir("igualAoCampo compara com outro campo da nota", quando({ campo: "servico[].codigo", igualAoCampo: "cidade.codigo" }, { ...comCodigo("4115200"), cidade: { codigo: 4115200 } })
  && !quando({ campo: "servico[].codigo", igualAoCampo: "cidade.codigo" }, { ...comCodigo("4115200"), cidade: { codigo: 4106902 } })
  && !quando({ campo: "servico[].codigo", igualAoCampo: "cidade.codigo" }, comCodigo("4115200")));
const doisServicos = montar({ "servico[0].marca": "x", "servico[0].codigo": "990501", "servico[1].marca": "x", "servico[1].codigo": "010101" });
const noServico9905 = { campo: "servico[].codigo", comecaCom: ["9905"] };
conferir("a condição vale no mesmo item da lista", campos(aplicar({ campo: "servico[].marca", tipo: "proibido", quando: [noServico9905] }, doisServicos)) === "servico[0].marca");
conferir("todas as condições de quando precisam valer", aplicar({ campo: "servico[].marca", tipo: "proibido", quando: [noServico9905, { campo: "servico[].codigo", em: ["1"] }] }, doisServicos).length === 0);
conferir("salvo tira a regra do item em que qualquer condição vale",
  campos(aplicar({ campo: "servico[].marca", tipo: "proibido", salvo: [{ campo: "servico[].codigo", em: ["1"] }, noServico9905] }, doisServicos)) === "servico[1].marca");

console.log("\n== tipos de regra ==");
const listas = { "servico[0].lista[0].tipo": "99", "servico[0].lista[1].tipo": "99", "servico[0].lista[1].descricao": "x", "servico[0].lista[2].tipo": "1" };
conferir("obrigatorio cobra cada item da lista mais interna", campos(aplicar({ campo: "servico[].lista[].descricao", tipo: "obrigatorio" }, montar(listas)))
  === "servico[0].lista[0].descricao,servico[0].lista[2].descricao");
conferir("obrigatorio com quando cobra só o item em que a condição vale",
  campos(aplicar({ campo: "servico[].lista[].descricao", tipo: "obrigatorio", quando: [{ campo: "servico[].lista[].tipo", em: ["99"] }] }, montar(listas))) === "servico[0].lista[0].descricao");
conferir("obrigatorio sem nenhum item aponta o caminho da regra", campos(aplicar({ campo: "servico[].codigo", tipo: "obrigatorio" }, {})) === "servico[].codigo");
conferir("obrigatorio com quando e sem item não aponta nada", aplicar({ campo: "servico[].lista[].descricao", tipo: "obrigatorio", quando: [{ campo: "servico[].codigo", informado: true }] }, comCodigo("1")).length === 0);
conferir("obrigatorio: grupo vazio conta como ausente", campos(aplicar({ campo: "servico[].grupo", tipo: "obrigatorio" }, montar({ "servico[0].grupo": { valor: "" }, "servico[1].grupo": { valor: 0 } }))) === "servico[0].grupo");
conferir("proibido e aviso ignoram campo vazio e apontam o informado", ["proibido", "aviso"].every((tipo) =>
  campos(aplicar({ campo: "servico[].marca", tipo }, montar({ "servico[0].marca": "", "servico[1].marca": 0 }))) === "servico[1].marca"));
conferir("umDeles aceita qualquer uma das alternativas", aplicar({ campo: "tomador", tipo: "umDeles", alternativas: ["a", "b"] }, { tomador: { b: 0 } }).length === 0
  && campos(aplicar({ campo: "tomador", tipo: "umDeles", alternativas: ["a", "b"] }, { tomador: { c: 1 } })) === "tomador.a ou b");
conferir("soUmDeles aponta as alternativas informadas juntas",
  campos(aplicar({ campo: "servico[]", tipo: "soUmDeles", alternativas: ["a", "b", "c"] }, { servico: [{ a: 1, c: { d: 2 } }, { a: 1, b: "" }, { b: 1 }] })) === "servico[0].a e c");
const limite = (valor, teto) => aplicar({ campo: "servico[].lista[].valor", tipo: "limite", ate: "servico[].teto" }, montar({ "servico[0].lista[0].valor": valor, "servico[0].teto": teto }));
conferir("limite compara números e datas com outro campo do mesmo serviço", limite(10.01, 10).length === 1 && limite(10, "10").length === 0
  && limite("2026-02-01", "2026-01-31").length === 1 && limite("2026-01-31", "2026-01-31T23:00:00").length === 0);
conferir("limite sem o outro campo, ou com tipos diferentes, não confere", [undefined, "", "2026-01-31"].every((teto) => limite(10, teto).length === 0));
conferir("limite diz o valor informado e o limite", limite(10.01, 10)[0].detalhe === "Mensagem. Valor informado: 10.01. Limite: 10, em servico[0].teto.", limite(10.01, 10)[0].detalhe);
const faixa = (extra, valor) => aplicar({ campo: "servico[].marca", tipo: "faixa", ...extra }, { servico: [{ marca: valor }] }).length;
conferir("faixa com mínimo, máximo e acimaDe", faixa({ minimo: 0, maximo: 100 }, 0) === 0 && faixa({ minimo: 0, maximo: 100 }, 100.01) === 1
  && faixa({ acimaDe: 0 }, 0) === 1 && faixa({ acimaDe: 0 }, 0.01) === 0 && faixa({ minimo: 0 }, "abc") === 1);
conferir("quando também filtra as conferências de valor", aplicar({ campo: "servico[].marca", tipo: "enumerado", valores: ["a"], quando: [noServico9905] }, doisServicos).length === 1);

console.log("\n== regra do Anexo I citada pelo código ==");
const doAnexo = { campo: "servico[].iss.aliquota", tipo: "faixa", maximo: 5, codigo: "E0595", tags: [`${RAIZ}valores/trib/tribMun/pAliq`], mensagem: "", fonte: "" };
const [citada] = aplicar(doAnexo, { servico: [{ iss: { aliquota: 6 } }] });
conferir("o achado traz o texto oficial, a fonte com o leiaute e o escopo", citada?.detalhe === "Regra E0595: \"Não é permitido informar alíquota superior a 5%.\" Valor informado: 6."
  && citada.fonte === "Anexo I 1.01 (regra E0595 de pAliq)" && citada.escopo.includes("Nacional"), JSON.stringify(citada));
conferir("mensagem e fonte da regra completam a citação", aplicar({ ...doAnexo, mensagem: "Complemento.", fonte: "{documentacao}" }, { servico: [{ iss: { aliquota: 6 } }] })
  .every((item) => item.detalhe.includes("superior a 5%.\" Complemento. Valor") && item.fonte.startsWith("Anexo I 1.01 (regra E0595 de pAliq); Documentação da API do PlugNotas (")));
const longa = aplicar({ campo: "servico[].marca", tipo: "proibido", codigo: "E0435", tags: [`${RAIZ}valores/vAjusteBC`], mensagem: "Fim.", fonte: "" }, { versaoEsquema: "RTC009", servico: [{ marca: 1 }] })[0].detalhe;
conferir("texto oficial longo é cortado numa palavra e marcado", longa.endsWith(" [...]\" Fim.") && longa.length < 480 && longa.includes("tribISSQN tem que ser igual a 1"), longa);
conferir("código que a tag não tem no leiaute tira a regra", aplicar({ ...doAnexo, codigo: "E0001" }, { servico: [{ iss: { aliquota: 6 } }] }).length === 0);
conferir("leiautes limita a regra", aplicar({ ...doAnexo, leiautes: ["1.02"] }, { servico: [{ iss: { aliquota: 6 } }] }).length === 0
  && aplicar({ ...doAnexo, leiautes: ["1.02"] }, { versaoEsquema: "RTC009", servico: [{ iss: { aliquota: 6 } }] }).length === 1);
const semMarca = { campo: "servico[].marca", tipo: "proibido", codigo: "E0927", tags: [`${RAIZ}IBSCBS/imovel`], mensagem: "", fonte: "" };
conferir("regra sem marca de execução diz isso no achado, com o item da NT 009", aplicar(semMarca, { versaoEsquema: "RTC009", servico: [{ marca: 1 }] })
  .every((item) => item.detalhe.endsWith("O Anexo I não diz onde a regra é executada.") && item.item === "2.6"));
const repetida = (trecho) => aplicar({ ...semMarca, codigo: "E0949", trecho, tags: [`${RAIZ}IBSCBS/imovel/gUnidImob/gAjusteBCLocImoveis/xTpAjusteBCLocImoveis`] }, { versaoEsquema: "RTC009", servico: [{ marca: 1 }] })[0]?.detalhe;
conferir("trecho escolhe entre regras de mesmo código na mesma tag", repetida("= 99").includes("deve ser informada quando") && repetida("diferente de 99").includes("não deve ser informada quando"));

console.log("\n== conferência pela documentação da API ==");
const foraDaLista = (lista) => achadosDe(analisarPeloDePara, lista, { servico: [{ iss: { tipoTributacao: 77 } }] }).filter(({ titulo }) => titulo.startsWith("Valor fora dos aceitos")).length;
const propria = { id: "x", campo: "servico[].iss.tipoTributacao", tipo: "enumerado", valores: [1] };
conferir("campo com regra própria não é conferido de novo; com regra condicional, é", foraDaLista([]) === 1 && foraDaLista([propria]) === 0
  && foraDaLista([{ ...propria, quando: [{ campo: "servico[].codigo", em: ["1"] }] }]) === 1);

console.log("\n== regras publicadas ==");
const doCatalogo = (titulo, invalida) => {
  const recusadas = regras.filter(invalida).map(({ id }) => id);
  conferir(titulo, recusadas.length === 0, recusadas.join(", "));
};
doCatalogo("id único", ({ id }) => regras.filter((regra) => regra.id === id).length > 1);
doCatalogo("tipo conhecido, severidade e título", ({ tipo, severidade, titulo }) => !TIPOS_DE_REGRA.includes(tipo) || !["erro", "alerta", "informacao"].includes(severidade) || !titulo);
doCatalogo("fonte ou código do Anexo I, e mensagem quando não há código", ({ fonte, codigo, mensagem }) => !codigo && !(fonte && mensagem));
doCatalogo("cada condição com campo e um operador conhecido", ({ quando: exigidas = [], salvo = [] }) => [...exigidas, ...salvo].some(({ campo, ...operadores }) =>
  !campo || Object.keys(operadores).length !== 1 || !NOMES_DOS_OPERADORES.includes(Object.keys(operadores)[0])));
doCatalogo("leiautes entre os gerados", ({ leiautes: declarados = [] }) => declarados.some((versao) => !leiautes[versao]));
const oficialNo = (versao, regra) => contextoCom([{ ...regra, leiautes: undefined }], ESQUEMAS[versao]).regrasDeclarativas[0];
const comCodigoOficial = regras.filter(({ codigo }) => codigo);
const semTexto = comCodigoOficial.flatMap((regra) => (regra.leiautes || Object.keys(leiautes)).filter((versao) => !oficialNo(versao, regra)).map((versao) => `${regra.id} no ${versao}`));
conferir("todo código citado existe na tag, em cada leiaute declarado", semTexto.length === 0, semTexto.join(", "));
const textoOficial = (versao, regra) => oficialNo(versao, { ...regra, mensagem: "" }).mensagem;
const comTextoDiferente = comCodigoOficial.filter((regra) => !regra.leiautes && textoOficial("1.01", regra) !== textoOficial("1.02", regra)).map(({ id }) => id);
conferir("regra que vale nos dois leiautes tem o mesmo texto oficial nos dois", comTextoDiferente.length === 0, comTextoDiferente.join(", "));
const execucoes = comCodigoOficial.flatMap((regra) => (regra.leiautes || Object.keys(leiautes)).map((versao) => {
  const { tags: [chave] } = oficialNo(versao, regra);
  const oficial = leiautes[versao].porChave.get(chave).regras.find(({ codigo, regra: texto }) => codigo === regra.codigo && texto.includes(regra.trecho || ""));
  return { regra, execucao: oficial.execucao, desligada: oficial.desligadaEm };
}));
conferir("nenhuma regra citada é só do ADN, não executada ou desligada", execucoes.every(({ execucao, desligada }) => !desligada && [undefined, "semMarca"].includes(execucao)));
conferir("regra sem marca de execução só vira erro com a documentação da API", execucoes.every(({ regra, execucao }) =>
  execucao !== "semMarca" || regra.severidade !== "erro" || regra.fonte?.includes("{documentacao}")));

console.log("\n== cada regra publicada, com JSON fictício ==");
const CASOS = {
  "prestador-documento-obrigatorio": ["", { "prestador.razaoSocial": "x" }, { "prestador.cpfCnpj": "29062609000177" }],
  "prestador-documento-digitos": ["", { "prestador.cpfCnpj": "123" }, { "prestador.cpfCnpj": "12345678909" }],
  "servico-codigo-obrigatorio": ["", { "servico[0].discriminacao": "x" }, { "servico[0].codigo": "010101" }],
  "servico-codigo-digitos": ["", { "servico[0].codigo": "01.01" }, { "servico[0].codigo": "01.01.01" }],
  "servico-valor-obrigatorio": ["", { "servico[0].codigo": "010101" }, { "servico[0].valor.servico": 10 }],
  "descricao-obrigatoria": ["", { "servico[0].codigo": "010101" }, { "servico[0].discriminacao": "x" }],
  "prestador-cidade-digitos": ["", { "prestador.endereco.codigoCidade": "411520" }, { "prestador.endereco.codigoCidade": "4115200" }],
  "tomador-cidade-digitos": ["", { "tomador.endereco.codigoCidade": "411520" }, { "tomador.endereco.codigoPais": "US" }],
  "prestador-cep-digitos": ["", { "prestador.endereco.cep": "8701", "prestador.endereco.codigoPais": "1058" }, { "prestador.endereco.codigoPais": "PT" }],
  "tomador-cep-digitos": ["", { "tomador.endereco.cep": "8701", "tomador.endereco.codigoPais": "BR" }, { "tomador.endereco.codigoCidade": "9999999" }],
  "tomador-sem-identificacao": ["", { "tomador.razaoSocial": "x" }, { "tomador.naoNif": "0" }],
  "iss-tributacao-valores": ["", { "servico[0].iss.tipoTributacao": 10 }, { "servico[0].iss.tipoTributacao": "0" }],
  "iss-exigibilidade-valores": ["", { "servico[0].iss.exigibilidade": 8 }, { "servico[0].iss.exigibilidade": 1 }],
  "suspensao-exige-processo": ["", { "servico[0].iss.exigibilidade": 6 }, { "servico[0].iss.processoSuspensao": "123" }],
  "imunidade-sem-tipo": ["", { "servico[0].iss.tipoTributacao": 2 }, { "servico[0].iss.tipoImunidade": 0 }],
  "ibscbs-indop-digitos": ["", { "servico[0].ibscbs.codigoOperacao": "1003" }, { "servico[0].ibscbs.codigoOperacao": "100301" }],
  "ibscbs-cst-digitos": ["", { "servico[0].ibscbs.valores.tributacao.cst": "0" }, { "servico[0].ibscbs.valores.tributacao.cst": "000" }],
  "ibscbs-cct-digitos": ["", { "servico[0].ibscbs.valores.tributacao.cct": "1" }, { "servico[0].ibscbs.valores.tributacao.cct": "000001" }]
};
const semCaso = regras.filter(({ id }) => !CASOS[id]).map(({ id }) => id);
conferir("toda regra publicada tem um JSON que dispara e um que não dispara", semCaso.length === 0 && Object.keys(CASOS).every((id) => regras.some((regra) => regra.id === id)), semCaso.join(", "));
regras.filter(({ id }) => CASOS[id]).forEach((regra) => {
  const [versaoEsquema, comDefeito, correcao] = CASOS[regra.id];
  const acusa = (valores) => achadosDe(aplicarRegrasDeclarativas, regras, montar({ versaoEsquema, ...valores })).filter(({ titulo }) => titulo === regra.titulo);
  const [antes, depois] = [acusa(comDefeito), acusa({ ...comDefeito, ...correcao })];
  const leiaute = leiauteDoEsquema(versaoEsquema);
  conferir(`${regra.id} (${leiaute})`, antes.length === 1 && antes[0].severidade === regra.severidade && depois.length === 0
    && !/[{}]|undefined/.test(`${antes[0].detalhe} ${antes[0].fonte}`) && antes[0].tags.every((chave) => leiautes[leiaute].porChave.has(chave)),
  JSON.stringify([antes, depois]));
});

console.log(falhas === 0 ? "\nTeste das regras do validador passou." : `\n${falhas} teste(s) falharam.`);
process.exit(falhas === 0 ? 0 : 1);
