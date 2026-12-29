import { readFileSync } from "node:fs";
import { achado, FONTES } from "../js/analise/achado.js";
import { noMesmoItem, percorrerValores, resolverCaminho, preenchido } from "../js/analise/caminhos.js";
import { CHAVES, criarContexto, chavesDoJson, esquemaDaNota, regraDoAnexo, significadoDoCodigo } from "../js/analise/contexto.js";
import { analisarEsquema } from "../js/analise/esquema.js";
import { analisarPelaNt009 } from "../js/analise/nt009.js";
import { analisarObrigatorios } from "../js/analise/obrigatorios.js";
import { aplicarRegrasDeclarativas } from "../js/analise/regras-declarativas.js";
import { analisarTextos, analisarDescricao } from "../js/analise/texto.js";
import { analisarNomesDeCampo, analisarTiposTrocados } from "../js/analise/campos.js";
import { documentoValido, analisarDocumentosFiscais } from "../js/analise/documentos.js";
import { analisarLeiaute } from "../js/analise/leiaute.js";
import { arredondar, truncar, analisarValores } from "../js/analise/valores.js";
import { derivarTipoRetencao, analisarRetencoes } from "../js/analise/retencoes.js";
import { analisarIss } from "../js/analise/iss.js";
import { analisarIbsCbs } from "../js/analise/ibscbs.js";
import { dataDaRegra } from "../js/analise/prazo-ibscbs.js";
import { analisarPeloDePara } from "../js/analise/de-para.js";
import { juntarLeiaute } from "../js/leiautes.js";

let falhas = 0;
const conferir = (titulo, condicao, extra = "") => {
  if (condicao) console.log(`  ok   ${titulo}`);
  else { console.log(`  FALHA ${titulo} ${extra}`); falhas++; }
};

const ler = (nome) => JSON.parse(readFileSync(`./definicoes/${nome}.json`, "utf8"));
const plugnotas = ler("plugnotas-nacional");
const dados = {
  regras: ler("regras-validacao"), ibscbs: ler("ibscbs"), situacao: ler("situacao-nt009"),
  leiautes: { "1.01": juntarLeiaute(ler("nacional-101"), plugnotas), "1.02": juntarLeiaute(ler("nacional-102"), plugnotas) }
};
const ESQUEMAS = ["", "RTC007", "RTC009"];
const contextos = Object.fromEntries(ESQUEMAS.map((esquema) => [esquema, criarContexto(dados, esquema)]));
const contexto = contextos[""];
const daNota = (conferencia, nota) => {
  const achados = [];
  conferencia(nota, contextos[esquemaDaNota(nota)], (item) => achados.push(item));
  return achados;
};
const doServico = (conferencia, servico, esquema = "") => {
  const achados = [];
  conferencia(servico, "servico[0]", contextos[esquema], (item) => achados.push(item));
  return achados;
};
const resumo = (achados) => achados.map((item) => `[${item.severidade}] ${item.titulo} @${item.campo}`).join(" | ");
const tem = (achados, severidade, titulo, campo) => achados.some((item) => item.severidade === severidade && item.titulo === titulo && item.campo === campo);
const bemFormados = (achados) => achados.every((item) => item.fonte && Array.isArray(item.tags) && item.detalhe);

const servicoLimpo = {
  codigo: "010101", valor: { servico: 1000 }, discriminacao: "Servico de consultoria",
  iss: { aliquota: 2, tipoTributacao: 6, exigibilidade: 1 }
};
const notaLimpa = {
  prestador: { cpfCnpj: "29062609000177", endereco: { codigoCidade: "4115200", cep: "87010000" } },
  tomador: { cpfCnpj: "12345678909", email: "cliente@exemplo.com.br", endereco: { codigoCidade: "4115200", cep: "87010000" } },
  servico: [{ ...servicoLimpo, ibscbs: { codigoOperacao: "100301", valores: { tributacao: { cst: "000", cct: "000001" } } } }]
};
const notaLimpaSemIbsCbs = { ...notaLimpa, servico: [servicoLimpo] };

console.log("\n== achado e caminhos ==");
conferir("achado monta o formato comum", JSON.stringify(achado("erro", "T", "c", "d", FONTES.calculo, ["x"]))
  === JSON.stringify({ severidade: "erro", titulo: "T", campo: "c", detalhe: "d", fonte: "Cálculo sobre os valores do JSON", tags: ["x"] }));
const visitados = [];
percorrerValores({ a: [1, { b: "x" }], c: null }, "", (valor, caminho) => visitados.push(`${caminho}=${valor}`));
conferir("percorrerValores visita folhas com o caminho e pula nulos", visitados.join() === "a[0]=1,a[1].b=x", visitados.join());
conferir("resolverCaminho aceita objeto no lugar de lista", resolverCaminho({ servico: { a: 1 } }, "servico[].a").map((ponto) => ponto.caminho).join() === "servico.a");
conferir("resolverCaminho com índice traz só aquele item", resolverCaminho({ servico: [{ a: 1 }, { a: 2 }] }, "servico[1].a").map(({ valor, caminho }) => `${caminho}=${valor}`).join() === "servico[1].a=2");
const mesmoItem = [
  ["servico[1].iss.exigibilidade", "servico[].iss.processoSuspensao", "servico[1].iss.processoSuspensao"],
  ["servico.iss.exigibilidade", "servico[].iss.processoSuspensao", "servico.iss.processoSuspensao"],
  ["servico[0].grupo.lista[2].tipo", "servico[].grupo.lista[].descricao", "servico[0].grupo.lista[2].descricao"],
  ["servico[0].grupo.lista[2].tipo", "servico[].grupo.outra[].tipo", "servico[0].grupo.outra[].tipo"],
  ["servico[0].codigo", "tomador.nome", "tomador.nome"]
];
conferir("noMesmoItem leva o caminho da regra para o item em que o campo está", mesmoItem.every(([real, alvo, esperado]) => noMesmoItem(real, alvo) === esperado),
  mesmoItem.map(([real, alvo]) => noMesmoItem(real, alvo)).join(" | "));
conferir("preenchido ignora espaço, nulo e indefinido", preenchido(0) && !preenchido("  ") && !preenchido(null) && !preenchido(undefined));

console.log("\n== contexto ==");
conferir("contexto indexa o leiaute por chave e por campo do JSON", contexto.porChave.has(CHAVES.pAliq) && chavesDoJson(contexto, "servico[].iss.aliquota").includes(CHAVES.pAliq));
conferir("regraDoAnexo acha a regra pelo código", regraDoAnexo(contexto, CHAVES.pAliq, "E0595")?.regra === "Não é permitido informar alíquota superior a 5%.");
conferir("significadoDoCodigo lê a linha do código na descrição", significadoDoCodigo({ descricao: "1 - Um;\n2 - Dois;" }, "2") === "2 - Dois");
conferir("contexto sem dados não quebra", ESQUEMAS.every((esquema) => criarContexto({}, esquema).porChave.size === 0) && criarContexto({}).ibscbs === null);

