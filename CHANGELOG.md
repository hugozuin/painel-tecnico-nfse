# Histórico de versões

## 4.8.1 (dezembro de 2026): prazos do IBS e da CBS adiados

### Mudanças visíveis

- **Validador:** o aviso de nota sem o grupo `ibscbs` segue o Ato Conjunto
  RFB/CGIBS nº 27/2026, que passou de 01/01/2027 para 01/03/2027:
  - bens imateriais (99.02), locação (99.03 e 99.04) e condomínio (99.05);
  - optante do Simples Nacional fora do regime regular do IBS e da CBS.
- Os outros prazos não mudaram: o 99.01 segue em 01/01/2027.
- Na nota de optante, o aviso traz também a data de quem escolheu o regime
  regular, porque o JSON não diz qual é o caso.
- **Validador e relação IBS e CBS:** a tabela oficial de CST e cClassTrib passa
  à publicação de 01/12/2026, com nove códigos novos. Nenhum vale para a NFS-e.
- Fontes da NT 009 conferidas de novo em 29/12/2026, sem novidade na nota.

### Mudanças internas

- O passo a passo de `definicoes/README.md` inclui os atos publicados no site do
  Comitê Gestor do IBS, de onde saem os prazos.
- node-forge, que lê o certificado A1 no navegador, atualizado de 1.4.4 para
  1.6.0. Os avisos de segurança publicados até 29/12/2026 tratam de partes que o
  painel não usa (validação de certificados, TLS, HTTP, formulários e AES-GCM),
  mas reprovavam o `npm audit` do pipeline. A leitura do A1 não muda, nem em
  RC2-40, e o teste exige a 1.6.0 ou superior.

## 4.8.0 (dezembro de 2026): tipo de operação no validador

### Mudanças visíveis

- **Validador:** confere `tipoOperacao` e `referenciasNFSe`, do grupo `ibscbs`,
  pelas regras E0903 a E0906 do Anexo I. São quatro erros novos:
  - compra governamental sem o tipo de operação;
  - tipo de operação fora de compra governamental e dos serviços que o aceitam;
  - tipo 2 ou 3 sem as NFS-e referenciadas;
  - NFS-e referenciadas sem o tipo 2 ou 3.
- Os serviços mudam com o leiaute da nota. No 1.01, os subitens 10.05, 15.09,
  17.12 e 25.05 aceitam o campo e o exigem. No 1.02, só o 10.05 e o 17.12 o
  aceitam fora de compra governamental, e nenhum serviço o exige.

### Mudanças internas

- São sete entradas em `regras-validacao.json`, sem código novo. Os testes
  cobram a lista de serviços no texto oficial de cada leiaute.
- O manual não deixa mais título de seção sozinho no fim da página.

## 4.7.0 (dezembro de 2026): avisos recolhidos na relação IBS e CBS

### Mudanças visíveis

- **Relação IBS e CBS:** o aviso do Portal sobre o anexo VIII e a situação de cada
  tabela na NT 009 ficam recolhidos numa linha abaixo da busca, **Avisos sobre
  estas tabelas**, que abre com um clique.
- **Situação da NT 009:** a Release 4 (item 2.4, Simples Nacional) passa a ter
  previsão de 15/01/2027. O Portal a adiou em 24/12/2026, nos dois ambientes; o
  quadro dele traz 15/01/2026, data que já passou.
- Os itens 2.4 e 2.20 (tipo de operação) seguem a documentação nova da API: onde
  vai cada campo do Simples Nacional e quando informar `tipoOperacao` e
  `referenciasNFSe`.
- O de-para e o validador deixam de repetir a data de release escrita na
  documentação da API. A previsão vem só do cronograma do Portal.
- Fontes conferidas de novo em 28/12/2026, sem arquivo novo no Portal.

### Mudanças internas

- O gerador só toma `true` e `false` como valores de campo booleano, mesmo que a
  descrição cite também os códigos do XML.
- Teste novo: nenhuma previsão do catálogo é anterior à conferência.
- A capa do manual, que seguia em 4.3, passa a ler a versão do `package.json`. Um
  teste cobra a mesma versão nela, no README, na ficha de governança e aqui.

## 4.6.1 (dezembro de 2026): situação do Emissor Web na NT 009

### Mudanças visíveis

- **Situação da NT 009:** o Emissor Web do Nacional para 99.02 a 99.05 passa a "Em
  produção". O Portal o liberou em 23/12/2026, na produção e na produção restrita.
- Fontes conferidas de novo em 24/12/2026. A Release 4 segue em desenvolvimento,
  com previsão para o mesmo dia.

## 4.6.0 (dezembro de 2026): colunas explicadas na relação IBS e CBS

### Mudanças visíveis

- **Relação IBS e CBS:** o nome de cada coluna das tabelas ganha um ícone de
  informação, menor que o dos códigos, com o que a coluna significa e a fonte.
- O manual deixa de citar colunas que o anexo VIII 1.02.00 não traz mais.

### Mudanças internas

- O texto de cada coluna da relação IBS e CBS fica em `js/colunas-ibscbs.js`, sem
  DOM, com as fontes pelo id do catálogo da NT 009.
- Os testes deixam de fixar a situação dos itens da NT 009 ainda não liberados: a
  entrada de um release muda só fontes, catálogo e geração.
- Teste novo para o popup aberto depois de outro rolado até o fim.

## 4.5.0 (dezembro de 2026): popup das tags reorganizado

### Mudanças visíveis

- O popup de cada tag, no de-para e no validador, mostra primeiro o que mais
  importa: descrição, valores e geração (o que o PlugNotas grava) e rejeições.
  Depois vêm a situação na NT 009, a posição no outro leiaute, as diferenças
  entre XSD e Anexo I e as fontes.
- Cada rejeição começa fechada, com o código e um resumo de até duas linhas, e
  abre ao clicar no quadro ou na seta. Quando a mensagem é igual à de outra
  rejeição da tag, o resumo mostra a regra; quando só o começo se repete, ele
  pula para a parte que muda.
- Ao buscar um código de rejeição no de-para (ex.: `E0531`) e abrir a tag, a
  rejeição dele vem em primeiro e já aberta, com o popup rolado até ela. No
  1.02, vale também o código que ela tem no 1.01, quando mudou.
