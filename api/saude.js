export const VERSAO = "4.4.0";

const CABECALHOS_DA_SAUDE = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'; sandbox",
  "Cross-Origin-Resource-Policy": "same-origin"
};

export default function responderSaude(requisicao, resposta) {
  Object.entries(CABECALHOS_DA_SAUDE).forEach(([nome, valor]) => resposta.setHeader(nome, valor));
  if (requisicao.method !== "GET" && requisicao.method !== "HEAD") {
    resposta.setHeader("Allow", "GET, HEAD");
    return resposta.status(405).json({ erro: "Este endpoint aceita GET ou HEAD" });
  }
  return resposta.status(200).json({ situacao: "ok", versao: VERSAO });
}