console.log("\n== contexto: o leiaute segue o versaoEsquema ==");
conferir("sem o campo e com RTC007 vale o 1.01; com RTC009, o 1.02", ESQUEMAS.map((esquema) => contextos[esquema].leiaute).join() === "1.01,1.01,1.02");
conferir("o leiaute vale mesmo sem os dados dele", criarContexto({}, "RTC009").leiaute === "1.02");
conferir("esquema da nota só vale com um dos valores aceitos", ["RTC007", "RTC009", "rtc009", "", null, 7, {}].map((versaoEsquema) => esquemaDaNota({ versaoEsquema })).join() === "RTC007,RTC009,,,,,"
  && [null, undefined, "texto"].every((nota) => esquemaDaNota(nota) === ""));
for (const esquema of ESQUEMAS) {
  const { chaves, leiaute, porChave, regrasDeclarativas } = contextos[esquema];
  const nome = `${esquema || "sem versaoEsquema"} (${leiaute})`;
  const tagsDasRegras = regrasDeclarativas.flatMap((regra) => regra.tags);
  conferir(`${nome}: todas as chaves e tags das regras existem no leiaute`, [...Object.values(chaves), ...tagsDasRegras].every((chave) => porChave.has(chave)),
    [...Object.values(chaves), ...tagsDasRegras].filter((chave) => !porChave.has(chave)).join(", "));
  conferir(`${nome}: fonte e mensagem das regras dizem a versão do leiaute`, regrasDeclarativas.some((regra) => regra.fonte.includes(`XSD ${leiaute}`))
    && !regrasDeclarativas.some((regra) => `${regra.mensagem} ${regra.fonte}`.includes("{leiaute}")));
  const divergentes = regrasDeclarativas.flatMap(({ id, mensagem, tags }) => {
    const entradas = tags.map((chave) => porChave.get(chave));
    const ocorrencia = mensagem.match(/ocorrência (\d+-\d+)/)?.[1];
    const tamanho = mensagem.match(/tamanho (\d+)/)?.[1];
    const escolha = mensagem.includes("elementos de escolha");
    return entradas.every((entrada) => (!ocorrencia || entrada.ocorrencia === ocorrencia) && (!tamanho || entrada.tamanho === tamanho)
      && (!escolha || ["CE", "CG"].includes(entrada.elemento))) ? [] : [id];
  });
  conferir(`${nome}: ocorrência, tamanho e escolha citados nas regras conferem com o leiaute`, divergentes.length === 0, divergentes.join(", "));
}
conferir("CST e destinatário ficam na posição de cada leiaute", contextos.RTC007.chaves.cstIbsCbs.endsWith("IBSCBS/valores/trib/gIBSCBS/CST")
  && contextos.RTC009.chaves.cstIbsCbs.endsWith("IBSCBS/valores/trib/CST") && contextos.RTC007.chaves.destCNPJ.endsWith("infDPS/IBSCBS/dest/CNPJ")
  && contextos.RTC009.chaves.destCNPJ.endsWith("infDPS/dest/CNPJ"));
const tagsDoPis = (esquema) => chavesDoJson(contextos[esquema], "servico[].retencao.pis.valor").map((chave) => chave.split("/").pop()).join();
conferir("o mesmo campo do JSON chega a tags diferentes conforme o esquema", tagsDoPis("") === "vPis" && tagsDoPis("RTC007") === "vRetCSLL" && tagsDoPis("RTC009") === "vRetCSLL",
  ESQUEMAS.map(tagsDoPis).join(" | "));

console.log("\n== versaoEsquema ==");
const esquemaTrocado = daNota(analisarEsquema, { versaoEsquema: "RTC09" });
conferir("valor fora da documentação vira alerta e segue o 1.01", tem(esquemaTrocado, "alerta", "versaoEsquema fora dos valores aceitos", "versaoEsquema")
  && esquemaTrocado[0].detalhe.includes("RTC007 e RTC009") && esquemaTrocado[0].detalhe.includes("Valor informado: RTC09") && esquemaTrocado[0].detalhe.includes("leiaute 1.01")
  && esquemaTrocado[0].escopo.includes("Nacional"), resumo(esquemaTrocado));
conferir("sem o campo, vazio ou com valor aceito não há alerta", [{}, { versaoEsquema: "" }, { versaoEsquema: "RTC007" }, { versaoEsquema: "RTC009" }]
  .every((nota) => daNota(analisarEsquema, nota).length === 0));
const naHomologacao = (nota) => {
  const achados = [];
  analisarEsquema(nota, criarContexto({ ...dados, ambiente: "homologacao" }, esquemaDaNota(nota)), (item) => achados.push(item));
  return achados;
};
for (const versaoEsquema of [undefined, "RTC007"]) {
  const recusada = naHomologacao({ versaoEsquema });
  conferir(`homologação com versaoEsquema ${versaoEsquema || "ausente"} é erro E1235`, tem(recusada, "erro", "Homologação sem versaoEsquema RTC009", "versaoEsquema")
    && recusada[0].detalhe.includes("E1235") && recusada[0].fonte.startsWith("Documentação da API") && recusada[0].escopo.includes("Nacional"), resumo(recusada));
}
conferir("homologação com RTC009 sem achado", naHomologacao({ versaoEsquema: "RTC009" }).length === 0);
conferir("homologação com valor fora da lista traz o alerta e o erro", naHomologacao({ versaoEsquema: "RTC09" }).map((item) => item.severidade).join() === "alerta,erro");

console.log("\n== NT 009: campos liberados, recusados e ignorados ==");
const MARCAS = ["naoAceito", "soComRtc009", "valoresSoComRtc009", "recusadoComRtc009"];
const { campos: camposDaApi, grupos: gruposDaApi } = plugnotas;
const caminhoDentroDe = (caminho, grupo) => caminho.startsWith(`${grupo}.`) || caminho.startsWith(`${grupo}[]`);
const comMarca = (marca) => Object.entries({ ...camposDaApi, ...gruposDaApi }).filter(([caminho, registro]) => registro[marca]
  && !Object.entries(gruposDaApi).some(([grupo, marcas]) => marcas[marca] && caminhoDentroDe(caminho, grupo)));
const comCampo = (caminho, valor, versaoEsquema) => {
  const nota = { ...(versaoEsquema && { versaoEsquema }) };
  const partes = caminho.split(".");
  partes.reduce((pai, parte, posicao) => {
    const chave = parte.replace("[]", "");
    const filho = posicao < partes.length - 1 ? {} : valor;
    pai[chave] = parte.endsWith("[]") ? [filho] : filho;
    return filho;
  }, nota);
  return nota;
};
const caminhoReal = (caminho) => caminho.replaceAll("[]", "[0]");
const valorDeTeste = (caminho) => (gruposDaApi[caminho] ? [{ qualquer: "x" }] : camposDaApi[caminho].valoresSoComRtc009?.[0] || 1);
const pelaNt009 = (caminho, esquema, valor = valorDeTeste(caminho)) => daNota(analisarPelaNt009, comCampo(caminho, valor, esquema));
conferir("a documentação publicada tem as quatro marcas", MARCAS.every((marca) => comMarca(marca).length > 0));