- **Copiar rejeição**, na rejeição aberta, leva só ela, com código, leiaute, tag,
  caminho e fonte, para colar no atendimento. Se a regra está só no Anexo VI, a
  situação dela vai junto.
- Notas explicativas longas, inconsistências e fontes de apoio também começam
  recolhidas. **Copiar** leva tudo, inclusive o que está fechado.
- O popup não cobre mais o ícone que o abriu, o que impedia clicar nele para
  fixar. Abrir uma rejeição também fixa o popup.
- Todo popup abre no início. Antes, com um popup rolado até o fim, o seguinte
  abria na mesma altura.
- Pelo teclado, Enter no ícone leva o foco para o conteúdo do popup, e Esc o
  devolve ao ícone.
- Correção no popup: "Em 1 notas" passa a "Em 1 nota conferida".
- **De-para do 1.02** conferido em 5 notas com RTC009, que confirmam 60 tags. O
  endereço da unidade imobiliária (`gUnidImob/end`) ganha campo do JSON, e em 1
  das 5 a descrição do serviço (`xDescServ`) saiu diferente do JSON, o que
  aparece como inconsistência.
- Correção no de-para: a tag `versao` da DPS apontava para o campo `versao` do
  JSON. Pela documentação, quem define o valor é a API, conforme o
  `versaoEsquema`, e é ele que aparece nos dois leiautes.

### Mudanças internas

- Suíte nova `teste-popup.mjs`, que abre o popup das 871 tags dos dois leiautes
  e confere ordem, rejeições, código buscado, cópia, teclado e posição na janela.
- A conferência de notas do gerador roda sem a lib, com a última leitura dela, e
  aceita zip, JSON copiado do Mongo e XML da NFS-e (`leitura_das_notas.py`).
- No gerador, valor curto ou zerado que coincide numa nota não acrescenta campo
  à tag que já tem ligação, e `infDPS/Id`, que junta vários campos, não é
  comparado com um só.

## 4.4.0 (dezembro de 2026): ambiente 2 da produção e parâmetros municipais

### Mudanças visíveis

- **NFSe por chave de acesso** e **DPS por identificador** passam a procurar a
  nota nos dois ambientes da produção do Nacional: começam pelo 1 e, se ele
  responder que ela não existe (404), seguem para o 2, onde fica a nota emitida
  com RTC009. Chave ou DPS com letras vai direto ao 2, porque o 1 só aceita
  números. Qualquer outra falha aparece como está. O Retorno e o texto copiado
  mostram o status e a URL de cada ambiente consultado.
- As duas aceitam o identificador como está no XML, com o prefixo `NFS` ou
  `DPS`, que sai antes do envio.
- A tela da DPS avisa que o Nacional só devolve a chave da nota para
  certificado do prestador, do tomador ou do intermediário.
- Tela nova **Serviços do município**: lista os serviços que o município
  parametrizou no Nacional em uma data, com código, descrição e alíquota.
- **Benefício municipal** passa a consultar pelo número do benefício (tag `nBM`)
  e pelo código IBGE do município. Antes pedia o CPF ou CNPJ, mas a API recebe o
  número.
- **De-para do Nacional:** mais 31 tags do leiaute 1.01 mostram os nomes usados
  no componente, e o popup diz em que data a lib e o componente foram lidos.
- Correção no de-para: o `cNaoNIF` do fornecedor, em `gReeRepRes`, apontava para
  o campo da dedução. Passa a apontar para o `fornecedor.naoNif` de
  `documentosReferenciados`.
- Correção no de-para: cinco tags do 1.01, quatro delas também no 1.02 (ex.:
  `docRef`), diziam que o PlugNotas as preenche com valor fixo, numeração ou
  cadastro da empresa. As fontes só mostram que o componente lê um campo sem
  ligação conhecida com o JSON, e é isso que o popup passa a dizer.

### Mudanças internas

- O repasse libera os caminhos por domínio: o `/v2` vale só na Sefin de
  produção, e o log mantém `v2` na rota.
- `ambientes` do `rotas-nacional.json` traz, por servidor, a lista de endereços
  a consultar, na ordem, e as telas recebem `contexto.bases(rota)` no lugar de
  `contexto.base`. No catálogo, são novos `entrada.removerPrefixo` e, no
  endereço, `recusaLetras`.
- No gerador, o nome que o script do componente só consulta deixa de virar origem
  da tag quando a nota já confirma a chave da lib em todas as notas.
- `leitura-dos-insumos.json` guarda a data da leitura do componente
  (`componenteLidoEm`), separada da data da leitura da lib.
- Os branches passam a seguir o padrão Conventional Branch, com nome que diz o que
  fazem.

## 4.3.0 (dezembro de 2026): adequação à Nota Técnica 009

### Mudanças visíveis

- A consulta **DANFSe em PDF** saiu do menu do Nacional. O Nacional desativou
  essa API do ADN em 03/08/2026, e a consulta não respondia mais em produção.
  O documento sai pela Consulta Pública, pelo Portal do Contribuinte ou pelo
  Painel Municipal. O repasse passa a recusar o caminho com 403.
- Tela nova **Situação da NT 009**, em Ferramentas: o que cada item da nota
  já permite na produção, na produção restrita e no PlugNotas, com datas,
  fontes e a data da última conferência.
- **Relação IBS e CBS** passa ao anexo VII 1.03.00, com 40 códigos de operação.
  Cada código diz o que mudou da 1.02.00, se está no Anexo C da documentação
  de produção e o que o Anexo I 1.02 prevê na troca da tabela. Uma lista
  recolhida traz todos os códigos, inclusive os quatro que só o Anexo C tem, e
  a tela mostra a situação, a vigência e as fontes com data.
- A correlação passa ao anexo VIII 1.02.00, com 209 itens. Saem as colunas de
  prestação onerosa e de adquirente no exterior, que a planilha não tem mais, e
  entra a atividade no Simples Nacional (`cAtvSN`), campo que o Nacional ainda
  não aceita. A tela e o achado "fora da correlação" repetem o aviso do Portal:
  o anexo é um trabalho inicial, sem regra de negócio baseada nele. A busca por
  `99.03` traz os cinco itens de locação.
