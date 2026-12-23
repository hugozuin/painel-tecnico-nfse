# Dados e LGPD

Inventário exigido pela Política de Proteção e Uso de Dados (seções 4 a 6) e
pelo Padrão Técnico (seções 9 e 10). A classificação é uma proposta do
responsável técnico; quem atribui a classificação é o responsável de negócio.

## Classificação da informação

| Informação | Onde aparece | Classe proposta |
|---|---|---|
| API Key do PlugNotas | Campo da tela; localStorage do navegador (perfis salvos, cifrados com uma chave que o navegador guarda no IndexedDB); memória da aba (chave do perfil carregado); sessionStorage da aba (chave digitada sem perfil) | Restrita |
| Chave que cifra os perfis | IndexedDB do navegador, não exportável, separada dos perfis | Restrita |
| Chave privada e senha do A1 | Memória do navegador; chave e cadeia seguem ao repasse a cada consulta do Nacional | Restrita |
| Conteúdo das notas (tomador, CPF ou CNPJ, endereço, e-mail, valores) | Cartão Retorno, tabela do Resolve, arquivos baixados e CSV exportado; no log da sessão, só a mensagem de erro da API, com CPF e e-mail mascarados (`***.456.789-**`, `p***@dominio`) | Confidencial, com dados pessoais |
| IDs de nota, chaves de acesso, protocolos, CNPJs e CPFs digitados como item | Listas das telas, sessionStorage do Resolve, corpo das consultas do Nacional, log da sessão (no Resolve e na consulta de eventos, todos os IDs do lote; nas telas de rota, o item que falhou ou foi baixado) | Confidencial |
| CN do certificado (nome e CPF do titular) e nome declarado | Cartão do certificado na tela, com o CN completo; log da sessão e exportação do log, com o CPF do e-CPF mascarado (`***.456.789-**`) | Dado pessoal, Interna |
| Nomes de campo do TX2 no de-para | Site | Pública: o dicionário do arquivo de integração TX2 do padrão Nacional está na central de ajuda da TecnoSpeed (atendimento.tecnospeed.com.br, artigo 12263343956375) |
| Nomes de arquivo e números de linha da lib e do script do PlugNotas no de-para (`fontes`, `origens[].linha`, `apoio`) e nos textos de fonte do validador | Site | Interna, a confirmar: não há fonte pública e, sem o arquivo, a linha não revela código. Publicados por decisão do Hugo de 29/09/2026 (`CLAUDE.md`, seção 8) e acessíveis sem login sob a exceção E1 |
| Leitura dos insumos internos: nomes de chave, de campo e de arquivo, números de linha e tabelas de valores, sem trecho de código (`ferramentas/leitura-dos-insumos.json`) | Repositório, fora do site | Interna, a confirmar |
| XSD, anexos e nota técnica do Nacional, tabela oficial de CST e cClassTrib, documentação da API do PlugNotas e o lado Nacional do de-para | Site e `fontes/nacional/` | Pública |

## Onde cada dado fica e por quanto tempo

| Lugar | O que guarda | Retenção |
|---|---|---|
| Servidor (função do repasse) | Nada. A chave e a cadeia do A1 existem só durante a conexão, que é fechada ao fim da consulta | Não há |
| Log do repasse (plataforma de hospedagem) | Método, status, domínio, rota sem identificadores, se levou certificado, código de erro, motivo da recusa e duração. Nunca corpo, URL com identificadores, chave ou certificado | Retenção da plataforma: 1 hora nos logs de função do plano Hobby, sem envio para fora |
| Logs de acesso da plataforma | Caminho de cada pedido às funções. A consulta ao Nacional vai sempre no corpo do POST e o caminho é só `/api/proxy`; o repasse recusa GET desde 14/12/2026, e um GET `?url=` feito fora da tela recebe 405 sem chamar o Nacional, mas a URL que a pessoa digitou ainda fica nesse log | Retenção da plataforma |
| sessionStorage da aba | API Key digitada sem perfil, apelido do perfil ativo e lista de IDs do Resolve | Até fechar a aba |
| localStorage do navegador | Perfis de API Key (apelido e chave), cifrados com AES-GCM (excecoes.md, E5). Preferências: tema, ambiente do Nacional, escolhas de tela, configuração do Resolve e nome declarado | Até o consultor apagar os perfis na tela ou limpar os dados do navegador |
| IndexedDB do navegador | Só a chave que cifra os perfis, não exportável | Até o consultor apagar os perfis na tela ou limpar os dados do navegador; o navegador pode descartá-la quando falta espaço em disco |
| Memória da aba | Log da sessão, certificado carregado, API Key do perfil carregado, resultados na tela | Até recarregar ou fechar |
| Computador do consultor | Arquivos que ele baixa (XML, PDF, CSV, log exportado) | Responsabilidade do consultor, pela política de dados |

