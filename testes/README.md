# Testes

Suítes automatizadas do Painel Técnico NFS-e: cerca de 1.700 verificações em 19
suítes Node, mais o teste das ferramentas do de-para, a conferência dos dados
contra as planilhas dos anexos e a verificação de CSP num navegador real.

## Comandos

```bash
cd testes
npm install                 # uma vez; também liga o gancho pre-push
npm test                    # todas as suítes
npm run test:detalhes       # cada verificação, uma por linha
npm run verificar:csp       # CSP, SRI e cifra dos perfis num Chrome ou Edge real (fora do npm test)
```

```bash
python testes/teste_fontes.py      # na raiz; exige Python 3.10+ e openpyxl
python testes/teste_gerador.py     # na raiz; ferramentas do de-para com fixtures sintéticas; exige Node
python testes/conferir_fixtures.py --insumos <pasta dos insumos internos>   # só para quem tem os insumos
```

`teste_gerador.py` cobre a leitura da documentação da API, a sondagem das
props, a conferência de notas (com a lib e sem ela, de pasta ou zip, com JSON
copiado do Mongo e XML da NFS-e), a leitura do getRps, o script e o mapeamento
do componente, as regras de decisão, a montagem do lado do PlugNotas nos
leiautes 1.01 e 1.02, a leitura dos XSD e das planilhas, as tabelas do IBS e da
CBS e a atualização das fontes. Usa só as fixtures de `fixtures/gerador/`, escritas do
zero: props mínimas, duas especificações reduzidas, um getRps, um script Pascal
inventado, um mapeamento e um par de nota fictício. `conferir_fixtures.py` prova isso: falha se alguma linha
significativa das fixtures aparecer nos insumos (inclusive dentro dos zips) ou
se algum valor das notas reais aparecer nelas, e mostra só o arquivo e a linha
da fixture.

O `npm install` liga o gancho `.githooks/pre-push` pelo script `prepare`
(`git config core.hooksPath .githooks`): o `git push` roda o `npm test` antes
de enviar. Quem instalar com `--ignore-scripts` liga à mão, na raiz do
repositório, com `git config core.hooksPath .githooks`. Fora do pipeline,
`teste-padroes.mjs` falha se o gancho estiver desligado.

> [!NOTE]
> O deploy da Vercel não roda os testes, e todo commit no `main` vai ao ar.
> O `npm test` verde antes de cada commit é obrigatório. O GitHub Actions
> (`.github/workflows/verificacao.yml`) repete o `npm test`, o `npm audit` e os
> testes Python a cada push, mas o deploy só espera por ele com as Deployment
> Checks da Vercel ligadas (`docs/governanca/operacao.md`).

## Suítes