- Pesquisa nova por CST e cClassTrib, com a tabela oficial da SVRS: diz quando
  `gIBSCBS` e `cIndOp` se aplicam (NT 009, item 2.16), quais códigos valem para
  a NFS-e, as reduções de alíquota e a vigência. O nome do cClassTrib passa a
  ser o oficial em todas as pesquisas.
- **De-para do Nacional** passa a ter os dois leiautes, 1.02 (NT 009) e 1.01, à
  escolha na tela, que lembra o último usado. Cada um traz as próprias tags,
  posições e regras, tiradas do XSD e do Anexo I. O popup diz onde a informação
  fica no outro leiaute e com qual campo do JSON ela é preenchida lá, marca as
  regras novas, as que mudaram e as desligadas, e lista as fontes com data. A
  busca também acha a tag pelo nome que ela tem no outro leiaute e, quando não
  acha nada, diz quantas tags o outro tem.
- Cada tag da NT 009 mostra a situação ("Em produção", "Só em produção restrita",
  "Ainda não disponível" ou "Não confirmado") com o item da nota, e a posição e a
  ocorrência que tem no outro leiaute. O popup traz as datas, a situação no
  PlugNotas e as fontes. O seletor ganha os filtros por situação e por mudança
  entre os leiautes: mudou de lugar ou de nome, mudou a ocorrência ou não existe
  no outro.
- O selo do lado do PlugNotas diz com qual `versaoEsquema` o preenchimento muda
  (RTC007 ou RTC009) e avisa quando a API ainda não aceita o campo. O popup
  repete o que a documentação da API marca em cada campo: ainda não aceito, já
  liberado, só com RTC009 ou recusado com RTC009, com o substituto.
- **Validador de JSON** passa a seguir o `versaoEsquema` de cada nota: leiaute 1.02
  com RTC009 e 1.01 com RTC007 ou sem o campo, com o XSD e o Anexo I do leiaute
  no lugar do anexo VI. O resultado diz o leiaute conferido e avisa quando o
  `versaoEsquema` não é um dos aceitos pela documentação. O achado ligado à
  NT 009 mostra a situação do item, com datas e fontes, e diz que vale só para
  nota emitida pelo Nacional.
- Com RTC009, o validador aponta como erro o campo que a API ainda não aceita
  (notas de ajuste, Simples Nacional e pagamentos vinculados) e o que a NT 009
  substituiu, citando o substituto (ex.: `numeroDeclaracaoImp` por
  `numeroDUIMP`). Sem RTC009, avisa que a API ignora o campo exclusivo da
  NT 009 e aponta como erro o `modoPrestacao` 5. A lista vem das marcas da
  documentação da API, sem nada digitado, e muda sozinha na próxima geração.
- O validador ganha 76 regras do XSD, do Anexo I e da documentação da API, com o
  código e o texto oficial de cada uma: condomínio (99.05), locação e imóvel
  (99.03), bens móveis (99.04.01), comércio exterior, evento e `ajusteBC`. Cada
  nota segue as regras do seu leiaute, inclusive onde a mesma regra mudou de
  texto entre o 1.01 e o 1.02. A regra que o Anexo I não diz onde é executada
  avisa isso no achado. Nos grupos da NT 009, cobra também os campos que a
  documentação da API exige.
- O validador refaz as contas que a API não faz. Na locação (99.03), o valor do
  serviço e os descontos pelo percentual de copropriedade. No condomínio (99.05),
  o valor pela soma das cobranças, os descontos por tipo e cada cobrança pela
  soma dos detalhes, além do tipo de cobrança repetido e do detalhe que não
  combina com o tipo.
- Com endereço no exterior, o validador cobra os campos que o leiaute e a
  documentação da API exigem, o NIF ou um motivo aceito para a falta dele, o país
  diferente do Brasil e o grupo `infExterior` na importação e na exportação. O
  tamanho de `cPais` deixa de ser conferido em endereço nacional, e a lista de UF,
  em endereço no exterior. O CPF ou CNPJ do prestador deixa de ser obrigatório na
  nota emitida pelo tomador ou pelo intermediário, que o leiaute 1.01 ainda não
  aceita (E9996).
- O validador usa a tabela de conversão da lib para conferir as regras que
  dependem do código gravado no XML: ajuste da base do ISSQN em operação não
  tributável (E0435) ou com regime especial (E0445), ajuste de importação ou
  exportação fora dessas operações (E0500) e serviço do item 99 sem a não
  incidência do ISSQN (E0532).
- No grupo `ibscbs`, o validador usa as tabelas oficiais de cada leiaute: o indOp
  segue o Anexo C no 1.01 e o anexo VII 1.03.00 no 1.02 (E0901), e o cClassTrib
  precisa valer para a NFS-e (E0958) e ser do mesmo CST (E0959). Com RTC009, diz o
  que a nota não pode ter quando o CST não tem tributação do IBS e da CBS (E0859 e
  E0961) e cobra o indOp nos demais (E0860). A falta de CST, cClassTrib e, no
  1.01, indOp é cobrada mesmo sem `valores.tributacao`.
- Correção no validador: o destinatário do IBS e da CBS aparecia como sem
  identificação quando trazia só o `indicador` 0, que diz que ele é o próprio
  tomador, ou quando era identificado por `naoNif`.
- O aviso "JSON sem o grupo ibscbs" passa a seguir a competência da nota e os
  prazos do Ato Conjunto RFB/CGIBS nº 4/2026, alterado pelo nº 7/2026: por
  subitem, para optante do Simples Nacional e para plataforma digital. Antes do
  prazo, é só informação. Com RTC009, cita a regra E0855 e diz que ela diverge da
  orientação do Portal de 07/08/2026, que não previa rejeição até 31/12/2026.
- Correção no validador: "Exigibilidade suspensa sem número de processo" e
  "Tributação imune sem tipo de imunidade" apareciam mesmo com
  `processoSuspensao` e `tipoImunidade` informados.
- No validador, código, valor e descrição passam a ser cobrados em cada serviço,
  não só quando faltam em todos. CEP e cidade do prestador e do tomador deixam
  de seguir o formato nacional quando o endereço é no exterior, e `naoNif` conta
  como identificação do tomador. O aviso "Número enviado como texto" sai dos
  campos que a documentação da API traz como texto, como `cst` e `cct`.