Desde 29/09/2026, a pedido do Hugo, os perfis de API Key ficam no localStorage
para durar entre aberturas do site; até então ficavam só na aba (decisão da
rodada 1). A chave digitada sem perfil, o perfil ativo e a lista do Resolve
continuam só na aba: se uma versão anterior os gravou no localStorage, a
aplicação os move para a aba na abertura e os apaga do navegador. O aviso do
cartão da credencial orienta a não salvar perfis em computador compartilhado.

Pela decisão do Hugo de 21/12/2026, os perfis ficam cifrados automaticamente,
sem senha: o navegador cria a chave que os cifra, que não pode ser exportada,
e a guarda no IndexedDB, separada dos perfis. Perfis gravados sem cifra por
versão anterior, na chave antiga, são cifrados ao abrir a tela ou na próxima
operação com os perfis, e a lista sem cifra é apagada. Se um deles tiver o
apelido de um perfil já cifrado com outra API Key, o painel pergunta antes de
trocar; recusada a troca, a chave cifrada continua e a outra é apagada. A
chave de um perfil carregado fica só na memória da aba. Quem usa o mesmo
navegador consegue usar os perfis: parâmetros e riscos residuais em
excecoes.md, E5.

## Dados pessoais

- **Titulares:** tomadores de serviço das notas consultadas, destinatários de
  e-mail informados na tela e o próprio consultor (nome declarado e CN do
  certificado).
- **Finalidade:** suporte técnico às notas fiscais emitidas pelos clientes do
  PlugNotas.
- **Base legal:** a confirmar com o responsável de negócio e o Encarregado.
  Proposta: execução do contrato de prestação de serviço com o cliente do
  PlugNotas (LGPD, art. 7º, V).
- **Minimização:** a aplicação não coleta dados por conta própria. Mostra o
  que a API PlugNotas e o Nacional devolvem para a consulta feita pelo
  consultor e não grava nada no servidor.
- **Testes e exemplos:** só dados fictícios ou públicos. O `npm test` varre o
  repositório, o manual em PDF e todas as versões do histórico do Git
  (`teste-historico.mjs`) atrás de CNPJ, CPF, chave de acesso, token e e-mail
  fora da lista de permitidos.
- **Ambiente de teste:** não há ambiente separado. A prévia de um branch e o
  servidor local chamam a API PlugNotas de produção (origem fixa) e o
  Nacional, com a API Key e o certificado do consultor. A documentação pública
  da API (`api.json` 2.4.2, `servers`) traz o Sandbox
  (`https://api.sandbox.plugnotas.com.br`), com respostas simuladas para as
  mesmas rotas. Avaliado em 14/12/2026 e não implementado nesta rodada, que
  preserva o comportamento atual: exigiria liberar a origem no `connect-src`
  e na guarda da API Key, um seletor de ambiente travado durante o lote e um
  aviso de respostas simuladas. É o próximo passo recomendado para testar
  rotas sensíveis sem tocar contas reais, com decisão do Hugo e de Segurança
  da Informação.

## Histórico do Git

`testes/teste-historico.mjs` lê todas as versões de todos os arquivos, em
todos os branches, e falha com qualquer dado sensível ou arquivo de chave que
não esteja na lista abaixo. Onze versões antigas, de 23 a 26/09/2026, ficam
registradas como conhecidas até o expurgo:

