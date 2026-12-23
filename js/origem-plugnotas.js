import { criar } from "./shared.js";
import { blocoRecolhido, grupoDoPopup } from "./info.js";
import { enumerar, textosDasMarcas } from "./textos-nt009.js";

export const AVISO_DE_INCONSISTENCIA = "Há inconsistências entre as fontes desta tag. Para uma informação precisa, valide nos scripts.";
const CAMPO_DO_ESQUEMA = "versaoEsquema";
const TITULO_DA_GERACAO = "Valores e geração";
const NOTA_DA_CONFERENCIA = "A conferência compara o JSON enviado com o XML. A API pode completar dados do prestador pelo cadastro e calcular valores antes da lib; nesses casos o valor não bate.";

const MARCAS_DO_GETRPS = {
  primeiroServico: "usa só o primeiro serviço",
  soma: "soma os valores de todos os serviços",
  arredondamento: "arredonda o valor",
  data: "formata a data",
  condicional: "tem valor condicional"
};

const LIGACOES = {
  mapping: "Ligação pelo Mapping.json, que liga a chave da lib à tag.",
  documentacao: "Ligação pela documentação da API.",
  componente: "Ligação inferida pelos nomes do script e do mapeamento do componente, usados só como apoio.",
  nome: "Ligação inferida pelo nome da chave e pelos códigos que a tag aceita.",
  substituicao: "Ligação pela troca de campo descrita na documentação da API."
};

const SIGNIFICADO_DOS_SELOS = {
  "Convertido": "O PlugNotas muda o valor do JSON antes de gravar a tag: tabela de códigos, arredondamento, data, concatenação ou soma. Detalhes no ícone da tag.",
  "Condicional": "A tag só é gravada quando outros campos do JSON têm certos valores. Detalhes no ícone da tag.",
  "Muda no RTC007": "O preenchimento muda a partir do versaoEsquema RTC007, e o RTC009 inclui essa mudança. Detalhes no ícone da tag.",
  "Muda no RTC009": "Com versaoEsquema RTC009, a tag vem de outro campo do JSON, recebe outro valor ou só existe no leiaute 1.02. Detalhes no ícone da tag.",
  "Erro 400 com RTC009": "A API ainda não aceita o campo que preenche esta tag. Detalhes no ícone da tag."
};

export function ehDaDps(entrada) {
  return `${entrada.caminho}${entrada.tag}`.includes("/DPS/");
}

function origens(plugnotas) {
  return plugnotas?.origens || [];
}

function camposDasOrigens(plugnotas) {
  return origens(plugnotas).flatMap((origem) => origem.campos || []);
}

export function temConversao(plugnotas) {
  return origens(plugnotas).some((origem) => origem.tabelas?.length
    || (origem.campos || []).some((campo) => campo.modo && campo.modo !== "copia")
    || (origem.marcas || []).some((marca) => marca !== "condicional"));
}

export function temInconsistencia(plugnotas) {
  return Boolean(plugnotas?.inconsistencias?.length);
}

function condicoes(plugnotas) {
  return camposDasOrigens(plugnotas).flatMap((campo) => campo.condicoes || []);
}

function semCampoAceito(plugnotas) {
  const documentados = plugnotas.documentacao || [];
  return documentados.length > 0 && documentados.every((documentado) => documentado.naoAceito && !documentado.naoAceito.exceto);
}

function criarSelo(texto, classe = "badge-neutral") {
  return criar("span", { class: `badge ${classe} depara-selo`, title: SIGNIFICADO_DOS_SELOS[texto], texto });
}

function selos(plugnotas) {
  if (semCampoAceito(plugnotas)) return [criarSelo("Erro 400 com RTC009", "badge-error")];
  const lista = [];
  if (temConversao(plugnotas)) lista.push("Convertido");
  if (condicoes(plugnotas).some((condicao) => condicao.campo !== CAMPO_DO_ESQUEMA)) lista.push("Condicional");
  (plugnotas.mudaCom || []).forEach((esquema) => lista.push(`Muda no ${esquema}`));
  return lista.map((texto) => criarSelo(texto));
}

function marcaDeInconsistencia() {
  return criar("span", { class: "depara-inconsistencia", title: AVISO_DE_INCONSISTENCIA, texto: "Inconsistências nas fontes" });
}

const TEXTOS_DA_SITUACAO = {
  semCampoJson: () => "No PlugNotas: preenchida sem campo do JSON identificado (valor fixo, numeração ou cadastro da empresa).",
  camposPrefeitura: (plugnotas) => `No PlugNotas: sem campo próprio no JSON. Pode ser enviada pelos campos da prefeitura (camposPrefeitura), com o nome ${plugnotas.campoPrefeitura}.`,
  semOrigem: () => "No PlugNotas: campo do JSON não identificado nas fontes analisadas."
};

const textoDaSituacaoNoPlugNotas = (plugnotas) => (TEXTOS_DA_SITUACAO[plugnotas.situacao] || TEXTOS_DA_SITUACAO.semOrigem)(plugnotas);