- O validador ganha o seletor **Ambiente da empresa no PlugNotas**, com Produção
  ou Homologação. Na homologação, a nota sem RTC009 vira erro, porque a Sefin a
  rejeita com E1235.
- Os achados de retenção deixam de dizer "se a conta usa o esquema RTC007". Com
  RTC007 ou RTC009, dizem a soma que a API envia em `vRetCSLL` e o
  `tpRetPisCofins` que ela calcula. Sem o campo, avisam que PIS e COFINS de
  `retencao` vão como apuração própria e que `apuracaoPropria` é ignorado, e
  aplicam as regras E0720 e E0724 ao código e ao valor informados. A soma feita
  pelo cliente em `csll.valor` não é mais comparada com a alíquota da CSLL.
- **NFSe por chave de acesso** e **DPS por identificador** mostram a situação do
  ambiente 2 da produção e avisam que a consulta ainda vai só ao ambiente 1.

### Mudanças internas

- `fontes/nacional` recebe a NT 009 1.02, os XSD 1.01 e 1.02 (produção e
  produção restrita), os Anexos I 1.01 e 1.02, o Anexo C 1.01, os anexos VI
  1.04.02, VII 1.03.00 e VIII 1.02.00 e uma cópia da tabela de CST e
  cClassTrib da SVRS. O manifesto `fontes.json` guarda papel, endereço, datas
  e SHA-256 de cada arquivo, e `ferramentas/atualizar_fontes.py` confere se
  algum mudou na origem e baixa a versão nova.
- `definicoes/situacao-nt009.json` registra a situação de cada item da NT 009
  no Nacional e no PlugNotas, com datas, fonte e data da conferência.
  `definicoes/README.md` traz o passo a passo para quando sair um release
  novo.
- O gerador monta os leiautes 1.01 e 1.02 em `nacional-101.json` e
  `nacional-102.json`: nome, ordem e ocorrência pelo XSD, regras pelo Anexo I,
  situação de cada tag e o que mudou de lugar entre os dois. Roda só com as
  fontes públicas e não mexe mais no de-para quando falta a lib.
- `ferramentas/tabelas_ibscbs.py` lê os anexos VII e VIII, o Anexo C e a aba de
  códigos de operação do Anexo I pelo papel no manifesto e pelo título das
  colunas, e a tabela de CST e cClassTrib; coluna que some interrompe a
  geração. `ibscbs.json` passa à versão 2, e o anexo VIII 1.01.00 sai de
  `fontes/nacional`. Os cartões da tela ficam em `js/cartoes-ibscbs.js`, e as
  buscas, sem DOM, em `js/relacao-ibscbs.js`.
- `ferramentas/documentacao_api.py` lê nas descrições do `api.json`, sem lista
  digitada, o nome do campo no XML e o que muda na NT 009: ainda não aceito, já
  liberado, só com RTC009 ou recusado com RTC009, com o substituto.
- O lado do PlugNotas sai do de-para e vai para `plugnotas-nacional.json`, com
  um bloco por tag da DPS em cada leiaute e o `versaoEsquema` em que o
  preenchimento muda. O gerador passa a ter dois passos: um lê os insumos
  internos e guarda nomes, linhas e tabelas em
  `ferramentas/leitura-dos-insumos.json`; o outro monta as ligações com fontes
  públicas. A conferência de notas fica separada pela versão da DPS.
- A sondagem da lib passa a ter três cenários: sem `versaoEsquema` e com RTC007,
  no 1.01, e com RTC009, no 1.02. O `versaoEsquema` vai para toda função das
  props que o cita, e o relatório da geração lista as funções que a sondagem não
  chamou ou que falharam. O efeito no de-para depende de gerar com os insumos.
- O gerador aceita o `Mapping.json` do Nacional (`--mapping-json`) como elo entre
  a chave da lib e a tag, no lugar da ligação inferida pelos nomes do
  componente. O relatório traz a forma do arquivo, sem os valores, e o que não
  achou par.
- `regras-validacao.json` passa à versão 3: `quando` e `salvo` dizem em que caso
  a regra vale, `codigo` cita o texto oficial da regra no Anexo I e `leiautes`
  limita a regra a um leiaute. O tipo `condicional` sai, e entram `proibido`,
  `aviso`, `completo`, `limite` e `soUmDeles` (`js/analise/condicoes.js` e
  `definicoes/README.md`). `prazoDoIbsCbs` guarda os prazos do Ato Conjunto.
- Três suítes novas: `teste-situacao.mjs` (catálogo da NT 009),
  `teste-regras.mjs` (um JSON que dispara e um que não dispara cada regra) e
  `teste-cenarios.mjs` (nove notas fictícias completas, em
  `testes/fixtures/validador/`, com a lista inteira de achados).
- A varredura de dados sensíveis reconhece a chave da NFS-e com letras, formato
  que o leiaute 1.02 aceita.
- `js/leiautes.js` junta cada leiaute ao lado do PlugNotas quando a tela ou o
  validador precisa dele, e `js/textos-nt009.js` guarda os textos da NT 009 sem
  DOM. Saem `de-para-nacional.json`, a NT 009 1.0 e os anexos VI 1.03 e 1.04.00.
- Cinco ligações mudam em relação ao de-para anterior: `vServ` perde a base de
  PIS e COFINS, e `vTotTribEst`, o CST do IBS/CBS, que só batiam por
  coincidência (no segundo, valor zerado); `tpDedRed` perde a leitura do
  reembolso; a data do documento de reembolso passa a
  `documentosReferenciados[].dataEmissao`; e `cPaisResult` ganha o campo que a
  documentação cita.
- O teste que barra trecho de código interno passa a cobrir também o que o
  gerador guarda da leitura dos insumos e os dois relatórios.

### Documentação

- README, `CLAUDE.md`, documentos de governança e o manual em PDF descrevem os
  dois leiautes, a situação da NT 009 e o validador por `versaoEsquema`, com o
  que ainda falta: consulta no ambiente 2, novos parâmetros municipais, leitura
  dos insumos com RTC009 e CNPJ com letras.
- README, `CLAUDE.md` e a exceção E1 passam a dizer que as prévias da Vercel
  abrem sem login, conferido em 23/12/2026. Protegê-las fica como pendência.

## 4.2.0 (dezembro de 2026): adequação às políticas corporativas

### Mudanças visíveis

