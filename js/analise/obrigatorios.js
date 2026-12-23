import { achado } from "./achado.js";
import { grupoInformado, informado, resolverCaminho } from "./caminhos.js";
import { chavesDoJson, fonteDaDocumentacao } from "./contexto.js";

export function analisarObrigatorios(nota, contexto, registrar) {
  const aceito = ({ naoAceito, soComRtc009, recusadoComRtc009 }) => !naoAceito && !(contexto.comRtc009 ? recusadoComRtc009 : soComRtc009);
  Object.values(contexto.documentacao.grupos).filter((marcas) => marcas.obrigatorios && aceito(marcas))
    .flatMap(({ obrigatorios }) => obrigatorios).forEach((exigido) => cobrar(nota, exigido, contexto, registrar));
}

function cobrar(nota, exigido, contexto, registrar) {
  const fimDoGrupo = exigido.lastIndexOf(".");
  const [grupo, campo] = [exigido.slice(0, fimDoGrupo), exigido.slice(fimDoGrupo + 1)];
  const nomeDoGrupo = grupo.replace(/\[\]$/, "").split(".").pop();
  resolverCaminho(nota, grupo).filter(({ valor }) => grupoInformado(valor) && !informado(valor[campo])).forEach(({ caminho }) => registrar(achado(
    "erro", "Campo obrigatório do grupo ausente", `${caminho}.${campo}`,
    `A documentação da API exige ${campo} quando o grupo ${nomeDoGrupo} é informado.`, fonteDaDocumentacao(contexto), chavesDoJson(contexto, exigido)
  )));
}