| Suíte | O que cobre |
|---|---|
| `teste.mjs` | De-para, IBS e CBS, validador ponta a ponta, contrato das rotas e conferência genérica de todo o catálogo (tipos de entrada, resultado e campo, destinos, variantes e confirmação das sensíveis) |
| `teste-situacao.mjs` | Catálogo da NT 009 (`definicoes/situacao-nt009.json`): os 20 itens, fontes com endereço e data, datas coerentes com a situação e com o release, tags, regras, rotas e mudanças de lugar. Confere também a explicação e as fontes de cada coluna da relação IBS e CBS (`js/colunas-ibscbs.js`) |
| `teste-analise.mjs` | Cada conferência de `js/analise/` chamada direto, com um caso que dispara e uma nota limpa |
| `teste-regras.mjs` | Regras declarativas de `definicoes/regras-validacao.json`: condições, tipos e citação do Anexo I; em toda regra publicada, código e texto oficial conferidos em cada leiaute e um JSON fictício que a dispara e outro que não. Regra nova sem o par de JSON falha aqui. O mesmo vale para o código do Anexo I citado nos módulos de `js/analise/` |
| `teste-cenarios.mjs` | Nove notas fictícias completas (`fixtures/validador/`), da leitura do JSON ao resultado do validador: sem `versaoEsquema`, RTC007, RTC009 básico, locação 99.03, condomínio 99.05, comércio exterior, `ajusteBC`, CST 400 e campo ainda não liberado. Confere a lista inteira de achados de cada nota e de variações dela, e cada campo que a NT 009 substituiu, com o substituto |
| `teste-fluxo.mjs` | Cliente HTTP e tentativas do Resolve: resolve, Retry-After, cancelamento e pool, inclusive tarefa que lança ou rejeita (`aoFalhar`, sem rejeição solta); caracterização de `executarResolve` e `consultarEventos` com relógio simulado (sequência exata de pedidos, pausas, redução de ritmo e log em 11 roteiros: 429, 503, falha de rede, resolve em andamento até 12 verificações, em processamento nos eventos e cancelamento no meio da pausa); registro da sessão sem DOM (histórico entregue a quem assina, formato do texto e limpeza) e máscara de CPF e e-mail nas mensagens da API que vão para o log. Roda sem `document` |
| `teste-resolve.mjs` | Regras e orquestração do lote do Resolve (`executarLoteResolve`) com a API simulada, inclusive o cancelamento e a exceção num item (desfecho Erro, uma vez só, também na consulta de eventos e na espera do Nacional e no fechamento das abertas ao cancelar). Roda sem `document` |
| `teste-componentes.mjs` | Cartão, interruptor, popup, máscaras dos campos e o motor das telas de rota, inclusive o item que lança depois de gravado no Retorno (gravado uma vez só); lote de conjunto em partes de até `limitePorRequisicao` (ordem, progresso, cancelamento, falha numa parte e 150 ms entre partes da rota sensível) |
| `teste-popup.mjs` | Popup de todas as tags dos dois leiautes: ordem dos grupos, uma rejeição fechada por regra, com código e resumo que a distingue das outras, texto inteiro ao abrir, inconsistências e fontes de apoio recolhidas. Com o código na busca, a rejeição dele em primeiro e aberta, uma a uma, com o popup rolado até ela. Também abrir outro popup depois de rolar o primeiro (começa no início), abrir uma rejeição (fixa o popup), copiar tudo ou uma rejeição só, foco pelo teclado e posição na janela: nunca cobre o ícone, não sai da tela nem se move sozinho, com as medidas simuladas |
| `teste-proxy.mjs` | Controle de acesso, dicas de erro, log e saúde das funções de `api/` |
| `teste-interface.mjs` | A aplicação montada no jsdom, tela a tela; confirmação que espera a anterior ser respondida e abre com o foco em Cancelar quando pedido; painel de logs com o que foi registrado antes da abertura, cor por nível e contadores |
| `teste-execucao.mjs` | Execução das rotas no jsdom: lotes, Nacional pelo repasse, com a nota procurada no ambiente 2 só quando o 1 responde 404 ou quando o identificador tem letras, certificado, máscaras e exceção inesperada que não trava a tela de rota (item a item e de conjunto) nem a do Resolve, inclusive quando o lote lança antes de encerrar; ciclo de vida com chamadas pendentes: sair pelo menu ou pelo `hashchange` com execução em andamento (confirmação, recusa com o hash restaurado, cancelamento sem chamada nova e alerta no log, também no Resolve), navegação ignorada com a confirmação de saída ou outra confirmação aberta (sem substituí-la), confirmação de rota sensível ou do Resolve respondida depois de sair da tela sem chamada, sem pergunta quando não há execução, variantes, toggle e ambiente do Nacional travados durante o lote e URLs de um lote do Nacional com o ambiente trocado no meio; interrupção com 120 IDs (confirmação com o número de requisições, três POSTs, um bloco de Retorno por parte, cópia e partes não enviadas ao cancelar) |
| `teste-atualizacao.mjs` | Leitura e conferência das definições |
| `teste-certificado.mjs` | Leitura do A1 e conexão TLS com certificado de cliente |
| `teste-perfis.mjs` | Cifra dos perfis de API Key (`js/perfis.js` e `js/chave-dos-perfis.js`), sem `document`: formato gravado sem texto em claro, IV de 12 bytes novo em cada campo e a cada gravação, integridade (cifra alterada, trocada entre perfis ou entre campos, outra chave), cifra conferida antes de gravar, leitura do que está gravado (vazio, lista de versão anterior, lista pendente ao lado dos perfis cifrados e conteúdo ilegível), junção da lista antiga com a troca de API Key só quando confirmada, limites de um perfil novo e a chave que cifra: AES-GCM de 256 bits, não exportável, uma só mesmo com duas abas criando ao mesmo tempo, gravada com durabilidade `strict`, conexão fechada, valor inesperado tratado como ausente, banco apagado inteiro e falha do navegador tratada como chave indisponível. Usa o IndexedDB simulado de `indexeddb-falso.mjs` |
| `teste-seguranca.mjs` | Garantias de segurança (abaixo) |
| `teste-historico.mjs` | Varredura de todas as versões de todos os arquivos do histórico do Git, em todos os branches: nenhum arquivo de chave e nenhum dado sensível novo, além das 11 versões antigas registradas em `HISTORICO_CONHECIDO` até o expurgo (`docs/governanca/dados-e-lgpd.md`). Varre também as mensagens de commit, aceitando só hashes de commits do histórico e os trailers do Claude Code. Confere o plano da ferramenta de expurgo: cada valor acusado entra nas substituições, modo `--sensitive-data-removal` sem `--force`, clone espelho novo em pasta temporária, nenhum push executado e relatório para o suporte do GitHub. A leitura do histórico fica em `historico.mjs`, que a ferramenta também usa. Falha em clone raso |
| `teste-padroes.mjs` | Sem comentários em `js/`, `api/`, CSS, Python e pipelines; fronteiras: tela não importa tela (só o motor de rotas) e núcleo sem DOM nem armazenamento do navegador; gancho `pre-push` ligado fora do pipeline; pipelines do GitHub e do GitLab com actions fixadas por SHA, permissão só de leitura, histórico completo, `npm ci --ignore-scripts`, `npm test`, `npm audit`, testes Python e a versão do Node igual à do `package.json`; versão do painel igual no `package.json`, no selo do README, na ficha de governança, no histórico e na capa do manual |
| `teste-desempenho.mjs` | Orçamentos de desempenho (abaixo) e a tela de IBS e CBS sem os módulos do de-para |

