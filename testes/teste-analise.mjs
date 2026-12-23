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
conferir("indOp fora do anexo VII, cClassTrib ausente e destinatário sem identificação",
  tem(ibscbs, "alerta", "indOp fora da tabela do anexo VII", "servico[0].ibscbs.codigoOperacao")
  && tem(ibscbs, "erro", "cClassTrib do IBS e da CBS ausente", "servico[0].ibscbs.valores.tributacao.cct")
  && tem(ibscbs, "alerta", "Destinatário do IBS e da CBS sem identificação", "servico[0].ibscbs.destinatario"), resumo(ibscbs));
const naRaiz = daNota(analisarIbsCbs, { servico: [servicoLimpo], ibscbs: { codigoOperacao: "999999" } });
conferir("grupo ibscbs na raiz: aviso de lugar e conferência do conteúdo",
  tem(naRaiz, "alerta", "Grupo ibscbs fora do lugar documentado", "ibscbs") && tem(naRaiz, "alerta", "indOp fora da tabela do anexo VII", "ibscbs.codigoOperacao"), resumo(naRaiz));
conferir("IBS e CBS da correlação sem achado", daNota(analisarIbsCbs, notaLimpa).length === 0, resumo(daNota(analisarIbsCbs, notaLimpa)));
const cstAusente = (versaoEsquema) => daNota(analisarIbsCbs, { versaoEsquema, servico: [{ ibscbs: { valores: { tributacao: { cct: "000001" } } } }] })[0];
conferir("CST ausente cita o grupo e a posição de cada leiaute", cstAusente("RTC007").detalhe === "No leiaute 1.01, CST tem ocorrência 1-1 no grupo gIBSCBS."
  && cstAusente("RTC009").detalhe === "No leiaute 1.02, CST tem ocorrência 1-1 no grupo trib." && cstAusente("RTC009").tags.join().endsWith("IBSCBS/valores/trib/CST"), cstAusente("RTC009").detalhe);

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
