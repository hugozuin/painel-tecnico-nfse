const historicoLogs = [];
const ouvintes = [];
const EMAIL_NO_TEXTO = /(^|[^\p{L}\p{N}._%+-])([\p{L}\p{N}._%+-])[\p{L}\p{N}._%+-]*@([\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+)/gu;
const CPF_PONTUADO = /(^|\D)\d{3}\.(\d{3})\.(\d{3})-?\d{2}(?!\d)/g;
const CPF_SEM_PONTOS = /(^|[^\p{L}\p{N}]|cpf)\d{3}(\d{3})(\d{3})-?\d{2}(?![\p{L}\p{N}])/giu;
const mascararCpf = (cpf, antes, meio, fim) => `${antes}***.${meio}.${fim}-**`;

export function mascararDadosPessoais(texto) {
  return String(texto)
    .replace(EMAIL_NO_TEXTO, (email, antes, inicial, dominio) => `${antes}${inicial}***@${dominio}`)
    .replace(CPF_PONTUADO, mascararCpf)
    .replace(CPF_SEM_PONTOS, mascararCpf);
}

export function registrarLog(mensagem, nivel = "info") {
  const registro = { horario: new Date().toLocaleTimeString("pt-BR"), mensagem, nivel };
  historicoLogs.push(registro);
  ouvintes.forEach((ouvinte) => ouvinte.aoRegistrar?.(registro, historicoLogs.length));
}

export function limparLogs() {
  historicoLogs.length = 0;
  ouvintes.forEach((ouvinte) => ouvinte.aoLimpar?.());
}

export function textoDosLogs() {
  return historicoLogs.map(({ horario, mensagem }) => `[${horario}] ${mensagem}`).join("\n");
}

export function ouvirLogs(ouvinte) {
  ouvintes.push(ouvinte);
  historicoLogs.forEach((registro, indice) => ouvinte.aoRegistrar?.(registro, indice + 1));
}