- Sair de uma tela com execução em andamento, pelo menu ou pelo botão Voltar
  do navegador, pede confirmação. Confirmar cancela os itens que ainda não
  foram processados e registra o cancelamento no log; recusar mantém a tela e
  a execução. Antes, a execução seguia escondida, sem tabela nem botão
  Cancelar. Com outra confirmação já aberta, a navegação é ignorada e essa
  confirmação continua na tela. Sair enquanto a confirmação de uma rota
  sensível ou do Resolve ainda está aberta e depois confirmar não inicia mais
  o lote na tela que saiu.
- Durante o lote, os botões de variante, o toggle das telas agrupadas e o
  seletor de ambiente do Nacional ficam desabilitados. Um lote do Nacional
  não mistura mais produção e produção restrita.
- Uma falha inesperada durante a execução não deixa mais a tela travada até
  recarregar: os botões voltam e o erro aparece no log. Quando a falha está no
  processamento de um item, ele termina como falha ("Erro" no Resolve) com a
  mensagem "Erro inesperado"; quando está na própria tela, aparece também um
  aviso de erro.
- Interrupção com mais de 50 IDs: a lista vai em várias chamadas de até 50,
  uma por vez. A confirmação informa quantas requisições serão feitas, o
  Retorno mostra um bloco por parte ("Itens 1 a 50 de 120") e, se o lote for
  cancelado, as partes não enviadas aparecem como falha. Com até 50 IDs, nada
  muda.
- Os perfis de API Key ficam gravados no navegador (localStorage) e continuam
  lá depois de fechar o site, até serem apagados na tela ou até a limpeza dos
  dados do navegador. A chave digitada sem perfil, o perfil ativo e a lista
  do Resolve continuam só na aba.
- Os perfis de API Key ficam cifrados no navegador, sem senha: o próprio
  navegador cria a chave que os cifra, que não pode ser exportada, e a guarda
  no IndexedDB, separada deles. Para o consultor, salvar, escolher e remover
  perfil continuam como antes. Perfis salvos sem cifra por versão anterior são
  cifrados na primeira abertura, sem pergunta. A chave de um perfil carregado
  fica só na memória da aba e volta sozinha ao campo ao recarregar a página.
  Escolher "Chave digitada agora" tira do campo a chave do perfil, e digitar no
  campo troca o perfil ativo pela chave digitada. Perfil com apelido acima de
  200 caracteres ou API Key acima de 512 é recusado com aviso. Se a chave que
  cifra sumir do navegador, o cartão mostra "Perfis ilegíveis" e oferece apagar
  todos para salvar de novo; se o navegador negar acesso a ela, mostra "Perfis
  indisponíveis", sem apagar nada.
- Se uma aba ainda aberta com a versão anterior gravar outra API Key para um
  perfil já cifrado, o painel pergunta antes de trocar, ao abrir a tela ou na
  próxima operação com os perfis: confirmar troca a chave; cancelar mantém a
  cifrada e apaga a outra.
- A explicação "Como a API Key fica guardada" deixou de ficar sempre visível
  no cartão da credencial e abre ao passar o mouse no ícone "?" ao lado de
  "Perfis salvos".
- Novo padrão visual, alinhado ao design system da TecnoSpeed: menu lateral
  com o gradiente da marca e o logo no topo, cabeçalho branco com linha da
  marca, cinzas neutros, raio e sombras do padrão, botões e campos de 48px,
  abas sublinhadas, tabelas zebradas e contraste AA nos dois temas. A cor da
  marca continua índigo e a fonte continua Quicksand.
- No celular, o menu abre por um botão flutuante e fecha ao clicar fora.
- CSV exportado (Retorno das rotas e Resolve): célula de texto que começa com
  `=`, `+`, `-`, `@`, tabulação ou quebra de linha sai com um apóstrofo na
  frente, para a planilha não executar como fórmula um conteúdo vindo da API
  (OWASP, CSV Injection). Números e os demais textos saem como antes.
- Log da sessão: ao carregar um e-CPF, a linha "Certificado carregado" mostra
  o CPF do titular mascarado (`***.456.789-**`), porque o log é exportado e
  anexado a chamados. O cartão do certificado na tela continua com o titular
  completo, e o e-CNPJ continua com o CNPJ no log.
- Mais espaço entre as opções do menu lateral e entre o menu e o conteúdo.
- Menu com quatro seções em destaque: Notas, Empresa, Nacional e Ferramentas.
  As telas de Arquivos e Ciclo de vida passam para Notas.
- Rodapé removido.
- Confirmação de ação sensível com ícone de alerta e botão Confirmar amarelo.
- Avisos no canto superior direito, com botão de fechar; o de erro em vermelho.
- O interruptor de tema mostra sol ou lua e informa o estado ao leitor de tela.
- Com as animações desligadas no sistema, os avisos não sumiam e se acumulavam
  na tela. Agora saem pelo tempo.
- Máscara preenchida ao digitar no código de tributação da consulta de
  alíquota (`00.00.00.000`), nos campos de CPF e CNPJ e no código IBGE do CNC.
  Valor incompleto é recusado antes de chamar a API.
- A tela do certificado informa que as consultas do Nacional exigem
  certificado digital. Sem o A1 carregado, Consultar mostra o aviso "Carregue
  o certificado A1 antes de consultar" e não chama o repasse, em vez de
  devolver o erro técnico do TLS ou o 403 do Nacional.
- De-para do Nacional refeito a partir das props da lib do PlugNotas:
  - A tag mostra o campo do JSON, com os selos Convertido, Condicional e Muda
    no RTC007. Passar o mouse no selo mostra o que ele significa.
  - O popup traz a tabela de conversão, as condições, o que a documentação da
    API diz do campo, o caminho no XML gerado hoje e no anexo VI anterior e as
    fontes com arquivo e linha.
  - Os nomes do TX2 saíram da lista e da busca e ficam só como apoio no popup.
  - Filtros num seletor só, com mais de uma escolha: grupos da tag,
    preenchidas pelo PlugNotas e com conversão de valores.
  - Tag com fontes em desacordo mostra o aviso discreto "Inconsistências nas
    fontes".
  - Tags da NFS-e aparecem como geradas pelo Nacional.