O `executar.mjs` roda as suítes com a raiz do repositório como pasta de
trabalho, define a variável `NODE_EXTRA_CA_CERTS` usada no teste de
certificado e reprova a suíte que passar de 180 s sem terminar.

### Segurança

`teste-seguranca.mjs` reúne as garantias de segurança:

- varredura de sinks proibidos no DOM (`innerHTML`, `eval` e afins);
- integridade do forge vendorizado;
- destino da API Key: só a API PlugNotas;
- cabeçalhos do `vercel.json`, com a CSP conferida contra a página, os estilos
  e as imagens;
- entrada e saída do repasse, com o Nacional simulado e sem rede;
- certificado A1 sem vestígio em armazenamentos, cookie, logs, DOM, campos,
  área de transferência e arquivos exportados;
- perfis de API Key só cifrados no `localStorage`, sem senha: salvar,
  escolher, remover e apagar, a chave que cifra só no IndexedDB e não
  exportável, perfis de versão anterior cifrados na abertura, sem pergunta,
  aba da versão anterior gravando sem cifra, outra API Key gravada sem cifra
  para o mesmo apelido (trocada só com confirmação, com o foco em Cancelar),
  limites de tamanho, mudança feita por outra aba durante a cifra ou a
  pergunta, chave do perfil ativo trocada em outra aba, operações seguidas na
  fila, perfis ilegíveis (formato alterado ou chave apagada), IndexedDB
  indisponível e a chave do perfil fora do armazenamento da aba e dos logs;