const achadoUnico = (achados, severidade, titulo, campo) => achados.length === 1 && tem(achados, severidade, titulo, caminhoReal(campo))
  && achados[0].escopo.includes("Nacional") && achados[0].leiaute === "1.02" && achados[0].fonte.startsWith("Documentação da API")
  && achados[0].tags.length > 0 && achados[0].tags.every((chave) => contextos.RTC009.porChave.has(chave)) && Boolean(achados[0].item);
const semAviso = (lista) => lista.length === 0;
const foraDoEsperado = (marca, esperar) => comMarca(marca).map(([caminho, registro]) => [caminho, esperar(caminho, registro)]).filter(([, certo]) => !certo).map(([caminho]) => caminho);
const naoAceitos = foraDoEsperado("naoAceito", (caminho) => achadoUnico(pelaNt009(caminho, "RTC009"), "erro", "Campo ainda não aceito pela API", caminho));
conferir("com RTC009, todo campo ainda não liberado é erro", naoAceitos.length === 0, naoAceitos.join(", "));
const recusados = foraDoEsperado("recusadoComRtc009", (caminho, { recusadoComRtc009 }) => {
  const achados = pelaNt009(caminho, "RTC009");
  return achadoUnico(achados, "erro", "Campo recusado com RTC009", caminho) && recusadoComRtc009.substitutos.every((campo) => achados[0].detalhe.includes(campo))
    && semAviso(pelaNt009(caminho, "")) && semAviso(pelaNt009(caminho, "RTC007"));
});
conferir("com RTC009, todo campo substituído é erro e cita o substituto; sem ele, não há aviso", recusados.length === 0, recusados.join(", "));
const ignorados = foraDoEsperado("soComRtc009", (caminho, { naoAceito }) => ["", "RTC007"].every((esquema) => {
  const achados = pelaNt009(caminho, esquema);
  return achadoUnico(achados, "alerta", "Campo que a API ignora sem RTC009", caminho) && achados[0].detalhe.includes("Ainda não aceito") === Boolean(naoAceito);
}) && (naoAceito || semAviso(pelaNt009(caminho, "RTC009"))));
conferir("sem RTC009, todo campo exclusivo da NT 009 é alerta", ignorados.length === 0, ignorados.join(", "));
const soComRtc009 = foraDoEsperado("valoresSoComRtc009", (caminho) => achadoUnico(pelaNt009(caminho, ""), "erro", "Valor que só vale com RTC009", caminho)
  && semAviso(pelaNt009(caminho, "RTC009")) && semAviso(pelaNt009(caminho, "", 1)));
conferir("modoPrestacao 5 sem RTC009 é erro, e os outros valores não", soComRtc009.length === 0 && comMarca("valoresSoComRtc009")[0][0].endsWith("modoPrestacao"), soComRtc009.join(", "));

const PEDIDOS = ["deducao", "servico[].valor.deducoes", "servico[].valor.percentualDeducoes", "servico[].ibscbs.valores.operacao.documentosReferenciados",
  "servico[].infExterior.numeroDeclaracaoImp", "servico[].infExterior.numeroRegistroExp", "servico[].infExterior.valorServicos",
  "servico[].ibscbs.imovel.inscricaoFiscal", "servico[].ibscbs.imovel.codigoCIB", "servico[].ibscbs.imovel.endereco"];
const recusadosNaApi = comMarca("recusadoComRtc009").map(([caminho]) => caminho);
conferir("os campos que a NT substituiu estão marcados na documentação", PEDIDOS.every((caminho) => recusadosNaApi.includes(caminho)), PEDIDOS.filter((caminho) => !recusadosNaApi.includes(caminho)).join(", "));
conferir("dedução zerada não é recusada, como diz a documentação", ["servico[].valor.deducoes", "servico[].valor.percentualDeducoes", "servico[].infExterior.valorServicos"]
  .every((caminho) => semAviso(pelaNt009(caminho, "RTC009", 0))));
conferir("grupo vazio não gera aviso", [[], [{}], {}, null, ""].every((valor) => semAviso(pelaNt009("deducao", "RTC009", valor)) && semAviso(pelaNt009("servico[].ibscbs.condominio", "", valor))));
conferir("grupo avisa uma vez, sem repetir nos campos de dentro", daNota(analisarPelaNt009, { versaoEsquema: "RTC009", deducao: [{ tipo: 1, valor: 2 }, { tipo: 1, valor: 3 }] }).length === 1);
conferir("finalidadeNFSe 0 passa, e 1 é erro em qualquer esquema", ESQUEMAS.every((esquema) => semAviso(pelaNt009("servico[].ibscbs.finalidadeNFSe", esquema, 0))
  && pelaNt009("servico[].ibscbs.finalidadeNFSe", esquema, 1).map((item) => `${item.severidade} ${item.item}`).join() === "erro 2.2"));
conferir("o substituto leva a etiqueta da tag nova", pelaNt009("servico[].infExterior.numeroDeclaracaoImp", "RTC009")[0].tags.join().endsWith("serv/comExt/nDUIMP"));

const catalogoComRestrita = { ...dados.situacao, itens: dados.situacao.itens.map((item) => (item.id === "2.7" ? { ...item, situacao: "restrita", producaoDesde: "" } : item)) };
const comItemRestrito = (ambiente, versaoEsquema) => {
  const achados = [];
  const nota = { versaoEsquema, servico: [{ ibscbs: { bensMoveis: [{ ncm: "12345678", quantidade: 1 }] } }] };
  analisarPelaNt009(nota, criarContexto({ ...dados, situacao: catalogoComRestrita, ambiente }, versaoEsquema), (item) => achados.push(item));
  return achados;
};
const soNaRestrita = comItemRestrito("producao", "RTC009");
conferir("item só em produção restrita vira um erro em produção, com o texto do catálogo", soNaRestrita.length === 1 && soNaRestrita[0].severidade === "erro" && soNaRestrita[0].item === "2.7"
  && soNaRestrita[0].campo === "servico[0].ibscbs.bensMoveis[0].ncm" && soNaRestrita[0].detalhe.includes(dados.situacao.situacoes.restrita.significado), resumo(soNaRestrita));
conferir("na homologação o item só em produção restrita passa", semAviso(comItemRestrito("homologacao", "RTC009")));

