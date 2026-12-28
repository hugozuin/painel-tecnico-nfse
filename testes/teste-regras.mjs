import { readFileSync } from "node:fs";
import { analisarEmissao } from "../js/analise.js";
import { tiposDaExcecao } from "../js/analise/ajuste-bc.js";
import { detalhesPorCobranca } from "../js/analise/condominio.js";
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
const completo = aplicar({ campo: "servico[].grupo", tipo: "completo", campos: ["a", "b", "c"], tags: ["tagA", "tagB", "tagC"] }, { servico: [{ grupo: { a: 1, c: 0 } }, { grupo: {} }, {}] });
conferir("completo aponta cada campo que falta no grupo informado, com a tag dele", campos(completo) === "servico[0].grupo.b" && completo[0].tags.join() === "tagB", JSON.stringify(completo));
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
const tagsDoCampo = (versao, campo) => leiautes[versao].entradas.filter(({ plugnotas: ligacao }) => ligacao?.json?.includes(campo)).map(({ caminho, tag }) => `${caminho}${tag}`);
doCatalogo("completo: a tag de cada campo é a que ele preenche", ({ tipo, campo, campos: exigidos, tags, leiautes: declarados = Object.keys(leiautes) }) => tipo === "completo"
  && !exigidos.every((nome, posicao) => declarados.every((versao) => tagsDoCampo(versao, `${campo}.${nome}`).includes(tags[posicao]))));
doCatalogo("leiautes entre os gerados", ({ leiautes: declarados = [] }) => declarados.some((versao) => !leiautes[versao]));
const oficialNo = (versao, regra) => contextoCom([{ ...regra, leiautes: undefined }], ESQUEMAS[versao]).regrasDeclarativas[0];
const comCodigoOficial = regras.filter(({ codigo }) => codigo);
const semTexto = comCodigoOficial.flatMap((regra) => (regra.leiautes || Object.keys(leiautes)).filter((versao) => !oficialNo(versao, regra)).map((versao) => `${regra.id} no ${versao}`));
conferir("todo código citado existe na tag, em cada leiaute declarado", semTexto.length === 0, semTexto.join(", "));
const textoOficial = (versao, regra) => oficialNo(versao, { ...regra, mensagem: "" }).mensagem;
const comTextoDiferente = comCodigoOficial.filter((regra) => !regra.leiautes && textoOficial("1.01", regra) !== textoOficial("1.02", regra)).map(({ id }) => id);
conferir("regra que vale nos dois leiautes tem o mesmo texto oficial nos dois", comTextoDiferente.length === 0, comTextoDiferente.join(", "));
const restritaSemMotivo = comCodigoOficial.filter(({ leiautes: declarados }) => declarados?.length === 1).filter((regra) => {
  const outro = Object.keys(leiautes).find((versao) => !regra.leiautes.includes(versao));
  return oficialNo(outro, regra) && textoOficial(outro, regra) === textoOficial(regra.leiautes[0], regra);
}).map(({ id }) => id);
conferir("regra de um leiaute só não existe igual no outro", restritaSemMotivo.length === 0, restritaSemMotivo.join(", "));
const execucoes = comCodigoOficial.flatMap((regra) => (regra.leiautes || Object.keys(leiautes)).map((versao) => {
  const { tags: [chave] } = oficialNo(versao, regra);
  const oficial = leiautes[versao].porChave.get(chave).regras.find(({ codigo, regra: texto }) => codigo === regra.codigo && texto.includes(regra.trecho || ""));
  return { regra, execucao: oficial.execucao, desligada: oficial.desligadaEm };
}));
conferir("nenhuma regra citada é só do ADN, não executada ou desligada", execucoes.every(({ execucao, desligada }) => !desligada && [undefined, "semMarca"].includes(execucao)));
conferir("regra sem marca de execução só vira erro com a documentação da API", execucoes.every(({ regra, execucao }) =>
  execucao !== "semMarca" || regra.severidade !== "erro" || regra.fonte?.includes("{documentacao}")));

