import { nomeDoItem, textoDaMarca } from "../textos-nt009.js";
import { achado, ESCOPO_NACIONAL } from "./achado.js";
import { informado, resolverCaminho } from "./caminhos.js";
import { chaveDaEntrada, fonteDaDocumentacao } from "./contexto.js";

const CONDICOES = {
  "": () => true,
  maiorQueZero: (valor) => Number(valor) > 0,
  diferenteDeZero: (valor) => Number(valor) !== 0
};

const AVISOS = [
  {
    marca: "naoAceito", severidade: "erro", titulo: "Campo ainda não aceito pela API",
    vale: ({ comRtc009 }, { soComRtc009 }) => comRtc009 || !soComRtc009,
    dispara: (valor, { exceto = [] }) => !exceto.includes(String(valor))
  },
  {
    marca: "recusadoComRtc009", severidade: "erro", titulo: "Campo recusado com RTC009",
    vale: ({ comRtc009 }) => comRtc009,
    dispara: (valor, { quando }) => CONDICOES[quando](valor)
  },
  {
    marca: "valoresSoComRtc009", severidade: "erro", titulo: "Valor que só vale com RTC009",
    vale: ({ comRtc009 }) => !comRtc009,
    dispara: (valor, valores) => valores.includes(String(valor))
  },
  {
    marca: "soComRtc009", severidade: "alerta", titulo: "Campo que a API ignora sem RTC009",
    vale: ({ comRtc009 }) => !comRtc009,
    dispara: () => true,
    complemento: "naoAceito"
  }
];

const dentroDe = (caminho, grupo) => caminho.startsWith(`${grupo}.`) || caminho.startsWith(`${grupo}[]`);

export function analisarPelaNt009(nota, contexto, registrar) {
  const { campos, grupos } = contexto.documentacao;
  const marcadoAcima = (caminho, marca) => Object.entries(grupos).some(([grupo, marcas]) => marcas[marca] && dentroDe(caminho, grupo));
  Object.entries({ ...campos, ...grupos }).forEach(([caminho, marcas]) => {
    AVISOS.filter(({ marca, vale }) => marcas[marca] && vale(contexto, marcas) && !marcadoAcima(caminho, marca)).forEach((aviso) => {
      resolverCaminho(nota, caminho).filter(({ valor }) => informado(valor) && aviso.dispara(valor, marcas[aviso.marca]))
        .forEach((ponto) => registrar(montarAviso(aviso, caminho, marcas, ponto.caminho, contexto)));
    });
  });
  avisarItensSoDaRestrita(nota, contexto, registrar);
}

function montarAviso({ marca, severidade, titulo, complemento }, caminho, marcas, campo, contexto) {
  const tags = (marcas[marca].substitutos || [caminho]).flatMap((alvo) => tagsDoCampo(contexto.leiauteDaNt009, alvo));
  const item = marcas.naoAceito?.item || marcas.liberado?.item
    || tags.map((chave) => contexto.leiauteDaNt009.porChave.get(chave).item).find(Boolean);
  const detalhe = [marca, complemento].filter((nome) => marcas[nome]).map((nome) => textoDaMarca(nome, marcas)).join(" ");
  return daNt009(achado(severidade, titulo, campo, detalhe, fonteDaDocumentacao(contexto), tags), item, contexto);
}

const daNt009 = (registro, item, contexto) => ({
  ...registro, escopo: ESCOPO_NACIONAL, ...(item && { item }), ...(contexto.leiauteDaNt009 && { leiaute: contexto.leiauteDaNt009.id })
});

function tagsDoCampo(leiaute, caminho) {
  const preenchidasPor = (condicao) => (leiaute?.entradas || []).filter(({ plugnotas }) => plugnotas?.json?.some(condicao)).map(chaveDaEntrada);
  const doCampo = preenchidasPor((json) => json === caminho);
  if (doCampo.length) return doCampo;
  const doGrupo = grupoComum(preenchidasPor((json) => dentroDe(json, caminho)), leiaute);
  return doGrupo ? [doGrupo] : [];
}

function grupoComum(chaves, leiaute) {
  if (chaves.length === 0) return "";
  const caminhos = chaves.map((chave) => chave.split("/"));
  const diferente = caminhos[0].findIndex((parte, posicao) => caminhos.some((partes) => partes[posicao] !== parte));
  const comum = caminhos[0].slice(0, diferente === -1 ? caminhos[0].length - 1 : diferente);
  while (comum.length && !leiaute.porChave.has(comum.join("/"))) comum.pop();
  return comum.join("/");
}

function avisarItensSoDaRestrita(nota, contexto, registrar) {
  const { ambiente, comRtc009, leiauteDaNt009, situacao } = contexto;
  if (ambiente !== "producao" || !comRtc009 || !leiauteDaNt009 || !situacao) return;
  situacao.itens.filter((item) => item.situacao === "restrita").forEach((item) => {
    const informadas = leiauteDaNt009.entradas.filter((entrada) => entrada.item === item.id).flatMap((entrada) => (entrada.plugnotas?.json || [])
      .flatMap((json) => resolverCaminho(nota, json)).filter(({ valor }) => informado(valor)).map(({ caminho }) => ({ caminho, entrada })));
    if (informadas.length === 0) return;
    registrar(daNt009(achado("erro", "Item da NT 009 fora da produção", informadas[0].caminho,
      `${nomeDoItem(item)}. ${situacao.situacoes.restrita.significado}`, situacao.fontes[item.fontes[0]].titulo,
      [...new Set(informadas.map(({ entrada }) => chaveDaEntrada(entrada)))]), item.id, contexto));
  });
}