console.log("\n== campos obrigatórios dos grupos ==");
const comObrigatorios = Object.entries(gruposDaApi).filter(([, { obrigatorios }]) => obrigatorios);
const faltasNoGrupo = (grupo, conteudo, esquema) => daNota(analisarObrigatorios, comCampo(grupo, conteudo, esquema)).filter(({ campo }) => campo.startsWith(caminhoReal(grupo)));
const gruposErrados = comObrigatorios.filter(([grupo, { obrigatorios, soComRtc009, naoAceito }]) => {
  const itens = (valor) => (obrigatorios[0].startsWith(`${grupo}[]`) ? [valor] : valor);
  const [aceito, outro] = soComRtc009 ? ["RTC009", ""] : ["", "RTC009"];
  const faltantes = faltasNoGrupo(grupo, itens({ qualquer: "x" }), aceito);
  const completo = Object.fromEntries(obrigatorios.map((campo) => [campo.split(".").pop(), 0]));
  const esperados = naoAceito ? [] : obrigatorios.map(caminhoReal);
  return faltantes.map(({ campo }) => campo).sort().join() !== esperados.sort().join() || !bemFormados(faltantes)
    || [faltasNoGrupo(grupo, itens(completo), aceito), faltasNoGrupo(grupo, itens({ qualquer: "x" }), outro), faltasNoGrupo(grupo, itens({}), aceito)].some((lista) => lista.length > 0);
}).map(([grupo]) => grupo);
conferir("cada campo exigido num grupo da NT 009 é cobrado só no esquema que aceita o grupo, e só com o grupo informado",
  comObrigatorios.length > 10 && comObrigatorios.some(([, { naoAceito }]) => naoAceito) && gruposErrados.length === 0, gruposErrados.join(", "));
conferir("o achado cita o grupo e a tag do campo", daNota(analisarObrigatorios, { versaoEsquema: "RTC009", servico: [{ ibscbs: { condominio: { cobrancas: [{ tipoCobranca: "01" }] } } }] })
  .some(({ campo, detalhe, tags }) => campo.endsWith("cobrancas[0].valorCobranca") && detalhe.includes("grupo cobrancas") && tags.join().endsWith("gCobranca/vCobranca")));

console.log("\n== regras declarativas ==");
const declarativas = daNota(aplicarRegrasDeclarativas, { prestador: { cpfcnpj: "1" }, servico: [{ codigo: "01.01" }] });
conferir("código do serviço fora do formato, com o caminho real da lista", tem(declarativas, "erro", "Código do serviço sem 6 dígitos", "servico[0].codigo"), resumo(declarativas));
conferir("prestador sem CPF ou CNPJ", tem(declarativas, "erro", "CPF ou CNPJ do prestador ausente", "prestador.cpfCnpj"), resumo(declarativas));
const suspensa = (...grupos) => daNota(aplicarRegrasDeclarativas, { servico: grupos.map((iss) => ({ iss })) }).filter((item) => /número de processo|tipo de imunidade/.test(item.titulo));
conferir("condicional: só o item sem o campo exigido, com o caminho real",
  suspensa({ exigibilidade: 6, processoSuspensao: "123" }, { exigibilidade: 7 }).map((item) => item.campo).join() === "servico[1].iss.processoSuspensao",
  resumo(suspensa({ exigibilidade: 6, processoSuspensao: "123" }, { exigibilidade: 7 })));
conferir("condicional: campo exigido presente não gera achado", suspensa({ tipoTributacao: 2, tipoImunidade: 3 }, { exigibilidade: 1 }).length === 0, resumo(suspensa({ tipoTributacao: 2, tipoImunidade: 3 })));
conferir("regras declarativas sem achado na nota limpa", daNota(aplicarRegrasDeclarativas, notaLimpa).length === 0, resumo(daNota(aplicarRegrasDeclarativas, notaLimpa)));

console.log("\n== texto ==");
const textos = daNota(analisarTextos, { tomador: { razaoSocial: "Empresa X ", nome: "" } });
conferir("caractere invisível apontado pelo nome", tem(textos, "alerta", "Caractere invisível: espaço não separável (U+00A0)", "tomador.razaoSocial"), resumo(textos));
conferir("espaço nas extremidades e campo vazio", tem(textos, "informacao", "Espaço nas extremidades", "tomador.razaoSocial") && tem(textos, "informacao", "Campo enviado vazio", "tomador.nome"), resumo(textos));
conferir("descrição com quebra de linha", tem(doServico(analisarDescricao, { discriminacao: "a\r\nb" }), "informacao", "Descrição com quebra de linha", "servico[0].discriminacao"));
conferir("texto limpo sem achado", daNota(analisarTextos, notaLimpa).length === 0 && doServico(analisarDescricao, servicoLimpo).length === 0);

console.log("\n== campos ==");
const nomes = daNota(analisarNomesDeCampo, { prestador: { cpfcnpj: "29062609000177" } });
conferir("nome de campo com grafia diferente da lib", tem(nomes, "alerta", "Nome de campo diferente do esperado", "prestador.cpfcnpj"), resumo(nomes));
const tipos = daNota(analisarTiposTrocados, { servico: [{ valor: { servico: "100" } }] });
conferir("número enviado como texto", tem(tipos, "informacao", "Número enviado como texto", "servico[0].valor.servico"), resumo(tipos));
const emTexto = daNota(analisarTiposTrocados, { servico: [{ ibscbs: { condominio: { descontos: [{ descricaoDesconto: "10", valorDesconto: "10" }] }, valores: { tributacao: { cst: "000", cct: "000001" } } } }] });
conferir("campo que a documentação traz como texto não vira número enviado como texto", emTexto.map((item) => item.campo).join() === "servico[0].ibscbs.condominio.descontos[0].valorDesconto", resumo(emTexto));
conferir("campos limpos sem achado", daNota(analisarNomesDeCampo, notaLimpa).length === 0 && daNota(analisarTiposTrocados, notaLimpa).length === 0,
  resumo([...daNota(analisarNomesDeCampo, notaLimpa), ...daNota(analisarTiposTrocados, notaLimpa)]));

console.log("\n== documentos ==");
conferir("documentoValido confere CNPJ e CPF", documentoValido("29062609000177") && !documentoValido("29062609000178") && documentoValido("12345678909") && !documentoValido("11111111111"));
const documentos = daNota(analisarDocumentosFiscais, { prestador: { cpfCnpj: "29062609000178" } });
conferir("dígito verificador inválido", tem(documentos, "erro", "Documento com dígito verificador inválido", "prestador.cpfCnpj"), resumo(documentos));
conferir("documentos válidos sem achado", daNota(analisarDocumentosFiscais, notaLimpa).length === 0);

console.log("\n== leiaute ==");
const leiaute = daNota(analisarLeiaute, { tomador: { email: `${"a".repeat(90)}@x.com` } });
conferir("tamanho fora do leiaute", tem(leiaute, "alerta", "Tamanho fora do leiaute de email", "tomador.email"), resumo(leiaute));
conferir("leiaute limpo sem achado", daNota(analisarLeiaute, notaLimpa).length === 0);
const decimal = daNota(analisarLeiaute, { servico: [{ retencao: { pis: { aliquota: 0.65, valor: 6.5 } } }] });
conferir("número decimal do JSON não é conteúdo não numérico", !decimal.some((item) => item.titulo.startsWith("Conteúdo não numérico")), resumo(decimal));