console.log("\n== cada regra publicada, com JSON fictício ==");
const CODIGO = "servico[0].codigo";
const NBS = "servico[0].codigoNbs";
const IBS = "servico[0].ibscbs";
const INDOP = `${IBS}.codigoOperacao`;
const COBRANCA = `${IBS}.condominio.cobrancas[0]`;
const DETALHE = `${COBRANCA}.detalhes[0]`;
const VENCIMENTO = `${IBS}.condominio.dataVencimentoOriginal`;
const MUNICIPIO = `${IBS}.imovel.codigoMunicipio`;
const LOCACAO = `${IBS}.imovel.locacao`;
const UNIDADE = `${IBS}.imovel.unidadesImoveis[0]`;
const AJUSTE = `${UNIDADE}.ajustesBCLocImoveis[0]`;
const EXTERIOR = "servico[0].infExterior";
const EVENTO = "servico[0].evento";
const DOCUMENTO = `${IBS}.ajusteBC[0]`;
const TIPO_DE_OPERACAO = `${IBS}.tipoOperacao`;
const ENTE = `${IBS}.tipoEnteGovernamental`;
const REFERENCIADA = `${IBS}.referenciasNFSe[0].chave`;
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
  "emissao-fora-do-prestador": ["", { "emitente.tipo": 2 }, { "emitente.tipo": 1 }],
  "tomador-com-pais-zz": ["RTC009", { "tomador.endereco.codigoPais": "ZZ" }, { "tomador.endereco.codigoPais": "DE" }],
  "tomador-sem-identificacao": ["", { "tomador.razaoSocial": "x" }, { "tomador.naoNif": "0" }],
  "iss-tributacao-valores": ["", { "servico[0].iss.tipoTributacao": 10 }, { "servico[0].iss.tipoTributacao": "0" }],
  "iss-exigibilidade-valores": ["", { "servico[0].iss.exigibilidade": 8 }, { "servico[0].iss.exigibilidade": 1 }],
  "suspensao-exige-processo": ["", { "servico[0].iss.exigibilidade": 6 }, { "servico[0].iss.processoSuspensao": "123" }],
  "imunidade-sem-tipo": ["", { "servico[0].iss.tipoTributacao": 2 }, { "servico[0].iss.tipoImunidade": 0 }],
  "ibscbs-indop-digitos": ["", { "servico[0].ibscbs.codigoOperacao": "1003" }, { "servico[0].ibscbs.codigoOperacao": "100301" }],
  "ibscbs-cst-digitos": ["", { "servico[0].ibscbs.valores.tributacao.cst": "0" }, { "servico[0].ibscbs.valores.tributacao.cst": "000" }],
  "ibscbs-cct-digitos": ["", { "servico[0].ibscbs.valores.tributacao.cct": "1" }, { "servico[0].ibscbs.valores.tributacao.cct": "000001" }],
  "codigo-99-sem-rtc009": ["RTC007", { [CODIGO]: "99.03.01" }, { [CODIGO]: "990101" }],

  "condominio-ausente": ["RTC009", { [CODIGO]: "990501" }, { [VENCIMENTO]: "2026-12-10" }],
  "condominio-fora-do-9905": ["RTC009", { [CODIGO]: "010101", [VENCIMENTO]: "2026-12-10" }, { [CODIGO]: "99.05.01" }],
  "condominio-sem-imovel": ["RTC009", { [CODIGO]: "990501" }, { [MUNICIPIO]: 4115200 }],
  "cobranca-99-sem-descricao": ["RTC009", { [`${COBRANCA}.tipoCobranca`]: "99" }, { [`${COBRANCA}.descricaoCobranca`]: "Taxa" }],
  "cobranca-descricao-fora-do-99": ["RTC009", { [`${COBRANCA}.tipoCobranca`]: "01", [`${COBRANCA}.descricaoCobranca`]: "Taxa" }, { [`${COBRANCA}.tipoCobranca`]: "99" }],
  "detalhe-999-sem-descricao": ["RTC009", { [`${DETALHE}.tipoDetalhe`]: "999" }, { [`${DETALHE}.descricaoDetalhe`]: "Taxa" }],
  "detalhe-descricao-fora-do-999": ["RTC009", { [`${DETALHE}.tipoDetalhe`]: "001", [`${DETALHE}.descricaoDetalhe`]: "Taxa" }, { [`${DETALHE}.descricaoDetalhe`]: "" }],
  "cobranca-acima-do-servico": ["RTC009", { "servico[0].valor.servico": 100, [`${COBRANCA}.valorCobranca`]: 100.01 }, { [`${COBRANCA}.valorCobranca`]: 100 }],

  "imovel-em-servico-de-obra": ["", { [CODIGO]: "07.02.01", [`${IBS}.imovel.codigoCIB`]: "x" }, { [CODIGO]: "010101" }],
  "indop-de-imovel-sem-imovel-101": ["", { [CODIGO]: "010101", [INDOP]: "020301" }, { [INDOP]: "020401" }],
  "indop-de-imovel-sem-imovel-102": ["RTC009", { [CODIGO]: "010101", [INDOP]: "020401" }, { [MUNICIPIO]: 4115200 }],
  "imovel-com-outro-indop-101": ["RTC007", { [CODIGO]: "010101", [`${IBS}.imovel.codigoCIB`]: "x", [INDOP]: "020202" }, { [INDOP]: "020201" }],
  "imovel-com-outro-indop-102": ["RTC009", { [CODIGO]: "010101", [MUNICIPIO]: 4115200, [INDOP]: "100301" }, { [INDOP]: "020202" }],
  "indop-de-caracteristicas-especiais-na-locacao": ["RTC009", { [CODIGO]: "990302", [INDOP]: "020102" }, { [INDOP]: "020101" }],
  "imovel-sem-municipio": ["RTC009", { [`${UNIDADE}.codigoCIB`]: "x" }, { [MUNICIPIO]: 4115200 }],
  "indop-da-locacao": ["RTC009", { [CODIGO]: "990301", [INDOP]: "100301" }, { [INDOP]: "020101" }],
  "locacao-ausente": ["RTC009", { [CODIGO]: "990301" }, { [`${LOCACAO}.valorTotalOperacao`]: 100 }],
  "locacao-fora-do-9903": ["RTC009", { [CODIGO]: "990501", [`${LOCACAO}.valorTotalOperacao`]: 100 }, { [CODIGO]: "990305" }],
  "copropriedade-fora-da-faixa": ["RTC009", { [`${LOCACAO}.percentualCopropriedade`]: 100.01 }, { [`${LOCACAO}.percentualCopropriedade`]: 100 }],
  "unidades-ausentes": ["RTC009", { [INDOP]: "020101", [MUNICIPIO]: 4115200 }, { [`${UNIDADE}.codigoCIB`]: "x" }],
  "unidade-com-cib-e-endereco": ["RTC009", { [`${UNIDADE}.codigoCIB`]: "x", [`${UNIDADE}.endereco.cep`]: "87010000" }, { [`${UNIDADE}.codigoCIB`]: "" }],
  "ajuste-de-locacao-fora-do-9903": ["RTC009", { [CODIGO]: "990501", [`${AJUSTE}.tipoAjuste`]: "01" }, { [CODIGO]: "990301" }],
  "redutor-social-fora-do-residencial": ["RTC009", { [NBS]: "110022000", [`${AJUSTE}.tipoAjuste`]: "04" }, { [NBS]: "1.1002.10.00" }],
  "ajuste-de-locacao-com-outra-nbs": ["RTC009", { [NBS]: "110021100", [`${AJUSTE}.tipoAjuste`]: "03" }, { [NBS]: "110022000" }],
  "ajuste-de-locacao-99-sem-descricao": ["RTC009", { [`${AJUSTE}.tipoAjuste`]: "99" }, { [`${AJUSTE}.descricaoAjuste`]: "Taxa" }],
  "ajuste-de-locacao-descricao-fora-do-99": ["RTC009", { [`${AJUSTE}.tipoAjuste`]: "01", [`${AJUSTE}.descricaoAjuste`]: "Taxa" }, { [`${AJUSTE}.tipoAjuste`]: "99" }],
  "ajuste-de-locacao-acima-da-operacao": ["RTC009", { [`${LOCACAO}.valorTotalOperacao`]: 100, [`${AJUSTE}.valorAjuste`]: 101 }, { [`${AJUSTE}.valorAjuste`]: 100 }],

  "bens-moveis-ausentes": ["RTC009", { [CODIGO]: "990401" }, { [`${IBS}.bensMoveis[0].ncm`]: "84713012" }],
  "bens-moveis-fora-do-990401": ["RTC009", { [CODIGO]: "990301", [`${IBS}.bensMoveis[0].ncm`]: "84713012" }, { [CODIGO]: "990401" }],
  "bem-movel-sem-quantidade": ["RTC009", { [`${IBS}.bensMoveis[0].quantidade`]: 0 }, { [`${IBS}.bensMoveis[0].quantidade`]: 1 }],

  "compra-governamental-sem-tipo-de-operacao-101": ["", { [ENTE]: 1 }, { [TIPO_DE_OPERACAO]: 1 }],
  "compra-governamental-sem-tipo-de-operacao-102": ["RTC009", { [ENTE]: "4" }, { [TIPO_DE_OPERACAO]: "5" }],
  "servico-sem-tipo-de-operacao": ["RTC007", { [CODIGO]: "17.12.01", [INDOP]: "100301" }, { [TIPO_DE_OPERACAO]: 1 }],
  "tipo-de-operacao-nao-permitido-101": ["", { [CODIGO]: "010101", [TIPO_DE_OPERACAO]: 1 }, { [CODIGO]: "25.05.01" }],
  "tipo-de-operacao-nao-permitido-102": ["RTC009", { [CODIGO]: "250501", [TIPO_DE_OPERACAO]: 1 }, { [CODIGO]: "10.05.01" }],
  "tipo-de-operacao-sem-referencias": ["RTC009", { [TIPO_DE_OPERACAO]: 2 }, { [REFERENCIADA]: "9".repeat(50) }],
  "referencias-com-outro-tipo-de-operacao": ["", { [TIPO_DE_OPERACAO]: 4, [REFERENCIADA]: "9".repeat(50) }, { [TIPO_DE_OPERACAO]: "3" }],

  "comercio-exterior-incompleto": ["RTC009", { [EXTERIOR]: { modoPrestacao: 1, vinculoPrestacao: 0, tipoMoeda: "220" } }, { [`${EXTERIOR}.tipoMDIC`]: 0 }],
  "comercio-exterior-sem-valor": ["RTC007", { [`${EXTERIOR}.modoPrestacao`]: 1 }, { [`${EXTERIOR}.valorServicos`]: 100 }],
  "comercio-exterior-a-confirmar": ["", { [EXTERIOR]: { tipoFomentoPrestador: "01", tipoFomentoTomador: "01" } }, { [`${EXTERIOR}.tipoMovimentacaoBens`]: 1 }],
  "modo-de-prestacao-desconhecido": ["", { [`${EXTERIOR}.modoPrestacao`]: 0 }, { [`${EXTERIOR}.modoPrestacao`]: 1 }],
  "fomento-do-prestador-desconhecido": ["", { [`${EXTERIOR}.tipoFomentoPrestador`]: "00" }, { [`${EXTERIOR}.tipoFomentoPrestador`]: "01" }],
  "fomento-do-tomador-desconhecido": ["RTC009", { [`${EXTERIOR}.tipoFomentoTomador`]: "00" }, { [`${EXTERIOR}.tipoFomentoTomador`]: "10" }],
  "movimentacao-de-bens-desconhecida": ["RTC009", { [`${EXTERIOR}.tipoMovimentacaoBens`]: 0 }, { [`${EXTERIOR}.tipoMovimentacaoBens`]: 1 }],
  "importacao-sem-declaracao": ["", { [`${EXTERIOR}.tipoMovimentacaoBens`]: 2 }, { [`${EXTERIOR}.numeroDeclaracaoImp`]: "1" }],
  "importacao-sem-duimp": ["RTC009", { [`${EXTERIOR}.tipoMovimentacaoBens`]: 2 }, { [`${EXTERIOR}.numeroDUIMP`]: "1" }],
  "declaracao-sem-movimentacao": ["", { [`${EXTERIOR}.tipoMovimentacaoBens`]: 1, [`${EXTERIOR}.numeroDeclaracaoImp`]: "1" }, { [`${EXTERIOR}.tipoMovimentacaoBens`]: 2 }],
  "registro-sem-movimentacao": ["RTC007", { [`${EXTERIOR}.tipoMovimentacaoBens`]: 1, [`${EXTERIOR}.numeroRegistroExp`]: "1" }, { [`${EXTERIOR}.tipoMovimentacaoBens`]: 3 }],
  "duimp-sem-movimentacao": ["RTC009", { [`${EXTERIOR}.tipoMovimentacaoBens`]: 1, [`${EXTERIOR}.numeroDUIMP`]: "1" }, { [`${EXTERIOR}.tipoMovimentacaoBens`]: 2 }],
  "due-sem-movimentacao": ["RTC009", { [`${EXTERIOR}.tipoMovimentacaoBens`]: 1, [`${EXTERIOR}.numeroDUE`]: "1" }, { [`${EXTERIOR}.tipoMovimentacaoBens`]: 3 }],
  "exportacao-sem-registro": ["", { [`${EXTERIOR}.tipoMovimentacaoBens`]: 3 }, { [`${EXTERIOR}.numeroRegistroExp`]: "1" }],
  "exportacao-sem-due": ["RTC009", { [`${EXTERIOR}.tipoMovimentacaoBens`]: 3 }, { [`${EXTERIOR}.numeroDUE`]: "1" }],
  "modo-de-prestacao-que-mudou": ["RTC009", { [`${EXTERIOR}.modoPrestacao`]: 4 }, { [`${EXTERIOR}.modoPrestacao`]: 5 }],

  "evento-ausente-101": ["", { [CODIGO]: "120701" }, { [CODIGO]: "171001" }],
  "evento-ausente-102": ["RTC009", { [CODIGO]: "171001" }, { [`${EVENTO}.descricao`]: "Feira" }],
  "evento-fora-do-item-101": ["", { [CODIGO]: "171001", [`${EVENTO}.descricao`]: "Feira" }, { [CODIGO]: "990101" }],
  "evento-fora-do-item-102": ["RTC009", { [CODIGO]: "010101", [`${EVENTO}.descricao`]: "Feira" }, { [CODIGO]: "171001" }],
  "cidade-do-evento-fora-do-subitem": ["RTC009", { [CODIGO]: "120701", [`${EVENTO}.codigoCidade`]: "4115200" }, { [CODIGO]: "121301" }],
  "cidade-do-evento-igual-a-da-prestacao": ["RTC009", { [CODIGO]: "171001", [`${EVENTO}.codigoCidade`]: "4115200", "cidadePrestacao.codigo": 4115200 }, { "cidadePrestacao.codigo": "4106902" }],
  "cidade-do-evento-igual-a-do-prestador": ["RTC009", { [CODIGO]: "171001", [`${EVENTO}.codigoCidade`]: "4115200", "prestador.endereco.codigoCidade": "4115200" }, { "cidadePrestacao.codigo": "4106902" }],

  "ajuste-por-percentual-fora-da-faixa": ["RTC009", { [`${IBS}.percentualAjusteBCISSQN`]: 101 }, { [`${IBS}.percentualAjusteBCISSQN`]: 40 }],
  "ajuste-por-percentual-zerado": ["RTC009", { [`${IBS}.percentualAjusteBCISSQN`]: 0 }, { [`${IBS}.percentualAjusteBCISSQN`]: 0.01 }],
  "ajuste-por-percentual-e-valor": ["RTC009", { [`${IBS}.percentualAjusteBCISSQN`]: 40, [`${IBS}.valorAjusteBCISSQN`]: 10 }, { [`${IBS}.valorAjusteBCISSQN`]: "" }],
  "documento-com-ajuste-por-percentual": ["RTC009", { [`${DOCUMENTO}.tipoAjuste`]: "7", [`${IBS}.percentualAjusteBCISSQN`]: 40 }, { [`${DOCUMENTO}.tipoAjuste`]: "105" }],
  "documento-com-ajuste-por-valor": ["RTC009", { [`${DOCUMENTO}.tipoAjuste`]: "99", [`${IBS}.valorAjusteBCISSQN`]: 40 }, { [`${IBS}.valorAjusteBCISSQN`]: 0 }],
  "tipo-de-ajuste-do-item-6": ["RTC009", { [CODIGO]: "060101", [`${DOCUMENTO}.tipoAjuste`]: "2" }, { [`${DOCUMENTO}.tipoAjuste`]: "9" }],
  "ajuste-sem-descricao": ["RTC009", { [`${DOCUMENTO}.tipoAjuste`]: "199" }, { [`${DOCUMENTO}.descricaoAjuste`]: "Repasse" }],
  "ajuste-com-descricao-indevida": ["RTC009", { [`${DOCUMENTO}.tipoAjuste`]: "2", [`${DOCUMENTO}.descricaoAjuste`]: "Materiais" }, { [`${DOCUMENTO}.tipoAjuste`]: "99" }],
  "ajuste-acima-do-servico": ["RTC009", { "servico[0].valor.servico": 100, [`${DOCUMENTO}.valorAjusteAplicado`]: 101 }, { "servico[0].valor.servico": 101 }],
  "ajuste-acima-do-documento": ["RTC009", { [`${DOCUMENTO}.valorTotalDocumento`]: 50, [`${DOCUMENTO}.valorAjusteAplicado`]: 60 }, { [`${DOCUMENTO}.valorTotalDocumento`]: 60 }],
  "ajuste-com-mais-de-um-documento": ["RTC009", { [`${DOCUMENTO}.nacional.chave`]: "x", [`${DOCUMENTO}.fiscal.numero`]: "1" }, { [`${DOCUMENTO}.fiscal.numero`]: "" }],
  "documento-nacional-incompleto": ["RTC009", { [`${DOCUMENTO}.nacional.tipoChave`]: 1 }, { [`${DOCUMENTO}.nacional.chave`]: "9".repeat(50) }],
  "documento-fiscal-incompleto": ["RTC009", { [`${DOCUMENTO}.fiscal`]: { codigoCidade: "4115200", numero: "1" } }, { [`${DOCUMENTO}.fiscal.descricao`]: "Recibo" }],
  "documento-nao-fiscal-incompleto": ["RTC009", { [`${DOCUMENTO}.naoFiscal.numero`]: "1" }, { [`${DOCUMENTO}.naoFiscal.descricao`]: "Contrato" }],
  "ajuste-sem-documento-fiscal": ["RTC009", { [`${DOCUMENTO}.tipoAjuste`]: "103", [`${DOCUMENTO}.naoFiscal.numero`]: "1" }, { [`${DOCUMENTO}.tipoAjuste`]: "105" }],
  "ajuste-com-documento-fiscal-recente": ["RTC009", { [`${DOCUMENTO}.fiscal.numero`]: "1", [`${DOCUMENTO}.dataCompetencia`]: "2026-01-01" }, { [`${DOCUMENTO}.dataCompetencia`]: "2025-12-31" }],
  "ajuste-com-competencia-depois-da-emissao": ["RTC009", { [`${DOCUMENTO}.dataEmissao`]: "2026-11-30", [`${DOCUMENTO}.dataCompetencia`]: "2026-12-01" }, { [`${DOCUMENTO}.dataEmissao`]: "2026-12-01" }],
  "chave-9-sem-descricao": ["RTC009", { [`${DOCUMENTO}.nacional.tipoChave`]: 9 }, { [`${DOCUMENTO}.nacional.descricaoChave`]: "BP-e" }],
  "chave-de-nfse-fora-do-tamanho": ["RTC009", { [`${DOCUMENTO}.nacional.tipoChave`]: 1, [`${DOCUMENTO}.nacional.chave`]: "9".repeat(44) }, { [`${DOCUMENTO}.nacional.chave`]: "A".repeat(50) }],
  "chave-de-nfe-ou-cte-fora-do-tamanho": ["RTC009", { [`${DOCUMENTO}.nacional.tipoChave`]: 3, [`${DOCUMENTO}.nacional.chave`]: "9".repeat(50) }, { [`${DOCUMENTO}.nacional.chave`]: "9".repeat(44) }]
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

