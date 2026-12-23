import { informado, preenchido, resolverCaminho } from "./caminhos.js";
import { comparavel } from "./condicoes.js";
import { apontarRegra, RAIZ_DA_DPS, regraDoAnexo } from "./contexto.js";
import { diferencaEmCentavos, somar } from "./valores.js";

const COBRANCA = `${RAIZ_DA_DPS}IBSCBS/condominios/gCobranca/`;
const DETALHE = { codigo: "E0982", chave: `${COBRANCA}gDetCobranca/tpDetCobranca` };
const OUTRA_COBRANCA = "99";

export function analisarCondominio(servico, caminhoServico, contexto, registrar) {
  const cobrancas = resolverCaminho(servico, "ibscbs.condominio.cobrancas[]").filter(({ valor }) => informado(valor))
    .map(({ valor, caminho }) => ({
      ...valor, caminho: `${caminhoServico}.${caminho}`, tipo: preenchido(valor.tipoCobranca) ? comparavel(valor.tipoCobranca) : "",
      detalhes: resolverCaminho(valor, "detalhes[]").filter((detalhe) => informado(detalhe.valor))
    }));
  conferirRepetidas(cobrancas, contexto, registrar);
  cobrancas.forEach((cobranca) => {
    conferirSomaDosDetalhes(cobranca, contexto, registrar);
    conferirTiposDosDetalhes(cobranca, contexto, registrar);
  });
}

function conferirRepetidas(cobrancas, contexto, registrar) {
  cobrancas.filter(({ tipo }, posicao) => tipo && tipo !== OUTRA_COBRANCA && cobrancas.findIndex((outra) => outra.tipo === tipo) < posicao)
    .forEach(({ caminho, tipoCobranca }) => apontarRegra(contexto, registrar, {
      codigo: "E0977", chave: `${COBRANCA}tpCobranca`, severidade: "erro", titulo: "Tipo de cobrança repetido",
      campo: `${caminho}.tipoCobranca`, complemento: `Tipo repetido: ${tipoCobranca}.`
    }));
}

function conferirSomaDosDetalhes({ caminho, valorCobranca, detalhes }, contexto, registrar) {
  if (detalhes.length === 0 || !preenchido(valorCobranca)) return;
  const soma = somar(detalhes.map(({ valor }) => valor.valorDetalhe));
  if (!(diferencaEmCentavos(valorCobranca, soma) > 0)) return;
  apontarRegra(contexto, registrar, {
    codigo: "E0981", chave: `${COBRANCA}vCobranca`, severidade: "erro", titulo: "Cobrança diferente da soma dos detalhes",
    campo: `${caminho}.valorCobranca`, complemento: `A soma de valorDetalhe dá ${soma.toFixed(2)}, e valorCobranca tem ${Number(valorCobranca).toFixed(2)}.`
  });
}

export function detalhesPorCobranca(regra) {
  return new Map([...regra.matchAll(/tpCobranca = (\d+),? então tpDetCobranca (?:=|deve ser) \(?([\d, ou]+)/g)]
    .map(([, cobranca, detalhes]) => [comparavel(cobranca), detalhes.match(/\d+/g).map(comparavel)]));
}

function conferirTiposDosDetalhes({ caminho, tipo, detalhes }, contexto, registrar) {
  const oficial = regraDoAnexo(contexto, DETALHE.chave, DETALHE.codigo);
  const aceitos = oficial && detalhesPorCobranca(oficial.regra).get(tipo);
  if (!aceitos) return;
  detalhes.filter(({ valor }) => preenchido(valor.tipoDetalhe) && !aceitos.includes(comparavel(valor.tipoDetalhe)))
    .forEach((detalhe) => apontarRegra(contexto, registrar, {
      ...DETALHE, severidade: "erro", titulo: "Detalhe que não combina com o tipo da cobrança", campo: `${caminho}.${detalhe.caminho}.tipoDetalhe`,
      complemento: [
        `A cobrança do tipo ${tipo.padStart(2, "0")} aceita ${aceitos.map((codigo) => codigo.padStart(3, "0")).join(", ")}. Valor informado: ${detalhe.valor.tipoDetalhe}.`,
        tipo === OUTRA_COBRANCA && "A documentação da API fala em qualquer valor para o tipo 99, mas a regra é do Anexo I."
      ].filter(Boolean).join(" ")
    }));
}