console.log("\n== valores ==");
conferir("arredondar e truncar em duas casas", arredondar(6.505) === 6.51 && truncar(6.509) === 6.5);
const valores = doServico(analisarValores, { valor: { servico: 1000, deducoes: 1200 } });
conferir("deduções acima do valor do serviço", tem(valores, "alerta", "Deduções e descontos acima do valor do serviço", "servico[0].valor"), resumo(valores));
conferir("valores limpos sem achado", doServico(analisarValores, servicoLimpo).length === 0);

console.log("\n== retenções ==");
conferir("derivarTipoRetencao segue a lib", derivarTipoRetencao({ pis: { valor: 1 }, csll: { valor: 1 } }) === "9");
const retencoes = doServico(analisarRetencoes, { retencao: { pis: { aliquota: 0.65, baseCalculo: 1000, valor: 9.99 } } });
conferir("valor de PIS diferente da alíquota", tem(retencoes, "erro", "Valor de PIS diferente da alíquota", "servico[0].retencao.pis.valor"), resumo(retencoes));
conferir("serviço sem retenção sem achado", ESQUEMAS.every((esquema) => doServico(analisarRetencoes, servicoLimpo, esquema).length === 0));
const retidos = { pis: { valor: 6.5 }, cofins: { valor: 30 }, csll: { valor: 10 } };
for (const esquema of ["RTC007", "RTC009"]) {
  const retidosNoEsquema = doServico(analisarRetencoes, { retencao: retidos }, esquema);
  const soma = retidosNoEsquema.find((item) => item.titulo === "Soma das contribuições retidas em vRetCSLL");
  const codigo = retidosNoEsquema.find((item) => item.titulo === "tpRetPisCofins calculado pela API");
  conferir(`${esquema}: a API soma em vRetCSLL e calcula tpRetPisCofins`, soma?.detalhe.includes(`Com versaoEsquema ${esquema}`) && soma.detalhe.includes("46.50")
    && codigo?.detalhe.includes("3 - PIS/COFINS/CSLL Retidos") && retidosNoEsquema.length === 2, resumo(retidosNoEsquema));
  const divergente = doServico(analisarRetencoes, { retencao: { pis: { valor: 6.5 }, tipoRetencaoPisCofinsCSLL: "3" } }, esquema);
  conferir(`${esquema}: código diferente dos valores retidos`, tem(divergente, "alerta", "tipoRetencaoPisCofinsCSLL diferente dos valores retidos", "servico[0].retencao.tipoRetencaoPisCofinsCSLL")
    && divergente.some((item) => item.detalhe.includes("o código é 5")), resumo(divergente));
  const propria = doServico(analisarRetencoes, { apuracaoPropria: { pis: { valor: 6.5 } }, retencao: { pis: { valor: 6.5 } } }, esquema);
  conferir(`${esquema}: apuração própria e retenção vão cada uma para as suas tags`, tem(propria, "informacao", "Apuração própria junto com retenção", "servico[0].apuracaoPropria"), resumo(propria));
}
const semEsquema = doServico(analisarRetencoes, { retencao: { ...retidos, tipoRetencaoPisCofinsCSLL: "3" } });
conferir("sem versaoEsquema: PIS e COFINS de retencao são apuração própria e não há soma",
  tem(semEsquema, "informacao", "PIS e COFINS de retencao vão como apuração própria", "servico[0].retencao") && semEsquema.length === 1, resumo(semEsquema));
const marcadoRetido = doServico(analisarRetencoes, { retencao: { pis: { valor: 6.5, retido: true } } });
conferir("sem versaoEsquema: retido, que o Nacional ignora, vira alerta", tem(marcadoRetido, "alerta", "PIS e COFINS de retencao vão como apuração própria", "servico[0].retencao"), resumo(marcadoRetido));
const semCodigo = doServico(analisarRetencoes, { retencao: { csll: { valor: 10 } } });
conferir("sem versaoEsquema: tpRetPisCofins só vai quando vem no JSON", tem(semCodigo, "informacao", "tpRetPisCofins fora do XML", "servico[0].retencao.tipoRetencaoPisCofinsCSLL"), resumo(semCodigo));
const codigoContraValor = (tipo, csll) => doServico(analisarRetencoes, { retencao: { tipoRetencaoPisCofinsCSLL: tipo, ...(csll && { csll: { valor: csll } }) } });
conferir("sem versaoEsquema: E0724 com código de retenção e sem valor", codigoContraValor("4").some((item) => item.severidade === "erro" && item.detalhe.startsWith("Regra E0724"))
  && codigoContraValor(5).length === 1, resumo(codigoContraValor("4")));
conferir("sem versaoEsquema: E0720 com código 0 e valor", codigoContraValor("0", 10).some((item) => item.severidade === "erro" && item.detalhe.startsWith("Regra E0720")), resumo(codigoContraValor("0", 10)));
conferir("sem versaoEsquema: código e valor coerentes, sem achado", [["0"], ["2"], ["2", 10], ["8", 10]].every(([tipo, csll]) => codigoContraValor(tipo, csll).length === 0));
const somaDoCliente = { retencao: { csll: { aliquota: 1, valor: 46.5 } }, valor: { servico: 1000 } };
const comTipo = (servico, tipo) => ({ ...servico, retencao: { ...servico.retencao, tipoRetencaoPisCofinsCSLL: tipo } });
conferir("sem versaoEsquema: soma feita pelo cliente não é comparada com a alíquota da CSLL", doServico(analisarRetencoes, comTipo(somaDoCliente, "3")).length === 0
  && doServico(analisarRetencoes, comTipo(somaDoCliente, "8")).some((item) => item.titulo === "Valor de CSLL diferente da alíquota"), resumo(doServico(analisarRetencoes, comTipo(somaDoCliente, "3"))));
const propriaSemEsquema = doServico(analisarRetencoes, { apuracaoPropria: { pis: { valor: 6.5 } } });
conferir("sem versaoEsquema: apuracaoPropria é ignorado", tem(propriaSemEsquema, "alerta", "Grupo apuracaoPropria ignorado", "servico[0].apuracaoPropria"), resumo(propriaSemEsquema));
conferir("nenhum achado de retenção fala em conta que usa o esquema", ![...retencoes, ...semEsquema, ...marcadoRetido, ...propriaSemEsquema].some((item) => /se a conta/i.test(item.detalhe)));

console.log("\n== ISS ==");
const iss = doServico(analisarIss, { iss: { aliquota: 8 } });
conferir("alíquota acima do Anexo I", tem(iss, "erro", "Alíquota de ISS acima do permitido pelo Anexo I", "servico[0].iss.aliquota"), resumo(iss));
conferir("ISS limpo sem achado", doServico(analisarIss, servicoLimpo).length === 0);