- Cobertura do de-para: de 103 para 196 tags da DPS com campo do JSON.
  Destas, 68 foram confirmadas na conferência de 11 notas reais, 125 foram
  inferidas pelo componente (apoio) e 3 pelo nome e pelos códigos da tag.
- Validador:
  - O grupo IBS/CBS passa a ser lido em `servico[].ibscbs`, como na
    documentação da API. O grupo na raiz ganha o alerta "fora do lugar
    documentado".
  - Novas conferências:
    - valores e tamanhos aceitos pela documentação;
    - conversão de código pela lib;
    - número enviado como texto em campo que a lib só lê como número;
    - campo documentado que a lib do Nacional não lê;
    - mais de um serviço na mesma nota.
  - O número decimal do JSON deixa de ser acusado como conteúdo não numérico.

### Segurança e conformidade

- node-forge atualizado de 1.4.0 para 1.4.4, que corrige os avisos de
  segurança publicados até a 1.4.3: falsificação do MAC do PKCS#12 com zero
  iterações, consumo excessivo na leitura de BIT STRING, ReDoS no PEM,
  truncamento de OID e validações de assinatura RSA e do preenchimento PKCS#7.
  A leitura de PFX em RC2-40 não muda. O teste exige a 1.4.4 ou superior e a
  licença com a mesma versão no nome.
- Dependências dos testes sem vulnerabilidade conhecida no `npm audit`
  (undici e source-map-js atualizados no `package-lock.json`).
- Repasse do Nacional restrito aos caminhos e parâmetros do catálogo
  (`rotas-nacional.json`), com teste de contrato entre as duas listas; trecho
  variável só com letras, números, `.`, `_`, `~` e `-` (sem barra
  codificada). Outro caminho recebe 403 sem chamar o Nacional.
- Repasse recusa pedido de outro site (`Sec-Fetch-Site`, 403) e POST fora de
  JSON (415). A tela já enviava JSON da própria origem: nada muda nela.
- Repasse só por POST e com certificado: GET recebe 405 (`Allow: POST`) e
  consulta sem certificado recebe 400 (`sem-certificado`), as duas sem chamar
  o Nacional. O GET não levava certificado, que o Nacional exige, e deixava
  chave de acesso e CNPJ na URL e nos logs de acesso. Toda consulta usa uma
  conexão própria, fechada ao fim, e o 502 perdeu o campo
  `certificadoEnviado`.
- Conexão com o Nacional exige TLS 1.2 ou superior, com teste de que a
  validação do certificado do servidor continua no padrão do Node.
- Respostas do repasse e da saúde com `frame-ancestors 'none'` na CSP e
  `Cross-Origin-Resource-Policy: same-origin`.
- Log do repasse com o motivo de cada recusa (`recusa`).
- Duração máxima das funções no `vercel.json`: 40 s no repasse e 5 s na saúde.
- Pipeline de verificação a cada push e pull request no GitHub Actions
  (`.github/workflows/verificacao.yml`): `npm test` com o histórico completo,
  `npm audit --audit-level=high` e os testes Python dos anexos e do gerador.
  Actions fixadas pelo SHA do commit, token só de leitura, `npm ci` sem
  scripts de instalação. O `.gitlab-ci.yml` deixa pronto o mesmo pipeline
  para o GitLab corporativo, com SAST e detecção de segredos no histórico.
  O deploy da Vercel ainda não espera o pipeline (ver
  `docs/governanca/operacao.md`).
- Varredura de dados sensíveis em todo o histórico do Git
  (`testes/teste-historico.mjs`), no `npm test`: falha com chave, ID, CNPJ,
  CPF ou e-mail novo em qualquer versão já commitada e lista as 11 versões
  antigas conhecidas que esperam o expurgo. Recusa clone raso.
- O `npm install` em `testes/` liga o gancho `pre-push` (script `prepare`),
  e o `npm test` falha fora do CI se o gancho estiver desligado. Antes o
  gancho dependia de um `git config` manual e estava desligado neste clone.
- `.github`, `.gitlab-ci.yml` e `.claude` fora do deploy (`.vercelignore`).
- Permissões do Claude Code no projeto (`.claude/settings.json`, versionado e
  testado): sem publicação externa (artifacts e conectores do claude.ai), sem
  leitura de certificados, chaves, `.env` e insumos internos do PlugNotas, sem
  push no `main`, push forçado ou deploy pela CLI da Vercel, e com confirmação
  humana para todo push, para as CLIs da Vercel e do GitHub e para mudanças
  nos próprios limites. Declaração de uso de IA, rastreabilidade e
  interrupção em `docs/governanca/operacao.md`; conta pessoal em exceção (E4).
- `config.json` publicado sem o endereço do repositório (`repositorio` vazio)
  enquanto a leitura remota e o botão Repositório estão desligados: o site
  aberto deixa de expor o nome do repositório privado e a conta pessoal.
  Religar um dos dois exige preencher `repositorio`; o teste de segurança
  cobra.
- Ferramenta de expurgo do histórico (`ferramentas/expurgar_historico.mjs`):
  prepara num espelho temporário a remoção das 11 versões antigas com dado
  sensível, com o `git filter-repo` 2.47.0 no modo `--sensitive-data-removal`,
  confere o resultado e mostra o push forçado para uma pessoa fazer. Ensaiada
  contra uma cópia local. A varredura do histórico passou a ler também as
  mensagens de commit, aceitando só hashes de commits do próprio histórico e os
  trailers do Claude Code (`Co-Authored-By` e `Claude-Session`). Decisão de
  expurgar sem esperar a origem dos dados e roteiro em
  `docs/governanca/dados-e-lgpd.md`.
- Cifra dos perfis (`js/perfis.js` e `js/chave-dos-perfis.js`): AES-GCM 256
  em cada campo, IV aleatório por campo e dados adicionais que ligam cada cifra
  ao perfil e ao campo; o conteúdo é decifrado e conferido antes de gravar. A
  chave é gerada pelo navegador, não exportável, e gravada no IndexedDB numa
  transação com durabilidade `strict`, antes de a lista sem cifra ser apagada;
  duas abas criando ao mesmo tempo ficam com a mesma chave. Os perfis ficam
  numa chave própria do localStorage (`resolve-tools:perfisCifrados`), e a
  antiga só é lida e apagada. Salvar, remover e a migração conferem se outra
  aba mudou os perfis durante a cifra. Atende em parte à criptografia em nível
  de campo com chave separada (Padrão Técnico, 9.3), porque chave e perfis
  ficam no mesmo navegador; o risco fica na exceção E5.
