import { readFileSync } from "node:fs";
import { COLUNAS, colunaDaRegra } from "../js/colunas-ibscbs.js";

let falhas = 0;
const conferir = (titulo, condicao, extra = "") => {
  if (condicao) console.log(`  ok   ${titulo}`);
  else { console.log(`  FALHA ${titulo} ${extra}`); falhas++; }
};

const ler = (nome) => JSON.parse(readFileSync(`./definicoes/${nome}.json`, "utf8"));
const catalogo = ler("situacao-nt009");
const { itens, fontes } = catalogo;
const porId = new Map(itens.map((item) => [item.id, item]));
const ids = (lista) => lista.map((item) => item.id).join(", ");

const dataValida = (texto) => /^\d{4}-\d{2}-\d{2}$/.test(texto) && new Date(`${texto}T00:00:00Z`).toISOString().startsWith(texto);

console.log("\n== catálogo da NT 009: formato ==");
const numerosDaNota = Array.from({ length: 20 }, (_, posicao) => `2.${posicao + 1}`);
const ausentes = numerosDaNota.filter((numero) => porId.get(numero)?.item !== numero);
conferir("os 20 itens da nota técnica estão no catálogo", ausentes.length === 0, ausentes.join(", "));
conferir("nenhum id repetido", porId.size === itens.length);
conferir("as quatro situações pedidas", Object.values(catalogo.situacoes).map((situacao) => situacao.rotulo).join("|")
  === "Em produção|Só em produção restrita|Ainda não disponível|Não confirmado");
const semTexto = itens.filter((item) => !item.assunto || !catalogo.situacoes[item.situacao]
  || !catalogo.situacoesNoPlugNotas[item.plugnotas?.situacao] || !item.plugnotas.detalhe);
conferir("todo item com assunto, situação e situação no PlugNotas", semTexto.length === 0, ids(semTexto));
const semFonte = itens.filter((item) => !item.fontes.length || item.fontes.some((fonte) => !fontes[fonte]));
conferir("todo item com fonte cadastrada", semFonte.length === 0, ids(semFonte));
const fontesInvalidas = Object.entries(fontes).filter(([, fonte]) => !fonte.titulo || !fonte.url.startsWith("https://")
  || !dataValida(fonte.conferidaEm) || (fonte.atualizadaEm && !dataValida(fonte.atualizadaEm)));
conferir("toda fonte com título, endereço e data da conferência", fontesInvalidas.length === 0, fontesInvalidas.map(([id]) => id).join(", "));
const fontesUsadas = new Set([
  ...itens.flatMap((item) => [...item.fontes, ...(item.mudancas || []).map((mudanca) => mudanca.fonte)]),
  ...catalogo.regrasDesligadas.map((registro) => registro.fonte),
  ...["nacional-101", "nacional-102"].flatMap((leiaute) => ler(leiaute).fontes),
  ...Object.values(ler("ibscbs").fontes)
]);
const fontesSemUso = Object.keys(fontes).filter((fonte) => !fontesUsadas.has(fonte));
conferir("nenhuma fonte sem uso", fontesSemUso.length === 0, fontesSemUso.join(", "));
const colunas = [...Object.values(COLUNAS), ...ler("ibscbs").regraDosIndOp.colunas.map(colunaDaRegra).filter(({ explicacao }) => explicacao)];
const colunasIncompletas = colunas.filter(({ titulo, explicacao, fontes: citadas }) => !titulo || !explicacao || !citadas.length || citadas.some((fonte) => !fontes[fonte]));
conferir("toda coluna da relação IBS e CBS com explicação e fonte cadastrada", colunasIncompletas.length === 0, colunasIncompletas.map(({ titulo }) => titulo).join(", "));
conferir("nenhum título de coluna com duas explicações", new Set(colunas.map(({ titulo }) => titulo)).size === new Set(colunas.map(({ titulo, explicacao }) => `${titulo} ${explicacao}`)).size);
conferir("a data da conferência é a mais recente das fontes", catalogo.conferidoEm
  === Object.values(fontes).map((fonte) => fonte.conferidaEm).sort().at(-1));
conferir("textos sem travessão", !/[—–]/.test(JSON.stringify([catalogo, colunas])));
const publicados = ["nacional-101", "nacional-102"].map((nome) => ler(nome).leiaute);
conferir("os dois leiautes publicados, com nome e significado, e o da NT 009 primeiro",
  Object.keys(catalogo.leiautes).join() === [...publicados].reverse().join()
  && Object.values(catalogo.leiautes).every((leiaute) => leiaute.rotulo && leiaute.significado && (!leiaute.producaoDesde || dataValida(leiaute.producaoDesde))));

console.log("\n== catálogo da NT 009: situação e datas ==");
const datasCombinam = {
  producao: (item) => dataValida(item.producaoDesde) && !item.previsao,
  restrita: (item) => dataValida(item.restritaDesde) && !item.producaoDesde,
  indisponivel: (item) => !item.restritaDesde && !item.producaoDesde,
  naoConfirmado: (item) => Boolean(item.observacao)
};
const incoerentes = itens.filter((item) => !datasCombinam[item.situacao](item)
  || [item.restritaDesde, item.producaoDesde, item.previsao].some((data) => data && !dataValida(data)));