console.log("\n== IBS e CBS ==");
conferir("sem grupo ibscbs", tem(daNota(analisarIbsCbs, { servico: [servicoLimpo] }), "alerta", "JSON sem o grupo ibscbs", "servico[0].ibscbs"));
const ibscbs = daNota(analisarIbsCbs, { servico: [{ ibscbs: { codigoOperacao: "999999", valores: { tributacao: { cst: "000" } }, destinatario: { razaoSocial: "Y" } } }] });
conferir("indOp fora da tabela, cClassTrib ausente e destinatário sem identificação",
  tem(ibscbs, "erro", "indOp fora da tabela", "servico[0].ibscbs.codigoOperacao")
  && tem(ibscbs, "erro", "cClassTrib do IBS e da CBS ausente", "servico[0].ibscbs.valores.tributacao.cct")
  && tem(ibscbs, "alerta", "Destinatário do IBS e da CBS sem identificação", "servico[0].ibscbs.destinatario"), resumo(ibscbs));
const semIdentificacao = (destinatario) => ESQUEMAS.map((versaoEsquema) => daNota(analisarIbsCbs, { versaoEsquema, servico: [{ ibscbs: { ...notaLimpa.servico[0].ibscbs, destinatario } }] })
  .some(({ titulo }) => titulo === "Destinatário do IBS e da CBS sem identificação"));
conferir("indicador 0 diz que o destinatário é o tomador, sem mais nada a identificar", [{ indicador: 0 }, { indicador: "0" }, { indicador: 0, endereco: {} }, {}, { indicador: 0, cpfCnpj: "12345678909" }]
  .every((destinatario) => !semIdentificacao(destinatario).includes(true)));
conferir("outro destinatário, ou dado dele, precisa de identificação", [{ indicador: 1 }, { indicador: 1, razaoSocial: "Y" }, { indicador: 0, razaoSocial: "Y" }, { endereco: { cep: "87010000" } }]
  .every((destinatario) => !semIdentificacao(destinatario).includes(false)));
const naRaiz = daNota(analisarIbsCbs, { servico: [servicoLimpo], ibscbs: { codigoOperacao: "999999" } });
conferir("grupo ibscbs na raiz: aviso de lugar e conferência do conteúdo",
  tem(naRaiz, "alerta", "Grupo ibscbs fora do lugar documentado", "ibscbs") && tem(naRaiz, "erro", "indOp fora da tabela", "ibscbs.codigoOperacao"), resumo(naRaiz));
conferir("IBS e CBS da correlação sem achado", daNota(analisarIbsCbs, notaLimpa).length === 0, resumo(daNota(analisarIbsCbs, notaLimpa)));
const comTributacao = (versaoEsquema, tributacao, codigoOperacao = "100301", resto = {}) => daNota(analisarIbsCbs,
  { versaoEsquema, servico: [{ ibscbs: { codigoOperacao, valores: { tributacao }, ...resto } }] });
const cstAusente = (versaoEsquema) => comTributacao(versaoEsquema, { cct: "000001" })[0];
conferir("CST ausente cita o grupo e a posição de cada leiaute", cstAusente("RTC007").detalhe === "No leiaute 1.01, CST tem ocorrência 1-1 no grupo gIBSCBS."
  && cstAusente("RTC009").detalhe === "No leiaute 1.02, CST tem ocorrência 1-1 no grupo trib." && cstAusente("RTC009").tags.join().endsWith("IBSCBS/valores/trib/CST"), cstAusente("RTC009").detalhe);
const soComDestinatario = (versaoEsquema) => daNota(analisarIbsCbs, { versaoEsquema, servico: [{ ibscbs: { destinatario: { naoNif: 1 } } }] });
conferir("grupo sem tributação cobra o que o XSD exige: o indOp só no 1.01", resumo(soComDestinatario("")) === ["codigoOperacao", "valores.tributacao.cst", "valores.tributacao.cct"]
  .map((campo, posicao) => `[erro] ${["indOp", "CST", "cClassTrib"][posicao]} do IBS e da CBS ausente @servico[0].ibscbs.${campo}`).join(" | ")
  && soComDestinatario("RTC009").length === 2, `${resumo(soComDestinatario(""))} || ${resumo(soComDestinatario("RTC009"))}`);
conferir("grupo vazio conta como ausente", tem(daNota(analisarIbsCbs, { servico: [{ ibscbs: { valores: { tributacao: { cst: "" } } } }] }), "alerta", "JSON sem o grupo ibscbs", "servico[0].ibscbs"));
conferir("destinatário identificado por documento, NIF ou motivo da falta dele", ["cpfCnpj", "codigoEstrangeiro", "naoNif"].every((campo) =>
  comTributacao("RTC009", { cst: "000", cct: "000001" }, "100301", { destinatario: { [campo]: campo === "naoNif" ? 0 : "1" } }).length === 0));

const tabelas = dados.ibscbs;
const pelaTabela = (codigo, versaoEsquema) => comTributacao(versaoEsquema, { cst: "000", cct: "000001" }, codigo).filter(({ campo }) => campo.endsWith("codigoOperacao"));
const resultadoDo = (codigo, versaoEsquema) => pelaTabela(codigo, versaoEsquema).map(({ severidade, titulo }) => `${severidade}: ${titulo}`).join();
const todosOsCodigos = Object.entries({ ...tabelas.indOp, ...tabelas.indOpForaDaTabela });
const divergentes = (versaoEsquema, esperado) => todosOsCodigos.filter(([codigo, info]) => resultadoDo(codigo, versaoEsquema) !== esperado(codigo, info)).map(([codigo]) => codigo);
conferir("1.01: vale o Anexo C, e o código só da tabela nova é alerta", divergentes("", (codigo, { noAnexoC }) => (noAnexoC ? "" : "alerta: indOp fora do Anexo C")).length === 0
  && pelaTabela("020102", "RTC007")[0].fonte === "Anexo I 1.01 (regra E0901 de cIndOp); Anexo C 1.01, tabela cIndOp da documentação de produção",
divergentes("", (codigo, { noAnexoC }) => (noAnexoC ? "" : "alerta: indOp fora do Anexo C")).join());
const noAmbiente2 = (codigo, { indNFSe }) => {
  if (!tabelas.indOp[codigo]) return "alerta: indOp fora do Anexo VII";
  return indNFSe ? "" : "alerta: indOp sem a marca de NFS-e";
};
conferir("1.02: vale o Anexo VII, com a marca de NFS-e", divergentes("RTC009", noAmbiente2).length === 0
  && pelaTabela("030103", "RTC009")[0].fonte === "Anexo I 1.02 (regra E0901 de cIndOp); Anexo VII 1.03.00, tabela cIndOp", divergentes("RTC009", noAmbiente2).join());
conferir("código que sai da tabela diz que a data de corte está em branco", pelaTabela("030103", "RTC009")[0].detalhe
  .endsWith("O código 030103 só consta no Anexo C 1.01. O Anexo I 1.02 prevê a saída dele, com a data de corte em branco."), pelaTabela("030103", "RTC009")[0].detalhe);