console.log("\n== regras conferidas em código, com JSON fictício ==");
const CNPJ = "29062609000177";
const NO_EXTERIOR = { codigoPais: "DE", cep: "10115", logradouro: "Rua", numero: "1", bairro: "Centro", descricaoCidade: "Berlim", estado: "Berlin" };
const PAGAMENTO = "servico[0].valor";
const TRIBUTACAO = "servico[0].iss.tipoTributacao";
const CST = `${IBS}.valores.tributacao`;
const comCst = (cst, resto = {}) => ({ [`${CST}.cst`]: cst, [`${CST}.cct`]: `${cst}001`, ...resto });
const DESTINATARIO = `${IBS}.destinatario`;
const FORNECEDOR = `${DOCUMENTO}.fornecedor`;
const locacao = (valores) => ({ [CODIGO]: "990301", [`${PAGAMENTO}.servico`]: 500, [LOCACAO]: { percentualCopropriedade: 50, valorTotalOperacao: 1000, ...valores } });
const condominio = (valores) => ({ [CODIGO]: "990501", [`${PAGAMENTO}.servico`]: 300, [`${IBS}.condominio`]: { cobrancas: [{ tipoCobranca: "01", valorCobranca: 200 }, { tipoCobranca: "02", valorCobranca: 100 }], ...valores } });
const desconto = (tipoDesconto) => condominio({ descontos: [{ tipoDesconto, valorDesconto: 10 }, { tipoDesconto, valorDesconto: 5.5 }] });
const importada = { "emitente.tipo": 2, "tomador.cpfCnpj": CNPJ, [EXTERIOR]: { modoPrestacao: 1 } };
const CASOS_EM_CODIGO = [
  ["E0433", "RTC009", { ...locacao(), [`${PAGAMENTO}.servico`]: 1000 }, { [`${PAGAMENTO}.servico`]: 500.01 }],
  ["E0434", "RTC009", { ...locacao({ valorDescontoIncondicionadoTotal: 100 }) }, { [`${PAGAMENTO}.descontoIncondicionado`]: 50 }],
  ["E0443", "RTC009", { ...locacao(), [`${PAGAMENTO}.descontoCondicionado`]: 10 }, { [`${LOCACAO}.valorDescontoCondicionadoTotal`]: 20 }],
  ["E0438", "RTC009", { ...condominio(), [`${PAGAMENTO}.servico`]: 300.02 }, { [`${PAGAMENTO}.servico`]: 299.99 }],
  ["E0456", "RTC009", desconto(1), { [`${PAGAMENTO}.descontoIncondicionado`]: 15.5 }],
  ["E0457", "RTC009", desconto("2"), { [`${PAGAMENTO}.descontoCondicionado`]: 15.5 }],
  ["E0977", "RTC009", { ...condominio(), [`${IBS}.condominio.cobrancas[1].tipoCobranca`]: "01" }, { [`${IBS}.condominio.cobrancas[1].tipoCobranca`]: "03" }],
  ["E0981", "RTC009", { [`${COBRANCA}.valorCobranca`]: 10, [`${COBRANCA}.detalhes`]: [{ valorDetalhe: 5 }, { valorDetalhe: 4.99 }] }, { [`${COBRANCA}.detalhes[1].valorDetalhe`]: 5 }],
  ["E0982", "RTC009", { [`${COBRANCA}.tipoCobranca`]: "03", [`${DETALHE}.tipoDetalhe`]: "001" }, { [`${DETALHE}.tipoDetalhe`]: "028" }],

  ["E0142", "RTC007", { "emitente.tipo": 2, "tomador.cpfCnpj": CNPJ, "prestador.nif": "X1" }, { "tomador.cpfCnpj": "12345678909" }],
  ["E0142", "RTC009", { "emitente.tipo": 3, "prestador.razaoSocial": "x" }, { "prestador.endereco": NO_EXTERIOR }],
  ["E0242", "", { "prestador.cpfCnpj": CNPJ, "tomador.codigoEstrangeiro": "X1" }, { "tomador.cpfCnpj": CNPJ }],
  ["E0242", "RTC009", { "tomador.naoNif": "1" }, { "tomador.endereco": NO_EXTERIOR }],
  ["E0298", "", { "prestador.cpfCnpj": CNPJ, "intermediario.nif": "X1" }, { "intermediario.endereco": NO_EXTERIOR }],
  ["E0298", "RTC009", { "prestador.cpfCnpj": CNPJ, "intermediario.nif": "X1" }, { "prestador.cpfCnpj": "12345678909" }],
  ["E0923", "RTC009", { [`${DESTINATARIO}.naoNif`]: 1 }, { [`${DESTINATARIO}.endereco`]: NO_EXTERIOR }],
  ["E0498", "RTC009", { [`${FORNECEDOR}.nif`]: "X1" }, { [`${FORNECEDOR}.endereco`]: NO_EXTERIOR }],
  ["E0113", "RTC009", { "emitente.tipo": 2, "prestador.endereco": NO_EXTERIOR }, { "prestador.nif": "X1" }],
  ["E0223", "", { "tomador.endereco": NO_EXTERIOR }, { "tomador.codigoEstrangeiro": "X1" }],
  ["E0281", "RTC009", { "intermediario.endereco": NO_EXTERIOR }, { "intermediario.codigoNif": "2" }],
  ["E1538", "RTC009", { [`${FORNECEDOR}.endereco`]: NO_EXTERIOR }, { [`${FORNECEDOR}.naoNif`]: 2 }],
  ["E0146", "RTC009", { "emitente.tipo": 2, "prestador.endereco": { codigoCidade: 9999999, codigoPais: "BR" } }, { "prestador.endereco.codigoPais": "PT" }],
  ["E0246", "", { "tomador.endereco": { codigoCidade: "9999999", codigoPais: "1058" } }, { "tomador.endereco.codigoPais": "PT" }],
  ["E0299", "RTC009", { "intermediario.endereco": { codigoCidade: "9999999", codigoPais: "br" } }, { "intermediario.endereco.codigoCidade": "4115200" }],
  ["E0499", "RTC009", { [`${FORNECEDOR}.endereco`]: { codigoCidade: "9999999", codigoPais: "BR" } }, { [`${FORNECEDOR}.endereco.codigoPais`]: "PT" }],
  ["E0226", "", { "tomador.naoNif": 0 }, { "tomador.naoNif": 1 }],
  ["E0286", "RTC009", { "intermediario.codigoNif": "0" }, { "intermediario.nif": "X1" }],
  ["E0490", "RTC009", { [`${FORNECEDOR}.naoNif`]: 0 }, { [`${FORNECEDOR}.cpfCnpj`]: CNPJ }],
  ["E0330", "", { [CODIGO]: "010101", "tomador.endereco": NO_EXTERIOR }, { [`${EXTERIOR}.modoPrestacao`]: 1 }],
  ["E0330", "RTC009", { [CODIGO]: "010101", [TRIBUTACAO]: 9 }, { [TRIBUTACAO]: 6 }],
  ["E0331", "", { [CODIGO]: "010101", "emitente.tipo": 2, "prestador.endereco": NO_EXTERIOR }, { "prestador.endereco": { codigoCidade: "4115200" } }],

  ["E0855", "RTC009", { [CODIGO]: "010101", "rps.competencia": "2026-10-01" }, { "rps.competencia": "2026-09-30" }, "alerta"],
  ["E0859", "RTC009", comCst("400", { [INDOP]: "100301" }), { [INDOP]: "" }],
  ["E0860", "RTC009", comCst("000"), { [INDOP]: "100301" }],
  ["E0901", "", comCst("000", { [INDOP]: "999999" }), { [INDOP]: "030103" }],
  ["E0901", "RTC009", comCst("000", { [INDOP]: "999999" }), { [INDOP]: "100301" }],
  ["E0958", "", comCst("000", { [`${CST}.cct`]: "000002" }), { [`${CST}.cct`]: "000001" }],
  ["E0958", "RTC009", comCst("011", { [`${CST}.cct`]: "011001" }), { [`${CST}.cct`]: "011003" }],
  ["E0959", "", comCst("000", { [`${CST}.cct`]: "200001" }), { [`${CST}.cst`]: "200" }],
  ["E0959", "RTC009", comCst("200", { [`${CST}.cct`]: "000001" }), { [`${CST}.cct`]: "200001" }],
  ["E0961", "RTC009", comCst("410", { [`${CST}.diferimento.percentualCBS`]: 10 }), { [`${CST}.cst`]: "000" }],

  ["E0435", "RTC009", { [TRIBUTACAO]: 3, [`${IBS}.percentualAjusteBCISSQN`]: 10 }, { [TRIBUTACAO]: 6 }],
  ["E0445", "RTC009", { "prestador.regimeTributarioEspecial": 1, [`${DOCUMENTO}.tipoAjuste`]: 7 }, { [`${DOCUMENTO}.tipoAjuste`]: "105" }],
  ["E0500", "RTC009", { [`${IBS}.valorAjusteBCIBSCBSComExt`]: 10 }, { [TRIBUTACAO]: 9 }],
  ["E0500", "RTC009", { ...importada, [TRIBUTACAO]: 9, [`${IBS}.valorAjusteBCIBSCBSComExt`]: 10 }, { [TRIBUTACAO]: 6 }],
  ["E0501", "RTC009", { [`${PAGAMENTO}.servico`]: 100, [`${IBS}.valorAjusteBCIBSCBSComExt`]: -100.01 }, { [`${IBS}.valorAjusteBCIBSCBSComExt`]: -100 }],
  ["E0532", "", { [CODIGO]: "990101", [TRIBUTACAO]: 6 }, { [CODIGO]: "010101" }],
  ["E0532", "RTC009", { [CODIGO]: "990301", [TRIBUTACAO]: 6 }, { [TRIBUTACAO]: 3 }]
];
const dadosDoValidador = { regras: ler("regras-validacao"), leiautes, ibscbs: ler("ibscbs"), situacao: ler("situacao-nt009") };
const analisar = (valores) => analisarEmissao(montar(valores), dadosDoValidador);
CASOS_EM_CODIGO.forEach(([codigo, versaoEsquema, comDefeito, correcao, severidade = "erro"]) => {
  const acusa = (valores) => analisar({ versaoEsquema, ...valores }).filter(({ detalhe }) => detalhe.startsWith(`Regra ${codigo}: `));
  const [antes, depois] = [acusa(comDefeito), acusa({ ...comDefeito, ...correcao })];
  const leiaute = leiauteDoEsquema(versaoEsquema);
  conferir(`${codigo} (${leiaute})${antes[0] ? `: ${antes[0].titulo}` : ""}`, antes.length === 1 && antes[0].severidade === severidade && depois.length === 0
    && !/[{}]|undefined|NaN/.test(`${antes[0].detalhe} ${antes[0].fonte}`) && antes[0].fonte.startsWith(`Anexo I ${leiaute} (regra ${codigo} de `)
    && antes[0].escopo.includes("Nacional") && antes[0].tags.every((chave) => leiautes[leiaute].porChave.has(chave)), JSON.stringify([antes, depois]));
});
const MODULOS_COM_CODIGO = ["ajuste-bc", "composicao", "condominio", "exterior", "prazo-ibscbs", "tabelas-ibscbs"];
const citados = MODULOS_COM_CODIGO.flatMap((modulo) => readFileSync(`js/analise/${modulo}.js`, "utf8").match(/\bE\d{4}\b/g));
const semCasoEmCodigo = [...new Set(citados)].filter((codigo) => !CASOS_EM_CODIGO.some(([doCaso]) => doCaso === codigo));
conferir("todo código citado nos módulos tem caso", semCasoEmCodigo.length === 0, semCasoEmCodigo.join(", "));

