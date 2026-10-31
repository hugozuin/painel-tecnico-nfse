const historicoLogs = [];
const ouvintes = [];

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