- varredura de dados sensíveis (IDs do Mongo, UUIDs, chaves de acesso,
  inclusive a da NFS-e com letras, tokens, CNPJs, CPFs e e-mails) em tudo o que o Git versiona;
- CSV exportado sem fórmula executável;
- mensagem de erro da API só entra no log da sessão pela máscara de CPF e e-mail;
- limites do assistente de IA em `.claude/settings.json`: nenhuma regra
  `allow`, listas `deny` e `ask` iguais à lista aprovada, artifacts e
  conectores negados, leitura negada de certificados, chaves e insumos
  internos, e 25 comandos de exemplo no Bash e no PowerShell
  (push no `main`, push forçado e deploy pela CLI negados; todo push pergunta).

Os padrões e a lista de permitidos da varredura ficam em `sigilo.mjs`. **Cada
valor permitido precisa ter fonte pública.**

### Desempenho

| Orçamento | Limite |
|---|---|
| JS da abertura, com gzip | 49 KB |
| Filtro do de-para | 50 ms |
| Busca do IBS e da CBS | 20 ms |
| `analisarEmissao` | 50 ms |

## Verificação no navegador

`npm run verificar:csp` abre o Chrome ou o Edge em modo headless, serve o site
com os cabeçalhos do `vercel.json`, percorre todas as telas, carrega o forge
pelo fluxo real do certificado, salva, recarrega, migra e apaga perfis com o
Web Crypto e o IndexedDB do navegador e falha se houver violação de CSP, se o
SRI barrar o forge, se a chave que cifra puder ser exportada, se o perfil não
voltar depois de recarregar ou se um Enter por inércia trocar a API Key de um
perfil pela gravada sem cifra.

- Exige internet: o repasse é simulado, mas a consulta de teste vai à API
  PlugNotas com uma chave fictícia e volta 401.
- Outro navegador: `node verificar-csp.mjs <caminho do executável>`.
- Em Linux como root, o Chromium só abre com `--no-sandbox`: passe um script
  que chame o navegador com essa opção.

## Certificados de teste

`certificados/` recebe certificados autoassinados, válidos por 10 anos, que
`gerar-certificados.mjs` cria quando faltam. O `npm test` e o `verificar:csp`
chamam o gerador; para rodar uma suíte sozinha pela primeira vez, use
`node gerar-certificados.mjs`.

- A pasta fica **fora do Git**: o padrão técnico proíbe chave privada e
  certificado versionados.
- Não são ICP-Brasil e não servem para nenhuma consulta real.
- O `cliente-legado.pfx` usa RC2-40 nos certificados e 3DES na chave, o mesmo
  formato de muitos A1, para garantir que a leitura no navegador funciona onde
  o Node recusa.

## Boas práticas

- **Esperas:** prefira o relógio simulado do `node:test` (`mock.timers`) para
  esperas longas da aplicação e o `aguardarAte(condicao)` das suítes de
  interface e execução para esperar uma tela ou uma chamada. No cartão da
  credencial, que enfileira as operações com os perfis, espere o fim da
  operação (`ateRedesenharOuPerguntar` em `teste-seguranca.mjs`), não um
  valor que muda no meio dela. Espera fixa só
  para debounce de digitação e para conferir que algo não aconteceu.
- **Defeitos:** todo defeito corrigido ganha um teste que falha no código
  antigo.
- **Nota de exemplo nova:** entra em `fixtures/validador/` só com campos da
  documentação da API e ganha um cenário em `teste-cenarios.mjs`; a suíte falha
  se faltar um dos dois.
- **Dados:** só valores fictícios ou públicos. A varredura de sigilo cobre os
  próprios testes.