const achadosDoValidador = (valores) => analisar(valores).map(({ severidade, titulo, campo }) => `${severidade}: ${titulo} @ ${campo}`);
const comTitulo = (valores, titulo) => achadosDoValidador(valores).filter((texto) => texto.includes(`: ${titulo} @ `));
const contasNaTolerancia = [condominio({ cobrancas: [{ tipoCobranca: "01", valorCobranca: 300.01 }] }), locacao({ percentualCopropriedade: 33.33, valorTotalOperacao: 1500.15 })];
conferir("diferença de um centavo na conta fica na tolerância do leiaute", contasNaTolerancia.every((valores) => analisar({ versaoEsquema: "RTC009", ...valores }).every(({ detalhe }) => !/E0433|E0438/.test(detalhe))));
const semParteDaConta = [locacao({ valorTotalOperacao: "" }), condominio({ cobrancas: [{ tipoCobranca: "01" }] }), { ...condominio(), [`${PAGAMENTO}.servico`]: "" }, desconto(3)];
conferir("conta sem um dos valores não é conferida", semParteDaConta.every((valores) => analisar({ versaoEsquema: "RTC009", ...valores }).every(({ detalhe }) => !/E0433|E0438|E0456|E0457/.test(detalhe))));

console.log("\n== endereço no exterior ==");
const INCOMPLETO = "Endereço no exterior incompleto";
const doTomador = (endereco) => ({ "tomador.codigoEstrangeiro": "X1", "tomador.endereco": endereco });
Object.values(ESQUEMAS).forEach((versaoEsquema) => {
  const leiaute = leiauteDoEsquema(versaoEsquema);
  conferir(`endereço completo não tem achado (${leiaute})`, achadosDoValidador({ versaoEsquema, ...doTomador(NO_EXTERIOR) }).every((texto) => !texto.includes("tomador")),
    achadosDoValidador({ versaoEsquema, ...doTomador(NO_EXTERIOR) }).join("\n"));
  conferir(`o que a documentação exige é erro; o que só o XSD exige é alerta (${leiaute})`, comTitulo({ versaoEsquema, ...doTomador({ codigoPais: "DE" }) }, INCOMPLETO).join()
    === ["bairro", "cep", "logradouro", "numero"].map((campo) => `erro: ${INCOMPLETO} @ tomador.endereco.${campo}`)
      .concat(["descricaoCidade", "estado"].map((campo) => `alerta: ${INCOMPLETO} @ tomador.endereco.${campo}`)).join());
  const doDestinatario = analisar({ versaoEsquema, [`${DESTINATARIO}.codigoEstrangeiro`]: "X1", [`${DESTINATARIO}.endereco.codigoPais`]: "DE" }).filter(({ titulo }) => titulo === INCOMPLETO);
  conferir(`o endereço do destinatário usa a posição do leiaute (${leiaute})`, doDestinatario.length === 6
    && doDestinatario.every(({ tags: [chave] }) => leiautes[leiaute].porChave.has(chave) && chave.includes(leiaute === "1.01" ? "/IBSCBS/dest/end/" : "/infDPS/dest/end/")), JSON.stringify(doDestinatario));
});
conferir("cidade 9999999 indica o exterior e cobra o país", comTitulo(doTomador({ ...NO_EXTERIOR, codigoPais: "", codigoCidade: "9999999" }), INCOMPLETO).join() === `alerta: ${INCOMPLETO} @ tomador.endereco.codigoPais`);
conferir("código postal do exterior tem até 11 caracteres", comTitulo(doTomador({ ...NO_EXTERIOR, cep: "ABC 1234567" }), "Código postal do exterior acima do tamanho").length === 0
  && comTitulo(doTomador({ ...NO_EXTERIOR, cep: "ABC 12345678" }), "Código postal do exterior acima do tamanho").length === 1);