- A lista sem cifra de versão anterior não troca mais sozinha a API Key de um
  perfil já cifrado. A confirmação abre com o foco em Cancelar, para um Enter
  por inércia não trocar a chave, e a decisão fica no log.
- Confirmação pedida com outra aberta espera a resposta da primeira, em vez de
  tomar o lugar dela na tela.
- Log da sessão: CPF (com ou sem pontuação) e e-mail que vierem na mensagem
  de erro da API, no Resolve e na consulta de eventos, saem mascarados
  (`***.456.789-**` e `p***@dominio`), porque o log é exportado e anexado a
  chamados (Padrão Técnico, 9.6). A tabela do Resolve continua com a mensagem
  inteira.

### Ferramentas e testes

- `parse5`, usado pelo jsdom nos testes, atualizado de 8.0.1 para 8.1.1 (e o
  `entities` de 8.1.0 para 9.0.0, que ele exige) para corrigir a
  vulnerabilidade alta GHSA-wp8c-jm64-5g84, de negação de serviço, que fazia
  o `npm audit` do pipeline falhar. Só os testes usam o jsdom; o site não.
- Suíte `teste-perfis.mjs` para a cifra dos perfis e a chave que os cifra
  (formato, IV, integridade, cifras trocadas entre perfis ou campos, conteúdo
  ilegível, lista de versão anterior, limites, chave não exportável, criação
  simultânea em duas abas, durabilidade `strict` e falha do navegador), no
  núcleo sem DOM, com o IndexedDB simulado de `indexeddb-falso.mjs`.
  `teste-seguranca.mjs` cobre o cartão: salvar sem senha, escolher, remover,
  apagar (também a chave que cifra), migração sem pergunta, troca de API Key
  só com confirmação, outra aba mudando os perfis durante a cifra ou a
  pergunta, chave do perfil ativo trocada em outra aba, perfis ilegíveis e
  indisponíveis e nenhuma API Key legível no navegador; as esperas acompanham
  o fim de cada operação do cartão. `verificar-csp.mjs` salva, recarrega,
  migra e apaga perfis num Chrome real e confere que Enter por inércia mantém
  a chave cifrada. Falhavam no código anterior, e uma conferência à parte
  plantou 27 defeitos na cifra e no cartão: todos foram pegos.
- Teste da confirmação que espera a anterior. Falhava no código anterior.
- Testes da máscara de CPF e e-mail no log (`teste-fluxo.mjs`, com o Resolve e
  a consulta de eventos) e conferência de que toda mensagem da API registrada
  no log passa pela máscara (`teste-seguranca.mjs`). Falhavam no código
  anterior. IDs e UUIDs com 11 dígitos seguidos entre letras saem inteiros, e
  mensagem longa não trava a máscara.
- As listas `deny` e `ask` de `.claude/settings.json` são comparadas inteiras
  com a lista aprovada; antes, 30 regras podiam sair sem nenhum teste falhar.
- O índice de tags (`js/tags.js`) acompanha a troca do de-para carregado;
  `reiniciarIndiceTags` saiu, com teste do índice velho.
- Campo `entrada.limitePorRequisicao` no catálogo, conferido pelo teste
  genérico (só em `lote-conjunto`, inteiro positivo), e testes da divisão em
  partes no motor e na tela (ordem, cancelamento, falha numa parte, 150 ms
  entre partes da rota sensível).
- Gerador com novas fontes:
  - documentação pública da API (`--api`);
  - sondagem das props executadas no Node (`--lib`);
  - `getRps.js` como fonte secundária (`--rps`);
  - conferência de notas (`--notas`).
- Script e mapeamento do componente passam a ser só apoio. A leitura do
  script aceita cabeçalhos em várias linhas e compara nomes sem diferenciar
  maiúsculas.
- Equivalência de caminhos entre o anexo VI 1.03 e o 1.04 pelos itens da
  NT 009, que entraram em `fontes/nacional` junto com o anexo 1.03.
- `testes/teste_gerador.py` com fixtures sintéticas e
  `testes/conferir_fixtures.py`, que prova que as fixtures não copiam os
  insumos internos.
- Testes do tema, do menu do celular e da saída dos avisos; o da saída falhava
  no código anterior.
- Testes de fronteira: nenhuma tela importa outra (só o motor de rotas) e o
  núcleo (`fluxo-resolve.js`, `plugnotas.js`, `analise/`, `mascaras.js` e
  `lote/execucao.js`) não usa DOM nem armazenamento do navegador.
- Conferência genérica de todas as rotas dos dois catálogos: tipos de entrada,
  resultado e campo, colunas da tabela, destino dos campos, variantes ocultas
  e confirmação das rotas sensíveis.
- `normalizarBusca` passa de `telas/depara.js` para `shared.js`: a tela de IBS
  e CBS deixa de carregar o de-para, `tags.js` e `origem-plugnotas.js`, com
  teste que falhava no código anterior.
- Log da sessão sem DOM: o histórico sai de `shared.js` para `js/registro.js`
  (reexportado por `shared.js`), e `app.js` assina e desenha o painel e os
  contadores. `fluxo-resolve.js` e `definicoes.js` importam do
  registro, e `teste-fluxo.mjs` e `teste-resolve.mjs` rodam sem o
  `document` simulado, o que falhava no código anterior. `registro.js` entra
  no núcleo sem DOM. `teste-atualizacao.mjs` limpa o histórico antes de cada
  abertura, para o painel de um cenário não herdar as linhas dos anteriores.
- Exceções que não travam a tela: o pool de execução captura a falha de cada
  tarefa e avisa `aoFalhar`, sem rejeição solta; o item do Resolve que falha
  termina como Erro, com a mensagem do erro, uma vez só, também na espera do
  Nacional; o item da tela de rota já gravado no Retorno não é gravado de
  novo; no cancelamento, a
  falha ao concluir uma nota não impede as seguintes de serem concluídas; as
  telas de rota (também a de conjunto) e do Resolve destravam sempre. Testes
  do pool, do Resolve e das telas, que falhavam no código anterior.