const comCorte = [];
analisarIbsCbs({ servico: [{ ibscbs: { codigoOperacao: "030103", valores: { tributacao: { cst: "000", cct: "000001" } } } }] },
  criarContexto({ ...dados, ibscbs: { ...tabelas, trocaDoIndOpEm: "2027-01-04" } }, "RTC009"), (item) => comCorte.push(item));
conferir("com a data de corte preenchida, o achado diz a data", comCorte[0].detalhe.endsWith("prevê a saída dele, em 04/01/2027."), comCorte[0].detalhe);
conferir("código sem marca diz quando o anexo VIII o usa e quando a marca é da NFS-e Via", pelaTabela("080101", "RTC009")[0].detalhe
  .endsWith("o código 080101 não tem a marca indNFSe, só a indNFSe Via. O Anexo VIII 1.02.00, porém, relaciona o código a serviços.")
  && pelaTabela("010201", "RTC009")[0].detalhe.endsWith("o código 010201 não tem a marca indNFSe."), pelaTabela("080101", "RTC009")[0].detalhe);

const semGrupo = Object.keys(tabelas.cst).filter((cst) => !tabelas.cst[cst].exigeGrupo);
const doCst = (versaoEsquema, cst, codigoOperacao, campos = {}) => comTributacao(versaoEsquema, { cst, cct: `${cst}001`, ...campos }, codigoOperacao)
  .filter(({ campo }) => !campo.endsWith(".cct") && !campo.endsWith("ibscbs"));
const todosOsCst = (condicao) => Object.keys(tabelas.cst).filter((cst) => !condicao(cst, semGrupo.includes(cst)));
conferir("1.02: indOp proibido no CST sem tributação e obrigatório nos demais", semGrupo.length > 3 && todosOsCst((cst, sem) => {
  const [comCodigo, semCodigo] = [doCst("RTC009", cst, "100301"), doCst("RTC009", cst, "")];
  return sem ? comCodigo[0].detalhe.startsWith("Regra E0859") && semCodigo.length === 0 : comCodigo.length === 0 && semCodigo[0].detalhe.startsWith("Regra E0860");
}).length === 0);
conferir("1.01: o XSD exige o indOp em qualquer CST, e as regras do 1.02 não aparecem", todosOsCst((cst) => doCst("", cst, "100301", { codigoCreditoPresumido: "01" }).length === 0
  && resumo(doCst("", cst, "")) === "[erro] indOp do IBS e da CBS ausente @servico[0].ibscbs.codigoOperacao").length === 0);
const comGrupoNo400 = doCst("RTC009", "400", "", { codigoCreditoPresumido: "01", regular: { cst: "000" }, diferimento: { percentualCBS: 1 } });
conferir("CST sem gIBSCBS recusa cada campo do grupo", comGrupoNo400.map(({ campo }) => campo.split(".").at(-1)).join() === "codigoCreditoPresumido,regular,diferimento"
  && comGrupoNo400.every(({ detalhe, item }) => detalhe.startsWith("Regra E0961") && detalhe.includes("o CST 400 (Isenção) tem ind_gIBSCBS = 0") && item === "2.16"), resumo(comGrupoNo400));
conferir("CST sem gIBSCBS com o grupo vazio não tem achado", doCst("RTC009", "410", "", { regular: {}, diferimento: { percentualCBS: "" } }).length === 0);
const daClassificacao = (versaoEsquema, cct) => comTributacao(versaoEsquema, { cst: cct.slice(0, 3), cct }).filter(({ campo }) => campo.endsWith(".cct")).length;
conferir("cClassTrib vale quando a tabela oficial o marca para a NFS-e, nos dois leiautes", ["", "RTC009"].every((versaoEsquema) =>
  Object.entries(tabelas.cClassTrib).every(([codigo, { nfse }]) => daClassificacao(versaoEsquema, codigo) === (nfse ? 0 : 1))));
const foraDaCorrelacao = (indOp, cct) => tem(comTributacao("RTC009", { cst: cct.slice(0, 3), cct }, indOp), "informacao", "Combinação de indOp e cClassTrib fora da correlação", "servico[0].ibscbs");
conferir("a correlação só é conferida com códigos que valem", foraDaCorrelacao("100301", "200048") && !foraDaCorrelacao("030101", "200048")
  && !foraDaCorrelacao("999999", "000001") && !foraDaCorrelacao("100301", "999999") && !foraDaCorrelacao("100301", "400001"));

console.log("\n== prazo do IBS e da CBS ==");
const semOGrupo = (versaoEsquema, rps, { codigo = "010101", simplesNacional } = {}) =>
  daNota(analisarIbsCbs, { versaoEsquema, rps, prestador: { simplesNacional }, servico: [{ codigo }] })[0];
const [ANTES, NO_DIA, DEPOIS, EM_JANEIRO, EM_MARCO] = ["2026-09-30", "2026-10-01", "2026-12-15", "2027-01-04", "2027-03-01"].map((competencia) => ({ competencia }));
const { prazos, orientacao, fonte: fonteDoAto, plataformaDigital } = dados.regras.prazoDoIbsCbs;
conferir("a data da E0855 sai do texto oficial", dataDaRegra(regraDoAnexo(contextos.RTC009, contextos.RTC009.chaves.grupoIbsCbs, "E0855").regra) === "2026-10-01"
  && regraDoAnexo(contexto, contexto.chaves.grupoIbsCbs, "E0855") === null);
["", "RTC007", "RTC009"].forEach((versaoEsquema) => {
  const [antes, noDia, depois] = [ANTES, NO_DIA, DEPOIS].map((rps) => semOGrupo(versaoEsquema, rps));
  const citaE0855 = versaoEsquema === "RTC009";
  conferir(`antes de 01/10/2026 é informação; a partir dela, alerta (${versaoEsquema || "sem versaoEsquema"})`, antes.severidade === "informacao" && !antes.detalhe.includes("E0855")
    && !antes.detalhe.includes(orientacao.texto) && antes.detalhe.includes("no subitem 01.01 é obrigatório a partir de 01/10/2026") && antes.detalhe.endsWith("A competência da nota é 30/09/2026.")
    && [noDia, depois].every(({ severidade, detalhe }) => severidade === "alerta" && detalhe.includes(orientacao.texto)), `${antes.detalhe} || ${noDia.detalhe}`);
  conferir(`E0855 e a dúvida sobre a orientação do Portal só com RTC009 (${versaoEsquema || "sem versaoEsquema"})`, depois.detalhe.startsWith("Regra E0855: ") === citaE0855
    && depois.detalhe.includes("Não há confirmação de que isso valha no leiaute 1.02") === citaE0855 && Boolean(depois.escopo) === citaE0855
    && depois.fonte === [citaE0855 ? "Anexo I 1.02 (regra E0855 de IBSCBS)" : "", fonteDoAto, orientacao.fonte].filter(Boolean).join("; "), depois.fonte);
});
conferir("sem competência, vale a data de emissão do RPS", semOGrupo("", { dataEmissao: "2026-09-30T23:59:59-03:00" }).severidade === "informacao"
  && semOGrupo("", { competencia: "2026-10-01", dataEmissao: "2026-09-30T23:59:59-03:00" }).severidade === "alerta");