export function resumoDoPlugNotas(entrada) {
  if (!ehDaDps(entrada)) return criar("p", { class: "depara-plugnotas depara-sem-origem", texto: "Gerada pelo Nacional na autorização da NFS-e." });
  const plugnotas = entrada.plugnotas;
  if (!plugnotas) return null;
  const aviso = temInconsistencia(plugnotas) ? marcaDeInconsistencia() : null;
  if (plugnotas.situacao !== "preenchida") {
    return criar("div", { class: "depara-plugnotas" }, [
      criar("span", { class: "depara-sem-origem", texto: textoDaSituacaoNoPlugNotas(plugnotas) }),
      aviso
    ]);
  }
  return criar("div", { class: "depara-plugnotas" }, [
    criar("span", { class: "depara-rotulo", texto: "No PlugNotas" }),
    ...(plugnotas.json || []).map((campo) => criar("code", { class: "campo-json", texto: campo })),
    ...selos(plugnotas),
    aviso
  ]);
}

function listaDeValores(valores) {
  return enumerar(valores.map((valor) => ({ ausente: "ausente", true: "verdadeiro", false: "falso" }[valor] || valor)), "ou");
}

export function textoDaCondicao(condicao) {
  if (condicao.campo === CAMPO_DO_ESQUEMA) {
    return condicao.tipo === "quando" ? `Só com versaoEsquema ${listaDeValores(condicao.valores)}.` : `Fora do versaoEsquema ${listaDeValores(condicao.valores)}.`;
  }
  return condicao.tipo === "quando"
    ? `Só é gravado quando ${condicao.campo} for ${listaDeValores(condicao.valores)}.`
    : `Não é gravado quando ${condicao.campo} for ${listaDeValores(condicao.valores)}.`;
}

export function textoDoModo(campo) {
  const modos = {
    copia: "copiado sem conversão",
    arredondamento: "arredondado pela lib (regra de arredondamento não confirmada)",
    data: `data no formato ${String(campo.formato || "").replace("YYYY", "AAAA")}${campo.fuso ? `, fuso ${campo.fuso}` : ""}`,
    concatenacao: "concatenado com os outros campos desta origem",
    soma: "somado aos outros campos desta origem",
    transformado: "transformado pela lib"
  };
  return modos[campo.modo] || "";
}

function valorDaTabela(valor) {
  if (Array.isArray(valor)) return valor.join(", ");
  return valor === "" ? "(vazio)" : { ausente: "ausente", true: "verdadeiro", false: "falso" }[valor] || String(valor);
}

function tabelaDeConversao(tabela) {
  const esquema = tabela.esquema ? ` ${tabela.esquema === "RTC007" ? "com" : "sem"} versaoEsquema RTC007` : "";
  return [
    criar("p", { class: "popup-mensagem", texto: `Conversão${esquema}:` }),
    criar("table", { class: "popup-tabela" }, [
      criar("thead", {}, [criar("tr", {}, [criar("th", { texto: "No JSON" }), criar("th", { texto: "Gravado" })])]),
      criar("tbody", {}, Object.entries(tabela.valores).map(([entrada, saida]) =>
        criar("tr", {}, [criar("td", { texto: valorDaTabela(entrada) }), criar("td", { texto: valorDaTabela(saida) })])))
    ])
  ];
}

function textoDaFonte(origem) {
  const chave = `chave ${origem.chave}${origem.linha ? ` (${origem.linha})` : ""}`;
  if (origem.fonte === "lib") return `Lib do PlugNotas, ${chave}.`;
  if (origem.fonte === "getRps") return `getRps.js, ${chave}, uso no Nacional não confirmado.`;
  return "";
}

const notasConferidas = (quantidade) => (quantidade === 1 ? "1 nota conferida" : `${quantidade} notas conferidas`);

function textosDasNotas(origem) {
  const notas = origem.notas;
  if (!notas) return [];
  const textos = [];
  if (notas.semSinais) textos.push(`Em ${notasConferidas(notas.semSinais)}, o texto saiu com sinais, acentos, espaços ou quebras de linha diferentes.`);
  if (notas.semTag) textos.push(`Em ${notasConferidas(notas.semTag)}, o campo veio no JSON e a tag não saiu no XML.`);
  return textos;
}

function textoDaHeranca(origem, libComRtc009) {
  const ligacao = `Ligação lida no leiaute ${origem.herdadaDo}.`;
  if (libComRtc009 && origem.fonte === "lib") return `${ligacao} O campo do JSON foi lido na lib com RTC009.`;
  return `${ligacao} Vale aqui porque o RTC009 inclui as regras do RTC007; falta confirmar com RTC009, na lib ou em uma nota.`;
}

function textoDaDocumentacao({ tipo, tamanho, valores, padrao }) {
  const partes = [
    tipo,
    tamanho ? `até ${tamanho} caracteres` : "",
    valores?.length ? `valores ${valores.join(", ")}` : "",
    padrao !== undefined ? `padrão ${padrao}` : ""
  ].filter(Boolean);
  return partes.length ? `Na documentação da API: ${partes.join(" · ")}.` : "";
}