conferir("as datas combinam com a situação", incoerentes.length === 0, ids(incoerentes));
const futuras = itens.filter((item) => [item.restritaDesde, item.producaoDesde].some((data) => data > catalogo.conferidoEm));
conferir("nenhuma liberação com data posterior à conferência", futuras.length === 0, ids(futuras));
const vencidas = itens.filter((item) => item.previsao && item.previsao < catalogo.conferidoEm);
conferir("nenhuma previsão anterior à conferência", vencidas.length === 0, ids(vencidas));
const invertidas = itens.filter((item) => item.restritaDesde && item.producaoDesde && item.restritaDesde > item.producaoDesde);
conferir("a produção nunca vem antes da produção restrita", invertidas.length === 0, ids(invertidas));
const datasPorRelease = new Map();
for (const item of itens.filter((candidato) => /^Release \d$/.test(candidato.release) && candidato.item && candidato.situacao === "producao")) {
  datasPorRelease.set(item.release, new Set([...(datasPorRelease.get(item.release) || []), `${item.restritaDesde} ${item.producaoDesde}`]));
}
conferir("itens do mesmo release com as mesmas datas", datasPorRelease.size > 0 && [...datasPorRelease.values()].every((datas) => datas.size === 1),
  JSON.stringify([...datasPorRelease].map(([release, datas]) => [release, [...datas]])));
const aceitosSemLiberacao = itens.filter((item) => item.situacao === "indisponivel" && item.plugnotas.situacao === "aceito");
conferir("nenhum item indisponível no Nacional aparece como aceito no PlugNotas", aceitosSemLiberacao.length === 0, ids(aceitosSemLiberacao));
const semData = itens.filter((item) => item.situacao === "producao" && item.item && !item.release && !item.observacao);
conferir("item fora dos releases explica de onde vem a data", semData.length === 0, ids(semData));

console.log("\n== catálogo da NT 009: tags, regras e rotas ==");
const caminhoValido = (tag) => /^[A-Za-z]+$/.test(tag) || /^NFSe\/infNFSe\/[A-Za-z0-9/]+$/.test(tag);
const tagsInvalidas = itens.flatMap((item) => item.tags).filter((tag) => !caminhoValido(tag));
conferir("tag pelo nome ou pelo caminho completo", tagsInvalidas.length === 0, tagsInvalidas.join(", "));
const todasAsTags = itens.flatMap((item) => item.tags);
conferir("nenhuma tag em dois itens", new Set(todasAsTags).size === todasAsTags.length);
const mudancas = itens.flatMap((item) => (item.mudancas || []).map((mudanca) => ({ item, ...mudanca })));
const mudancasInvalidas = mudancas.filter(({ de, para, detalhe, fonte }) => !caminhoValido(de) || (para ? !caminhoValido(para) : !detalhe)
  || (fonte && !fontes[fonte]));
conferir("toda mudança com origem e destino, ou com o motivo da saída", mudancasInvalidas.length === 0, mudancasInvalidas.map(({ de }) => de).join(", "));
conferir("nenhuma tag muda para dois lugares", new Set(mudancas.map(({ de }) => de)).size === mudancas.length);
const regras = itens.flatMap((item) => item.regras || []);
conferir("código de regra no formato do Anexo I, sem repetição", regras.every((codigo) => /^E\d{4}$/.test(codigo)) && new Set(regras).size === regras.length);
const desligadasInvalidas = catalogo.regrasDesligadas.filter((registro) => !["1.01", "1.02"].includes(registro.leiaute)
  || !registro.regras.length || registro.regras.some((codigo) => !/^E\d{4}$/.test(codigo)) || !dataValida(registro.desde) || !fontes[registro.fonte]);
conferir("regra desligada com leiaute, códigos, data e fonte", desligadasInvalidas.length === 0, JSON.stringify(desligadasInvalidas));
const rotasDoNacional = new Set(ler("rotas-nacional").rotas.map((rota) => rota.id));
const rotasInexistentes = itens.flatMap((item) => item.rotas || []).filter((rota) => !rotasDoNacional.has(rota));
conferir("rotas citadas existem no catálogo do Nacional", rotasInexistentes.length === 0, rotasInexistentes.join(", "));
const TABELAS_COM_SITUACAO = ["indOp", "atividadesSN", "cClassTrib"];
const tabelasCitadas = itens.flatMap((item) => item.tabelas || []);
conferir("tabelas do IBS e da CBS ligadas a um item, com observação para a tela", TABELAS_COM_SITUACAO.every((tabela) => tabelasCitadas.includes(tabela))
  && tabelasCitadas.every((tabela) => TABELAS_COM_SITUACAO.includes(tabela)) && itens.every((item) => !item.tabelas || item.observacao), tabelasCitadas.join(", "));

console.log(falhas === 0 ? "\nTodos os testes passaram." : `\n${falhas} teste(s) falharam.`);
process.exit(falhas === 0 ? 0 : 1);