- Regras do Resolve num lugar só: `executarResolve`, `consultarEventos`,
  `falhaTemporaria` e as constantes de tentativa e de resolve em andamento
  saem de `plugnotas.js` para `fluxo-resolve.js`; o cliente HTTP fica só com
  o transporte e a guarda da API Key. Antes da mudança, um teste de
  caracterização em `teste-fluxo.mjs` fixou a sequência exata de pedidos,
  pausas, redução de ritmo e log de 11 roteiros (429 com Retry-After, 503,
  falha de rede, resolve em andamento até 12 verificações, em processamento
  nos eventos e cancelamento no meio da pausa), igual antes e depois.
- Ciclo de vida das telas: todo módulo de `js/telas/` exporta
  `montar(container, rota, contexto)`, o `app.js` escolhe a tela por um mapa
  e monta o contexto num lugar só, e as telas com execução devolvem
  `emExecucao()` e `desmontar()`. A base da rota é lida uma vez por lote.
  Testes em `teste-execucao.mjs` com chamadas pendentes: saída pelo menu e
  pelo `hashchange`, recusa e confirmação, outra confirmação aberta, Resolve, travamento de variantes,
  toggle e ambiente, e URLs de um lote do Nacional com o ambiente trocado no
  meio. Falhavam no código anterior. A suíte espera o fim da execução antes de
  trocar de tela.

### Documentação

- READMEs reescritos: principal, definições, ferramentas, testes e governança.
- Validação da produção registrada no CLAUDE.md.
- Padrão visual, tokens novos e a decisão registrados no CLAUDE.md.
- Regras permanentes de segurança e uso de IA na seção 11 do CLAUDE.md, cada
  uma com a política de origem (Dados, IA, Padrão Técnico, Checklist e
  Governança).
- Exceções E4 (assistente de IA com conta pessoal) e E5 (perfis de API Key
  cifrados no navegador, a validar) novas, e E1 e E3 atualizadas, em
  `docs/governanca/excecoes.md`.
- Operação: Deployment Checks da Vercel, hotfix, interrupção do repasse e do
  site sem deploy, regra de rate limit do Firewall e retenção de 1 hora dos
  logs no plano Hobby (`docs/governanca/operacao.md`).
- Dados: CPF do e-CPF mascarado no log, logs de acesso da plataforma, ausência
  de ambiente de teste separado e plano de expurgo das versões antigas do
  histórico do Git (`docs/governanca/dados-e-lgpd.md`).
- Checklist de governança, README e guia de testes com o pipeline, o gancho
  ligado pelo `npm install`, a varredura do histórico e as 15 suítes.
- Operação conferida na documentação da Vercel e do GitHub (14/12/2026):
  passo a passo das Deployment Checks com os três jobs do pipeline; efeito do
  Instant Rollback no Hobby (só o deploy anterior, e a promoção automática fica
  desligada até desfazer); Attack Mode e Pause Project com os caminhos do
  painel; regra de rate limit, que não cabe no `vercel.json`; `main` sem
  proteção no GitHub Free, mantido assim até o GitLab (E3); franquia do
  Actions. Corrigido o passo de interrupção das sessões na nuvem: desinstalar
  o aplicativo do GitHub não basta, é preciso revogar a autorização e a
  credencial do `/web-setup`, se usada.
- Exceção E1 com os Termos da Vercel, que restringem o Hobby a uso pessoal ou
  não comercial.
- Exceção E5 reescrita para a cifra automática dos perfis (o que protege, o
  que não protege, riscos residuais com fonte e validação pendente de
  Segurança da Informação), com o inventário de dados, o checklist, o README,
  a recuperação em `operacao.md` e o manual em PDF (seção Credencial)
  atualizados.

## 4.1.0 (setembro de 2026): rodada 1 de revisão, refatoração e testes

### Mudanças visíveis

- A API Key digitada, os perfis e a lista de IDs do Resolve ficam só na aba
  (sessionStorage) e somem ao fechá-la. A opção "Manter a chave" saiu. O que
  versões anteriores gravaram no navegador é movido para a aba e apagado.
- O cartão da credencial explica como a chave é guardada e traz o botão
  "Apagar todos os perfis".
- Cancelar o Resolve fecha como "Cancelado" todas as notas ainda abertas,
  inclusive na espera do Nacional e durante a conferência, e interrompe na
  hora as pausas em andamento.
- A fonte Quicksand é servida pelo próprio site.

### Segurança e conformidade

- Cabeçalhos do site: CSP estrita (sem Google Fonts), Permissions-Policy e
  Cross-Origin-Opener-Policy. Forge com SRI e versão no nome.
- A API Key só segue para a API PlugNotas; outro destino é recusado antes do
  `fetch`.
- Repasse: CSP `sandbox`, `nosniff` e `no-store` em toda resposta; HTML e SVG
  viram download; corpo até 64 KB; PEM conferido; porta e usuário na URL
  recusados; prazo total de 30 s; resposta até 4 MB; conexão com certificado
  fechada ao fim da consulta; log estruturado sem dados sensíveis.
- Consultas do Nacional sempre por POST, com a URL no corpo.
- `GET /api/saude` para monitoramento.
- Itens `.` e `..` recusados nas listas de identificadores.
- Senha do A1 apagada do campo depois de cada leitura.
- Certificados de teste gerados na execução, fora do Git.
- Gancho `pre-push` versionado que roda o `npm test` antes de cada push.
- Documentação de governança em `docs/governanca/`.

### Desempenho

- Código de cada tela carregado só quando ela é aberta: JS da abertura de
  55.418 para 11.219 bytes com gzip.
- Funções na região `gru1`; `assets/vendor` com cache imutável de um ano.

### Código e testes

- `resolve.js`, `analise.js`, `lote.js` e `styles.css` divididos por
  responsabilidade; cartão, interruptor e popup unificados; código e CSS sem
  uso removidos; sem comentários no código.
- Suítes novas: segurança, padrões, fluxo do Resolve, componentes, módulos do
  validador e desempenho. De 258 para 628 verificações, e a suíte inteira cai
  de cerca de 40 s para cerca de 17 s.

## 4.0.0

Estado anterior à rodada 1: telas guiadas por catálogo para as rotas do
PlugNotas e do Nacional, de-para do anexo VI, relação IBS e CBS, validador de
JSON e manual em PDF.