const paragrafos = (classe, textos) => textos.filter(Boolean).map((texto) => criar("p", { class: classe, texto }));

function linhasDoCampo(campo, origem, documentacao) {
  const lido = (origem.campos || []).find(({ json }) => json === campo);
  const documentado = documentacao.find((item) => item.campo === campo);
  const modo = lido ? textoDoModo(lido) : "";
  return [
    criar("p", { class: "popup-texto" }, [criar("code", { texto: campo }), modo ? ` ${modo}` : ""]),
    ...(documentado ? paragrafos("popup-mensagem", [textoDaDocumentacao(documentado), ...textosDasMarcas(documentado)]) : []),
    ...paragrafos("popup-mensagem", (lido?.condicoes || []).map(textoDaCondicao)),
    ...(origem.tabelas || []).filter(({ json }) => json === campo).flatMap(tabelaDeConversao),
    ...(origem.exigeNumero?.includes(campo) ? paragrafos("popup-mensagem", [`A lib só usa ${campo} quando ele vem como número; como texto, é ignorado.`]) : [])
  ];
}

function blocoDaOrigem(origem, libComRtc009, documentacao = []) {
  const campos = [...new Set([...(origem.campos || []), ...(origem.tabelas || [])].map(({ json }) => json))];
  const marcas = (origem.marcas || []).map((marca) => MARCAS_DO_GETRPS[marca]).filter(Boolean);
  return criar("div", { class: "popup-regra" }, [
    ...campos.flatMap((campo) => linhasDoCampo(campo, origem, documentacao)),
    ...paragrafos("popup-mensagem", [marcas.length ? `O getRps.js ${listaDeValores(marcas)}.` : ""]),
    ...paragrafos("popup-nota", [
      textoDaFonte(origem),
      LIGACOES[origem.ligacao],
      origem.trocaDe?.length ? `Entra no lugar de ${enumerar(origem.trocaDe)}.` : "",
      origem.herdadaDo ? textoDaHeranca(origem, libComRtc009) : "",
      ...textosDasNotas(origem)
    ])
  ]);
}

function avisoComInconsistencias({ inconsistencias = [] }) {
  if (!inconsistencias.length) return [];
  const nasNotas = inconsistencias.some((item) => item.tipo === "divergenciaNasNotas");
  return [
    criar("p", { class: "popup-inconsistencia", texto: AVISO_DE_INCONSISTENCIA }),
    blocoRecolhido(`Inconsistências (${inconsistencias.length})`, [
      ...inconsistencias.map((item) => criar("div", { class: "popup-regra" }, [
        criar("p", { class: "popup-texto", texto: item.texto }),
        item.fontes?.length ? criar("p", { class: "popup-mensagem", texto: `Fontes: ${item.fontes.join("; ")}` }) : null
      ])),
      ...paragrafos("popup-nota", [nasNotas ? NOTA_DA_CONFERENCIA : ""])
    ])
  ];
}

export function blocoDoApoio(entrada, libComRtc009 = false) {
  const { origens: origensDeApoio = [], tx2, datasets, linhas, leiaute } = entrada.plugnotas?.apoio || {};
  const conteudo = [
    ...origensDeApoio.map((origem) => blocoDaOrigem(origem, libComRtc009)),
    ...paragrafos("popup-mensagem", [
      tx2?.length ? `Campos do TX2 lidos pelo script: ${tx2.join(", ")}.` : "",
      datasets?.length ? `Campos do mapeamento: ${datasets.join(", ")}.` : "",
      linhas?.length ? `Script do Nacional (LoadEnvio.txt), linha(s) ${linhas.join(", ")}.` : ""
    ])
  ];
  if (!conteudo.length) return null;
  if (leiaute) conteudo.push(criar("p", { class: "popup-nota", texto: `Nomes do script e do mapeamento do leiaute ${leiaute}.` }));
  return blocoRecolhido("Fontes de apoio (componente e getRps.js)", conteudo, { classe: "popup-apoio" });
}

export function grupoDaGeracao(entrada, libComRtc009 = false) {
  const { plugnotas } = entrada;
  if (!ehDaDps(entrada)) return grupoDoPopup(TITULO_DA_GERACAO, paragrafos("popup-vazio", ["Tag gerada pelo Nacional na autorização da NFS-e; não vem do JSON."]));
  if (!plugnotas) return null;
  const semPreenchimento = plugnotas.situacao === "preenchida" ? "" : textoDaSituacaoNoPlugNotas(plugnotas);
  return grupoDoPopup(TITULO_DA_GERACAO, [
    ...paragrafos("popup-vazio", [semPreenchimento]),
    ...origens(plugnotas).map((origem) => blocoDaOrigem(origem, libComRtc009, plugnotas.documentacao)),
    ...avisoComInconsistencias(plugnotas)
  ]);
}