const NACIONAL = { codigoPais: "1058", codigoCidade: "4115200", cep: "87010000", logradouro: "Rua", numero: "1", bairro: "Centro", estado: "PR" };
conferir("endereço nacional não é conferido pelas tags do exterior", achadosDoValidador({ "tomador.cpfCnpj": CNPJ, "tomador.endereco": NACIONAL }).every((texto) => !texto.includes("tomador")));
conferir("UF fora da lista só é aceita no exterior", comTitulo({ "tomador.cpfCnpj": CNPJ, "tomador.endereco": { ...NACIONAL, estado: "Berlin" } }, "Valor fora dos aceitos pela documentação da API").length === 1);
conferir("endereço do emitente da nota não é conferido", comTitulo({ "prestador.cpfCnpj": CNPJ, "prestador.endereco": { codigoPais: "DE" } }, INCOMPLETO).length === 0);
const NO_FIM = "Operação com o exterior sem o grupo infExterior";
const soPelaCidade = analisar({ [CODIGO]: "010101", "cidadePrestacao.codigo": "9999999" }).filter(({ titulo }) => titulo === NO_FIM);
conferir("prestação no exterior só pela cidade é alerta e diz que falta confirmação", soPelaCidade.length === 1 && soPelaCidade[0].severidade === "alerta"
  && soPelaCidade[0].detalhe.endsWith("mas nenhuma fonte confirma que a API preenche cPaisPrestacao com ele."), JSON.stringify(soPelaCidade));