conferir("sem nenhuma data, é alerta e diz o que falta", semOGrupo("", undefined).severidade === "alerta" && semOGrupo("", {}).detalhe.endsWith("O JSON não traz rps.competencia nem rps.dataEmissao."));
const inicioDo = (codigo, simplesNacional) => /a partir de (\d{2}\/\d{2}\/\d{4})/.exec(semOGrupo("", ANTES, { codigo, simplesNacional }).detalhe)?.[1];
conferir("cada subitem segue o prazo do Ato", ["010301", "010501", "010901", "160101", "990201", "990301", "990305", "990401", "990501"].every((codigo) => inicioDo(codigo) === "01/03/2027")
  && inicioDo("990101") === "01/01/2027" && ["010101", "160201", "140101", 10101].every((codigo) => inicioDo(codigo) === "01/10/2026"));
conferir("optante do Simples Nacional tem o próprio prazo", ["010101", "010501", "990101", "990301"].every((codigo) => inicioDo(codigo, true) === "01/03/2027") && inicioDo("010101", false) === "01/10/2026"
  && semOGrupo("", DEPOIS, { simplesNacional: true }).severidade === "informacao");
const SO_EM_MARCO = [["010101", true], ["990101", true], ["990201", false], ["990301", false], ["990401", false], ["990501", false]];
conferir("em janeiro de 2027, só alerta quem já é obrigado", SO_EM_MARCO.every(([codigo, simplesNacional]) => semOGrupo("", EM_JANEIRO, { codigo, simplesNacional }).severidade === "informacao"
  && semOGrupo("", EM_MARCO, { codigo, simplesNacional }).severidade === "alerta") && ["010101", "990101"].every((codigo) => semOGrupo("", EM_JANEIRO, { codigo, simplesNacional: false }).severidade === "alerta"));
conferir("optante: diz a data de quem está no regime regular, que o JSON não informa", semOGrupo("", EM_JANEIRO, { simplesNacional: true }).detalhe
  .includes("a partir de 01/03/2027 para optante do Simples Nacional fora do regime regular do IBS e da CBS (no regime regular: 01/10/2026).")
  && semOGrupo("", EM_JANEIRO, { codigo: "990301", simplesNacional: true }).detalhe.includes("no subitem 99.03 é obrigatório a partir de 01/03/2027. "));
const doOptante = semOGrupo("RTC009", DEPOIS, { simplesNacional: true });
conferir("optante com RTC009: a E0855 aparece junto com a nota do Anexo I que a contradiz", doOptante.severidade === "alerta" && doOptante.detalhe.startsWith("Regra E0855: ")
  && doOptante.detalhe.includes(contextos.RTC009.porChave.get(contextos.RTC009.chaves.grupoIbsCbs).notas), doOptante.detalhe);
conferir("diz os outros prazos quando o JSON não decide", semOGrupo("", DEPOIS).detalhe.includes("(optante do Simples Nacional fora do regime regular do IBS e da CBS: 01/03/2027; plataforma digital: 01/03/2027)")
  && semOGrupo("", DEPOIS, { simplesNacional: false }).detalhe.includes("a partir de 01/10/2026 (plataforma digital: 01/03/2027).")
  && semOGrupo("", DEPOIS, { codigo: "010501" }).detalhe.includes("a partir de 01/03/2027. "));
conferir("serviço sem código: diz o intervalo dos prazos", semOGrupo("", DEPOIS, { codigo: "" }).detalhe.includes("começa entre 01/10/2026 e 01/03/2027, conforme o serviço."));
conferir("prazos do Ato em ordem e com data", prazos.every(({ desde, simplesNacional, servicos }) => [desde, simplesNacional, plataformaDigital].every((data) => /^\d{4}-\d{2}-\d{2}$/.test(data))
  && desde <= simplesNacional && servicos.every((prefixo) => /^\d*$/.test(prefixo))) && prazos.at(-1).servicos.join() === ""
  && prazos.flatMap(({ alineas }) => alineas).sort().join("") === "bcdefgh");
conferir("com o grupo, não há aviso de prazo", ESQUEMAS.every((versaoEsquema) => !daNota(analisarIbsCbs, { ...notaLimpa, versaoEsquema }).some(({ titulo }) => titulo === "JSON sem o grupo ibscbs")));

console.log("\n== conferências tiradas do de-para ==");
conferir("nota limpa sem alerta do de-para", daNota(analisarPeloDePara, notaLimpa).filter((item) => item.severidade !== "informacao").length === 0,
  resumo(daNota(analisarPeloDePara, notaLimpa)));
const pelaOrigem = daNota(analisarPeloDePara, {
  servico: [{ ...servicoLimpo, iss: { ...servicoLimpo.iss, tipoTributacao: 1 }, infExterior: { modoPrestacao: "2" } }, servicoLimpo],
  intermediario: { codigoNif: "1" }
});
conferir("dois serviços, conversão, número como texto e campo documentado não lido",
  tem(pelaOrigem, "alerta", "Mais de um serviço na mesma nota", "servico")
  && tem(pelaOrigem, "informacao", "Conversão de tipoTributacao para tribISSQN", "servico[0].iss.tipoTributacao")
  && tem(pelaOrigem, "alerta", "Número enviado como texto em campo que a lib só lê como número", "servico[0].infExterior.modoPrestacao")
  && tem(pelaOrigem, "alerta", "Campo documentado que a lib do Nacional não lê", "intermediario.codigoNif"), resumo(pelaOrigem));
const conversao = pelaOrigem.find((item) => item.titulo === "Conversão de tipoTributacao para tribISSQN");
conferir("conversão cita o significado do anexo e a sondagem da lib", conversao?.detalhe.includes("Não Incidência") && conversao?.fonte.includes("sondagem"), conversao?.detalhe);

console.log("\n== formato dos achados ==");
const todos = [...esquemaTrocado, ...comMarca("naoAceito").flatMap(([caminho]) => pelaNt009(caminho, "RTC009")), ...soNaRestrita, ...declarativas, ...textos, ...nomes, ...tipos, ...documentos, ...leiaute, ...valores, ...retencoes, ...semEsquema, ...semCodigo, ...propriaSemEsquema, ...iss, ...ibscbs, ...pelaOrigem];
conferir("todo achado de cada módulo traz fonte, detalhe e lista de tags", todos.length > 0 && bemFormados(todos));

console.log(falhas === 0 ? "\nTeste dos módulos do validador passou." : `\n${falhas} teste(s) falharam.`);
process.exit(falhas === 0 ? 0 : 1);
