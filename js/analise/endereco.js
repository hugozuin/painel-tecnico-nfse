import { preenchido, resolverCaminho } from "./caminhos.js";
import { comparavel } from "./condicoes.js";

const BRASIL = ["BR", "1058"];
const CIDADE_NO_EXTERIOR = "9999999";

export const doBrasil = (codigoPais) => preenchido(codigoPais) && BRASIL.includes(comparavel(codigoPais));

export const cidadeNoExterior = (codigo) => preenchido(codigo) && comparavel(codigo) === CIDADE_NO_EXTERIOR;

export function noExterior(endereco) {
  const codigoPais = endereco?.codigoPais;
  return (preenchido(codigoPais) && !doBrasil(codigoPais)) || cidadeNoExterior(endereco?.codigoCidade);
}

export function campoNoExterior(nota, caminho) {
  const [, grupo] = caminho.match(/^(.*\bendereco)\.[^.]+$/) || [];
  return Boolean(grupo) && noExterior(resolverCaminho(nota, grupo)[0]?.valor);
}