const comDoisMotivos = analisar({ [CODIGO]: "010101", [TRIBUTACAO]: 9, "intermediario.endereco": NO_EXTERIOR }).find(({ titulo }) => titulo === NO_FIM);
conferir("o achado diz cada motivo, com a fonte de cada um", comDoisMotivos.detalhe.endsWith("intermediario.endereco fica no exterior. Com iss.tipoTributacao = 9, a lib grava tribISSQN = 3.")
  && /^Anexo I 1\.01 \(regra E0330 de comExt\); Documentação da API do PlugNotas .+; Lib do PlugNotas \(/.test(comDoisMotivos.fonte), JSON.stringify(comDoisMotivos));
conferir("prestador identificado por NIF não precisa de CNPJ quando o emitente é outro", comTitulo({ ...importada, "prestador.nif": "X1" }, "CPF ou CNPJ do prestador ausente").length === 0
  && comTitulo({ "prestador.nif": "X1" }, "CPF ou CNPJ do prestador ausente").length === 1);
conferir("nota sem prestador emitida pelo tomador cobra o endereço dele", analisar({ versaoEsquema: "RTC009", ...importada }).some(({ campo, detalhe }) => campo === "prestador.endereco" && detalhe.startsWith("Regra E0142")));

console.log("\n== tipo de operação e NFS-e referenciadas ==");
const SEM_TIPO_NA_COMPRA = "Compra governamental sem o tipo de operação";
const SEM_TIPO_NO_SERVICO = "Serviço 10.05, 15.09, 17.12 ou 25.05 sem o tipo de operação";
const TIPO_INDEVIDO = "Tipo de operação fora dos casos permitidos";
const SEM_REFERENCIAS = "Tipo de operação 2 ou 3 sem NFS-e referenciadas";
const REFERENCIAS_INDEVIDAS = "NFS-e referenciadas sem o tipo de operação 2 ou 3";
const DO_TIPO_DE_OPERACAO = [SEM_TIPO_NA_COMPRA, SEM_TIPO_NO_SERVICO, TIPO_INDEVIDO, SEM_REFERENCIAS, REFERENCIAS_INDEVIDAS];
const LISTADOS_NO_101 = ["250501", "150901", "171201", "100501"];
const daOperacao = (versaoEsquema, valores) => analisar({ versaoEsquema, [INDOP]: "100301", ...valores }).map(({ titulo }) => titulo).filter((titulo) => DO_TIPO_DE_OPERACAO.includes(titulo)).join();
const porServico = (versaoEsquema, valores) => LISTADOS_NO_101.map((codigo) => daOperacao(versaoEsquema, { [CODIGO]: codigo, ...valores }));
const osQuatro = (titulo) => LISTADOS_NO_101.map(() => titulo).join("|");
[
  ["no 1.01, os quatro serviços da lista exigem o campo", porServico("", {}).join("|"), osQuatro(SEM_TIPO_NO_SERVICO)],
  ["no 1.01, os quatro serviços da lista aceitam o campo", porServico("RTC007", { [TIPO_DE_OPERACAO]: 1 }).join("|"), osQuatro("")],
  ["no 1.02, nenhum serviço exige o campo por si só", porServico("RTC009", {}).join("|"), osQuatro("")],
  ["no 1.02, só o 17.12 e o 10.05 aceitam o campo sem compra governamental", porServico("RTC009", { [TIPO_DE_OPERACAO]: 1 }).join("|"), [TIPO_INDEVIDO, TIPO_INDEVIDO, "", ""].join("|")],
  ["compra governamental em serviço da lista gera um achado só", daOperacao("", { [CODIGO]: "171201", [ENTE]: 1 }), SEM_TIPO_NA_COMPRA],
  ["compra governamental aceita o campo em serviço fora da lista", ["", "RTC009"].map((versao) => daOperacao(versao, { [CODIGO]: "010101", [ENTE]: 1, [TIPO_DE_OPERACAO]: 1 })).join(), ","],
  ["serviço da lista sem o grupo ibscbs não gera achado", daOperacao("", { [CODIGO]: "171201", [INDOP]: undefined }), ""],
  ["sem o código do serviço, a lista não é conferida", daOperacao("RTC009", { [TIPO_DE_OPERACAO]: 1 }), ""],
  ["referência sem o tipo de operação", daOperacao("RTC009", { [CODIGO]: "010101", [REFERENCIADA]: "9".repeat(50) }), REFERENCIAS_INDEVIDAS],
  ["referência sem a chave não conta como informada", daOperacao("RTC009", { [ENTE]: 1, [TIPO_DE_OPERACAO]: 3, [REFERENCIADA]: "" }), SEM_REFERENCIAS],
  ["tipo fora da tabela não decide sobre as referências", daOperacao("RTC009", { [ENTE]: 1, [TIPO_DE_OPERACAO]: 7, [REFERENCIADA]: "9".repeat(50) }), ""]
].forEach(([titulo, obtido, esperado]) => conferir(titulo, obtido === esperado, obtido));

console.log("\n== o texto oficial ainda diz o que o código confere ==");
const textoDaRegra = (versao, tag, codigo) => (leiautes[versao].porChave.get(`${RAIZ}${tag}`)?.regras.find((oficial) => oficial.codigo === codigo)?.regra || "").replace(/\s+/g, " ");
const doTexto = (versao, codigo, tag, trechos) => {
  const texto = textoDaRegra(versao, tag, codigo);
  conferir(`${codigo} (${versao})`, trechos.every((trecho) => texto.includes(trecho)), texto || "regra ausente");
};
const AMBOS = ["1.01", "1.02"];
const DOCUMENTO_NO_XML = "valores/vAjusteBC/documentos/docAjusteBC/fornec";
doTexto("1.02", "E0433", "valores/vServPrest/vServ", ["subitem 99.03", "vServ = pCopropriedade x vTotOper"]);
doTexto("1.02", "E0434", "valores/vDescCondIncond/vDescIncond", ["subitem 99.03", "vDescIncond = pCopropriedade x vDescIncondTot"]);
doTexto("1.02", "E0443", "valores/vDescCondIncond/vDescCond", ["subitem 99.03", "vDescCond = pCopropriedade x vDescCondTot"]);
doTexto("1.02", "E0438", "valores/vServPrest/vServ", ["subitem 99.05", "vServ = ∑ vCobranca"]);
doTexto("1.02", "E0456", "valores/vDescCondIncond/vDescIncond", ["subitem 99.05", "(tpDesconto) 1"]);
doTexto("1.02", "E0457", "valores/vDescCondIncond/vDescCond", ["subitem 99.05", "(tpDesconto) 2"]);
doTexto("1.02", "E0977", "IBSCBS/condominios/gCobranca/tpCobranca", ["mesmo tipo de cobrança mais de uma vez, exceto quando tpCobranca = 99"]);
doTexto("1.02", "E0981", "IBSCBS/condominios/gCobranca/vCobranca", ["igual ao somatório do valor detalhado"]);
const DETALHE_NO_XML = "IBSCBS/condominios/gCobranca/gDetCobranca/tpDetCobranca";
const tiposDeCobranca = leiautes["1.02"].porChave.get(`${RAIZ}IBSCBS/condominios/gCobranca/tpCobranca`).valores;
const detalhesAceitos = detalhesPorCobranca(textoDaRegra("1.02", DETALHE_NO_XML, "E0982"));
conferir("E0982 (1.02): cada tipo de cobrança do XSD tem os detalhes lidos do texto", tiposDeCobranca.length === 6 && detalhesAceitos.size === 6
  && tiposDeCobranca.every((tipo) => detalhesAceitos.get(String(Number(tipo)))?.includes("999")) && detalhesAceitos.get("1").join() === "1,2,3,4,5,6,18,35,36,999"
  && detalhesAceitos.get("99").join() === "999", JSON.stringify([...detalhesAceitos]));
doTexto("1.01", "E0142", "prest/end/endExt", ["NIF do prestador de serviço foi informado", "tpEmit = 2 ou 3", "identificado por CNPJ"]);
doTexto("1.02", "E0142", "prest/end/endExt", ["Se o emitente da NFS-e for o tomador ou intermedirio (tpEmit = 2 ou 3), então"]);
doTexto("1.01", "E0242", "toma/end/endExt", ["Se o NIF do tomador", "identificado por CNPJ"]);
doTexto("1.02", "E0242", "toma/end/endExt", ["Se o NIF ou cNaoNIF do tomador"]);
AMBOS.forEach((versao) => {
  doTexto(versao, "E0298", "interm/end/endExt", ["Se o NIF do intermediário", "identificado por CNPJ"]);
  [["E0113", "prest"], ["E0223", "toma"], ["E0281", "interm"]].forEach(([codigo, grupo]) => doTexto(versao, codigo, `${grupo}/NIF`, ["endereço no exterior", "então o NIF ou cNaoNIF"]));
  [["E0146", "prest"], ["E0246", "toma"], ["E0299", "interm"]].forEach(([codigo, grupo]) => doTexto(versao, codigo, `${grupo}/end/endExt/cPais`, ["diferente de Brasil"]));
  [["E0226", "toma"], ["E0286", "interm"]].forEach(([codigo, grupo]) => doTexto(versao, codigo, `${grupo}/cNaoNIF`, ["for 0, então a DPS deve ser rejeitada"]));
  doTexto(versao, "E0330", "serv/comExt", ["tpEmit = 1", "tomador do serviço", "intermediário do serviço ou cPaisPrestacao", "tribISSQN = 3"]);
  doTexto(versao, "E0331", "serv/comExt", ["tpEmit = 2", "tpEmit = 3", "endereço do prestador do serviço ou cPaisPrestacao"]);
});
doTexto("1.02", "E0923", "dest/end/endExt", ["Se o NIF ou cNaoNIF do destinatário"]);
doTexto("1.02", "E0498", `${DOCUMENTO_NO_XML}/end/endExt`, ["Se o NIF do fornecedor foi informado"]);
doTexto("1.02", "E0499", `${DOCUMENTO_NO_XML}/end/endExt/cPais`, ["diferente de Brasil"]);
doTexto("1.02", "E1538", `${DOCUMENTO_NO_XML}/NIF`, ["endereço no exterior", "então o NIF ou cNaoNIF"]);
doTexto("1.02", "E0490", `${DOCUMENTO_NO_XML}/cNaoNIF`, ["for 0, então a DPS deve ser rejeitada"]);
[["E0435", "tribISSQN tem que ser igual a 1"], ["E0445", "é diferente de 0"]].forEach(([codigo, trecho]) => {
  doTexto("1.02", codigo, "valores/vAjusteBC", [trecho]);
  conferir(`${codigo} (1.02): tipos da exceção lidos do texto`, tiposDaExcecao(textoDaRegra("1.02", "valores/vAjusteBC", codigo)).join() === "101,102,103,104,105,199");
});
doTexto("1.02", "E0500", "valores/vAjusteBC/vAjusteBCIBSCBSComExt", ["somente pode ser informado se tpEmit = 1 e tribISSQN = 3 ou tpEmit = 2 ou 3 e tribISSQN = 1"]);
doTexto("1.02", "E0501", "valores/vAjusteBC/vAjusteBCIBSCBSComExt", ["for negativo", "menor ou igual ao valor do serviço"]);
doTexto("1.01", "E0903", "IBSCBS/tpOper", ["se tpEnteGov for informado ou se o serviço prestado (cTribNac) corresponder", ": 25.05; 15.09; 17.12; 10.05."]);
doTexto("1.02", "E0903", "IBSCBS/tpOper", ["tpOper deve ser informado se tpEnteGov for informado."]);
[["1.01", ": 25.05; 15.09; 17.12; 10.05."], ["1.02", ": 17.12; 10.05."]].forEach(([versao, servicos]) => {
  doTexto(versao, "E0904", "IBSCBS/tpOper", ["não pode ser informado se tpEnteGov não for informado ou o serviço (cTribNac) não corresponder", servicos]);
  doTexto(versao, "E0905", "IBSCBS/gRefNFSe", ["deve ser informado quando tpOper = 2 ou 3."]);
  doTexto(versao, "E0906", "IBSCBS/gRefNFSe", ["não pode ser informado se tpOper não for informado ou quando tpOper = 1, 4 ou 5."]);
});
doTexto("1.02", "E0855", "IBSCBS", ["É obrigatório declarar informações de IBS/CBS", "igual ou posterior a 01/10/2026"]);
doTexto("1.02", "E0859", "IBSCBS/cIndOp", ["Não é permitido informar cIndOp", "ind_gIBSCBS = 0"]);
doTexto("1.02", "E0860", "IBSCBS/cIndOp", ["É obrigatório informar cIndOp", "ind_gIBSCBS = 1"]);
doTexto("1.02", "E0961", "IBSCBS/valores/trib/gIBSCBS", ["Não é permitido", "ind_gIBSCBS = 0"]);
doTexto("1.01", "E0901", "IBSCBS/cIndOp", ["deve constar na tabela de códigos conforme ANEXO C"]);
doTexto("1.02", "E0901", "IBSCBS/cIndOp", ["não é suportado para as operações de prestação de serviços", "/documentacao-tecnica/rtc"]);
[["1.01", "IBSCBS/valores/trib/gIBSCBS/cClassTrib"], ["1.02", "IBSCBS/valores/trib/cClassTrib"]].forEach(([versao, tag]) => {
  doTexto(versao, "E0958", tag, ["não é suportado para as operações de prestação de serviços"]);
  doTexto(versao, "E0959", tag, ["3 primeiros dígitos do cClassTrib devem ser iguais ao CST"]);
});
doTexto("1.01", "E0532", "valores/trib/tribMun/tribISSQN", ["99.01.01", "tribISSQN = 4"]);
doTexto("1.02", "E0532", "valores/trib/tribMun/tribISSQN", ["99.XX.XX", "tribISSQN = 4"]);

console.log(falhas === 0 ? "\nTeste das regras do validador passou." : `\n${falhas} teste(s) falharam.`);
process.exit(falhas === 0 ? 0 : 1);