| Versões | Conteúdo | Situação |
|---|---|---|
| 5 | Certificados, chave e PFX de teste em `testes/certificados/` (commits 6c89d7b a ee89fec) | Fictícios, gerados na máquina do responsável; hoje são gerados na execução, fora do Git |
| 1 | Dois IDs no formato do Mongo no exemplo do campo do Resolve (008cec0 a 9923e37) | Origem a confirmar |
| 1 | CNPJ em `testes/teste-certificado.mjs` | Sem fonte pública; origem a confirmar |
| 2 | CNPJ e dois e-mails em `testes/teste-execucao.mjs` | Sem fonte pública; origem a confirmar |
| 2 | CPF em `testes/teste.mjs` | Sem fonte registrada; origem a confirmar |

Se algum desses dados for real, o repositório guarda dado de cliente ou dado
pessoal sem necessidade (Dados, seção 6; Padrão, seção 9.6).

**Decisão (14/12/2026, delegada pelo Hugo):** expurgar as onze versões sem
esperar a confirmação da origem. Na dúvida vale a classificação mais
restritiva (Dados, seção 4), e o guia do GitHub para remover dado sensível
recomenda reescrever o histórico quando o dado não pode ser revogado, como
dado pessoal ou de cliente. Os certificados de teste são fictícios e, sozinhos,
não exigiriam reescrita; saem na mesma passada.

`ferramentas/expurgar_historico.mjs` prepara o expurgo e não publica nada:

- faz um clone espelho novo numa pasta temporária;
- acha os valores com a mesma varredura do `teste-historico.mjs`, nos arquivos
  e nas mensagens de commit, sem mostrá-los;
- grava as substituições num arquivo temporário fora do repositório, apagado
  no fim;
- roda o `git filter-repo` no modo `--sensitive-data-removal`, que tira a
  pasta `testes/certificados/` de todas as versões e troca cada valor por
  `VALOR_REMOVIDO`;
- confere que nada sobrou, que nenhum branch ou tag sumiu e que a versão atual
  dos branches sem dado acusado ficou igual;
- mostra o comando de publicação e os dados do chamado ao suporte.

Ensaio em 14/12/2026, contra uma cópia local: 98 commits antes e depois, 6
valores trocados, pasta removida e conferências ok.

Roteiro, feito pelo Hugo (o agente de IA não reescreve o histórico do
repositório e tem o push forçado negado):

1. Mesclar ou fechar os pull requests abertos e parar pushes e sessões na
   nuvem até o fim.
2. Instalar o filter-repo, que exige git 2.24 ou superior:
   `python -m pip install git-filter-repo==2.47.0`. Depois rodar
   `node ferramentas/expurgar_historico.mjs <endereço do repositório no GitHub>`.
3. Publicar com o comando que a ferramenta mostra
   (`git -C <espelho> push --force --mirror origin`). Repetir até só falharem
   as `refs/pull/*`, que o GitHub não deixa reescrever. A árvore atual do
   `main` não muda, então o deploy automático publica o mesmo site.
4. Se pull requests ou o cache do GitHub ainda mostrarem as versões antigas,
   abrir chamado no suporte do GitHub. Informar dono e nome do repositório, o
   número de pull requests afetados, os primeiros commits alterados (a
   ferramenta mostra os dois) e o tipo do dado, sem os valores.
5. Apagar e clonar de novo todo clone, nas máquinas e nas sessões na nuvem.
   Branch criado sobre o histórico antigo é refeito com rebase, nunca com
   merge. Clones e forks de terceiros não são alcançados.
6. Na Vercel, apagar os deployments de 23 a 25/09/2026, que publicaram o
   `js/telas/resolve.js` com os dois IDs. A pasta `testes/` já ficava fora da
   publicação pelo `.vercelignore` desde que os testes entraram no Git.
7. No clone novo, tirar as entradas de `HISTORICO_CONHECIDO`, trocar por datas
   as referências a commits desta seção (os hashes mudam), rodar o `npm test`
   e registrar aqui a data do expurgo.

## Descarte

Não há base de dados. Na descontinuação: apagar o projeto da hospedagem e os
logs da plataforma, arquivar o repositório e revogar tokens de deploy. O que
fica no navegador de cada consultor some ao fechar a aba (chave digitada e
lista do Resolve), ao apagar os perfis na tela ou ao limpar os dados do site
(perfis, a chave que os cifra e preferências).
