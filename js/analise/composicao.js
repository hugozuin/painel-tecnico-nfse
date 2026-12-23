import { grupoInformado, resolverCaminho } from "./caminhos.js";
import { codigoCompleto, comparavel } from "./condicoes.js";
import { apontarRegra, fonteDaDocumentacao, RAIZ_DA_DPS } from "./contexto.js";
import { diferencaEmCentavos, numeroInformado, somar } from "./valores.js";

const TOLERANCIA_EM_CENTAVOS = 1;

const proporcional = (campo, seFaltar) => ({
  conta: `percentualCopropriedade x ${campo}`,
  calcular: (locacao) => numeroInformado(locacao.percentualCopropriedade) * numeroInformado(locacao[campo], seFaltar) / 100
});

const descontosDoTipo = (tipo) => ({
  conta: `A soma dos descontos do tipo ${tipo}`,
  calcular: ({ descontos = [] }) => somar([descontos].flat().filter((desconto) => comparavel(desconto?.tipoDesconto) === tipo).map(({ valorDesconto }) => valorDesconto))
});

const LOCACAO = { subitem: "9903", grupo: "ibscbs.imovel.locacao" };
const CONDOMINIO = { subitem: "9905", grupo: "ibscbs.condominio" };
const SERVICO = { campo: "servico", tag: "vServPrest/vServ" };
const INCONDICIONADO = { campo: "descontoIncondicionado", tag: "vDescCondIncond/vDescIncond", seFaltar: 0 };
const CONDICIONADO = { campo: "descontoCondicionado", tag: "vDescCondIncond/vDescCond", seFaltar: 0 };

const COMPOSICOES = [
  { ...LOCACAO, ...SERVICO, codigo: "E0433", titulo: "Valor do serviço diferente da copropriedade", ...proporcional("valorTotalOperacao") },
  { ...LOCACAO, ...INCONDICIONADO, codigo: "E0434", titulo: "Desconto incondicionado diferente da copropriedade", ...proporcional("valorDescontoIncondicionadoTotal", 0) },
  { ...LOCACAO, ...CONDICIONADO, codigo: "E0443", titulo: "Desconto condicionado diferente da copropriedade", ...proporcional("valorDescontoCondicionadoTotal", 0) },
  {
    ...CONDOMINIO, ...SERVICO, codigo: "E0438", titulo: "Valor do serviço diferente da soma das cobranças",
    conta: "A soma de valorCobranca", calcular: ({ cobrancas = [] }) => somar([cobrancas].flat().map((cobranca) => cobranca?.valorCobranca))
  },
  { ...CONDOMINIO, ...INCONDICIONADO, codigo: "E0456", titulo: "Desconto incondicionado diferente da soma do condomínio", ...descontosDoTipo("1") },
  { ...CONDOMINIO, ...CONDICIONADO, codigo: "E0457", titulo: "Desconto condicionado diferente da soma do condomínio", ...descontosDoTipo("2") }
];

export function analisarComposicao(servico, caminhoServico, contexto, registrar) {
  const codigo = codigoCompleto(servico?.codigo ?? "");
  COMPOSICOES.filter(({ subitem }) => codigo.startsWith(subitem)).forEach((composicao) => {
    const grupo = resolverCaminho(servico, composicao.grupo)[0]?.valor;
    if (!grupoInformado(grupo)) return;
    const valor = numeroInformado(servico.valor?.[composicao.campo], composicao.seFaltar);
    const esperado = composicao.calcular(grupo);
    if (!(diferencaEmCentavos(valor, esperado) > TOLERANCIA_EM_CENTAVOS)) return;
    apontarRegra(contexto, registrar, {
      codigo: composicao.codigo, chave: `${RAIZ_DA_DPS}valores/${composicao.tag}`, severidade: "erro", titulo: composicao.titulo,
      campo: `${caminhoServico}.valor.${composicao.campo}`,
      complemento: `${composicao.conta} dá ${esperado.toFixed(2)}, e valor.${composicao.campo} tem ${valor.toFixed(2)}. A API não calcula esse valor.`,
      fonte: fonteDaDocumentacao(contexto)
    });
  });
}
