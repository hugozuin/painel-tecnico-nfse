# Definições

Os arquivos desta pasta dizem ao painel **o que mostrar e como chamar cada
rota**. Uma tela nova, um campo a mais ou uma regra do validador entram aqui,
sem mexer no código.

> [!IMPORTANT]
> Cada commit no `main` gera um deploy automático na Vercel, e a alteração
> passa a valer em cerca de um minuto. Rode `cd testes && npm test` antes de
> cada commit: o deploy não roda os testes.

## Sumário

- [Arquivos](#arquivos)
- [Catálogo de rotas](#catálogo-de-rotas)
- [Telas agrupadas](#telas-agrupadas)
- [Catálogo do Nacional](#catálogo-do-nacional)
- [Regras do validador](#regras-do-validador)
- [Situação da NT 009](#situação-da-nt-009)
- [Release nova da NT 009, passo a passo](#release-nova-da-nt-009-passo-a-passo)
- [Configuração](#configuração)
- [Arquivos gerados](#arquivos-gerados)
- [Checklist antes de publicar](#checklist-antes-de-publicar)

## Arquivos

| Arquivo | Conteúdo | Edição |
|---|---|---|
| `rotas.json` | Rotas da API PlugNotas: uma tela por rota | À mão |
| `rotas-nacional.json` | Consultas do ADN e da Sefin | À mão |
| `regras-validacao.json` | Regras declarativas do validador | À mão |
| `situacao-nt009.json` | Situação de cada item da NT 009 no Nacional e no PlugNotas | À mão |
| `config.json` | Leitura remota e botão Repositório | À mão |
| `nacional-101.json`, `nacional-102.json` | Leiautes 1.01 e 1.02 do Nacional: tags, posições, regras e situação | **Gerado**, não editar |
| `plugnotas-nacional.json` | Lado do PlugNotas: campos da documentação da API e o campo do JSON que preenche cada tag da DPS nos dois leiautes | **Gerado**, não editar |
| `ibscbs.json` | Tabelas do IBS e da CBS: indOp do anexo VII, com o que mudou e onde cada código aparece, correlação do anexo VIII e tabela oficial de CST e cClassTrib | **Gerado**, não editar |

Todo arquivo passa por uma conferência de formato ao abrir o painel. Se falhar,
o problema aparece no painel de Logs.

## Catálogo de rotas

Cada item de `rotas` em `rotas.json` vira um item de menu e uma tela.

```json
{
  "id": "email",
  "grupo": "Notas",
  "titulo": "Envio de e-mail",
  "resumo": "Reenvia a nota por e-mail para os destinatários informados.",
  "metodo": "POST",
  "caminho": "/nfse/email/{item}",
  "entrada": { "tipo": "lote", "rotulo": "IDs das notas", "exemplo": "ID da nota, um por linha" },
  "campos": [
    { "id": "destinatarios", "rotulo": "Destinatários", "tipo": "lista", "obrigatorio": true,
      "destino": "corpo.destinatarios", "dica": "Separe por vírgula." },
    { "id": "reenvio", "rotulo": "Marcar como reenvio", "tipo": "booleano", "padrao": true, "destino": "corpo.reenvio" }
  ],
  "resultado": { "tipo": "mensagem" },
  "confirmar": "Um e-mail será enviado para os destinatários informados, com a nota de cada id da lista.",
  "sensivel": true,
  "ordem": 6
}
```

### Atributos da rota

| Atributo | Obrigatório | Descrição |
|---|---|---|
| `id` | Sim | Identificador único; vira o endereço da tela (`#email`) |
| `titulo` | Sim | Nome no menu e no topo da tela |
| `caminho` | Sim* | Caminho na API, com `{item}` e `{campo}` a substituir. *Dispensado nas telas com `tela` |
| `grupo` | Não | Grupo do menu (Notas ou Empresa) |
| `resumo` | Não | Legenda exibida abaixo do título |
| `metodo` | Não | `GET` (padrão) ou `POST` |
| `entrada` | Não | Como a lista de itens é lida (abaixo) |
| `campos` | Não | Campos fixos da tela, que valem para todos os itens |
| `parametroItem` | Não | Leva o item para a query ou o corpo em vez do caminho (ex.: `consulta.inscricaoFederal`) |
| `resultado` | Não | Como a resposta é exibida (abaixo) |
| `observacao` | Não | Aviso em destaque no cartão Requisição |
| `sensivel` e `confirmar` | Para rotas que alteram dados | Marca a rota no menu e pede confirmação com o texto de `confirmar` |
| `oculta` | Não | Esconde do menu; usada pelas telas agrupadas |
| `ordem` | Não | Posição no grupo |

### `entrada.tipo`

| Valor | Comportamento |
|---|---|
| `lote` | Uma chamada por item da lista, com `{item}` no caminho ou `parametroItem` |
| `lote-conjunto` | Uma única chamada, com a lista inteira num array no corpo |
| `formulario` | Uma chamada, sem lista, só com os campos |

A lista aceita quebra de linha, espaço, vírgula ou ponto e vírgula como
separador, e os repetidos saem. Os itens `.` e `..` são recusados.

`entrada.limitePorRequisicao` (inteiro positivo, só em `lote-conjunto`): com
mais itens que o limite, a lista vai em várias chamadas de até esse tamanho, na
ordem e uma por vez, sem novas tentativas. A tela mostra um bloco de retorno
por parte ("Itens 1 a 50 de 120") e, se o lote for cancelado, as partes não
enviadas. Rota sensível espera 150 ms entre partes. Hoje só a interrupção usa
(50, informação do Hugo; a documentação da API não traz o limite).

`entrada.removerPrefixo` (texto, só em `lote`): sai do começo do item antes do
envio, quando o item o traz. O Retorno mostra o item como foi digitado. Usam a
NFSe por chave (`NFS`) e a DPS (`DPS`), para o consultor colar o `Id` como está
no XML: o Nacional espera a chave de 50 posições ou o identificador de 42.

### Atributos de `campos[]`

| Atributo | Descrição |
|---|---|
| `id`, `rotulo` | Identificador e nome exibido |
| `tipo` | `texto`, `lista` (separada por vírgula), `booleano`, `selecao` (com `opcoes`), `data` ou `competencia` (AAAA-MM) |
| `destino` | Onde o valor vai: `corpo.x`, `caminho.x` ou `consulta.x` |
| `obrigatorio` | Recusa a execução com o campo vazio |
| `padrao` | Valor inicial do `booleano` |
| `dica` | Texto de ajuda abaixo do campo |
| `exemplo` | Texto de exemplo dentro do campo |
| `somenteNumeros` | Remove tudo o que não é dígito antes do envio |
| `mascara` | Formata o campo enquanto o consultor digita (abaixo) |

### Máscaras

`mascara` formata o valor durante a digitação, limita o tamanho do campo e
recusa o valor incompleto antes de chamar a API.

| Valor | Resultado | Uso atual |
|---|---|---|
| Padrão com `9` para dígito e `.`, `/` ou `-` como separador | `99.99.99.999` vira `06.04.01.002` | Código de tributação (alíquota) |
| `9999999` | Só dígitos, até 7 | Código IBGE do município (CNC e benefício) |
| `cnpj` | `00.000.000/0000-00` | CNPJ do prestador (consulta por idIntegracao) |
| `cpf` | `000.000.000-00` | Nenhum |
| `cpfCnpj` | CPF até 11 dígitos, CNPJ acima disso | Consulta por período |

Com `somenteNumeros`, os separadores saem antes do envio; sem ele, o valor
segue formatado, como o código de tributação no caminho da alíquota.

### `resultado.tipo`

| Valor | Exibição |
|---|---|
| `tabela` | Uma linha por item, com as `colunas` (`campo` e `titulo`) lidas da resposta |
| `json` | A resposta formatada |
| `arquivo` | Download de um arquivo por item; `extensao` fixa ou deduzida do Content-Type, `prefixo` no nome |
| `mensagem` | A mensagem devolvida pela API |

Em todos os casos, o cartão **Retorno** mostra a resposta crua.

> [!WARNING]
> Em `rotas.json`, `base` fica fixa em `https://api.plugnotas.com.br`
> (`ORIGEM_PLUGNOTAS` em `js/plugnotas.js`). É a única origem que recebe a API
> Key e que está no `connect-src` da CSP. Com outra base, o painel recusa todas
> as chamadas com chave. Rota nova ou alterada precisa ser conferida na
> [documentação do PlugNotas](https://docs.plugnotas.com.br) e entrar no teste
> de contrato.

## Telas agrupadas

Uma tela agrupada junta rotas parecidas com um seletor e, opcionalmente, um
interruptor, ambos dentro do cartão Requisição.

```json
{
  "id": "consulta",
  "grupo": "Notas",
  "titulo": "Consulta de notas",
  "tela": "variantes",
  "rotuloVariantes": "Consultar por",
  "alternancia": {
    "rotulo": "Consulta completa",
    "ligada": "Traz o documento inteiro gravado na emissão.",
    "desligada": "Desligado, traz o resumo com situação, número e mensagem.",
    "indisponivel": "A consulta por {variante} tem uma forma só."
  },
  "variantes": [
    { "id": "id", "rotulo": "ID da nota", "rota": "consulta-id", "alternativa": "consulta-id-completa" },
    { "id": "periodo", "rotulo": "Período", "rota": "consulta-periodo" }
  ]
}
```

- `variantes[].rota` aponta para uma rota com `"oculta": true`.
- Sem `alternancia`, o interruptor não aparece. Variante sem `alternativa`
  desabilita o interruptor e mostra o texto de `indisponivel`.
- A escolha fica salva no navegador, por tela.

## Catálogo do Nacional

`rotas-nacional.json` segue o mesmo formato, com duas diferenças:

- Cada rota tem `servidor`: `adn` ou `sefin`.
- `ambientes` lista produção e produção restrita, que o consultor escolhe na
  tela. Cada um traz, por servidor, a lista de endereços a consultar, na ordem:

  ```json
  "sefin": [
    { "rotulo": "Ambiente 1 (leiaute 1.01)", "endereco": "https://sefin.nfse.gov.br/SefinNacional", "recusaLetras": true },
    { "rotulo": "Ambiente 2 (leiaute 1.02)", "endereco": "https://sefin.nfse.gov.br/v2" }
  ]
  ```

  O item só passa ao endereço seguinte se o anterior responder 404; qualquer
  outra resposta fica como está. `rotulo` só é preciso com mais de um endereço:
  é o nome que o Retorno mostra ao lado do status de cada consulta.
  `recusaLetras` pula o endereço quando o item tem letras, sem contar o prefixo
  que sai: o ambiente 1 responde 400 a elas, e não 404, porque o leiaute 1.01 só
  tem números na chave e na DPS. Todo servidor precisa de um endereço que aceite
  letras (há teste).

As consultas passam pelo repasse `api/proxy`, com o certificado A1 carregado na
tela. Domínio ou caminho novo também precisa entrar em `CAMINHOS_LIBERADOS`, e
parâmetro de consulta, em `CONSULTAS_LIBERADAS`, os dois em `api/proxy.js`, com
teste.

## Regras do validador

`regras-validacao.json` traz as regras declarativas. As conferências que
exigem cálculo ficam em `js/analise/`. Os campos da NT 009 que a API ainda não
aceita, recusa com RTC009 ou ignora sem ele não têm regra digitada: saem das
marcas de `plugnotas-nacional.json` (`js/analise/nt009.js`), assim como os
campos que cada grupo exige (`js/analise/obrigatorios.js`).

```json
{
  "id": "servico-codigo-digitos",
  "campo": "servico[].codigo",
  "tipo": "digitos",
  "quantidade": 6,
  "severidade": "erro",
  "titulo": "Código do serviço sem 6 dígitos",
  "mensagem": "O script do Nacional remove a máscara e exige exatamente 6 dígitos.",
  "fonte": "Script do Nacional (LoadEnvio.txt) e XSD {leiaute} (cTribNac, tamanho 6)",
  "tags": ["NFSe/infNFSe/DPS/infDPS/serv/cServ/cTribNac"]
}
```

| Atributo | Descrição |
|---|---|
| `id`, `titulo` | Identificação e título do achado |
| `campo` | Caminho no JSON em que o achado aparece; `[]` vale para cada item da lista (`servico[].iss.aliquota`), e o achado cita o caminho real (`servico[0].iss.aliquota`) |
| `tipo` | Tipo da conferência (abaixo) |
| `quando` | Condições para a regra valer; todas precisam ser verdadeiras no mesmo item da lista |
| `salvo` | Condições que tiram a regra; basta uma |
| `leiautes` | Só para a regra que vale em um leiaute: `["1.02"]` |
| `codigo` | Código da regra no Anexo I. O validador procura o código na primeira das `tags` e cita o texto oficial, a fonte e o item da NT 009 |
| `trecho` | Parte do texto oficial, quando a mesma tag repete o código (ex.: E0949) |
| `severidade` | `erro`, `alerta` ou `informacao` |
| `mensagem` | Texto do achado; com `codigo`, só o complemento |
| `fonte` | O documento que sustenta a regra. **Obrigatório** sem `codigo` |
| `tags` | Caminhos completos das tags no leiaute 1.02, ou no 1.01 quando a regra é só dele; ligam o achado ao popup de regras |

O leiaute segue o `versaoEsquema` da nota: 1.02 com RTC009 e 1.01 com RTC007 ou
sem o campo. Em `mensagem` e `fonte`, `{leiaute}` vira a versão conferida e
`{documentacao}`, a documentação da API com a versão; na nota do 1.01, a tag que
mudou de lugar é trocada pela posição antiga, lida dos leiautes gerados.

```json
{
  "id": "suspensao-exige-processo",
  "campo": "servico[].iss.processoSuspensao",
  "tipo": "obrigatorio",
  "quando": [{ "campo": "servico[].iss.exigibilidade", "em": [6, 7] }]
}
```

| Condição | Verdadeira quando o campo |
|---|---|
| `em`, `foraDe` | Está na lista, ou está preenchido e fora dela. Código com zero à esquerda, pontuação ou como número é o mesmo código |
| `comecaCom`, `naoComecaCom` | Começa, ou está preenchido e não começa, com um dos prefixos. O valor é completado até os 6 dígitos do código do serviço e do indOp |
| `informado` | Está preenchido (`true`) ou vazio (`false`) |
| `igualAoCampo` | Tem o mesmo valor de outro campo da nota |
| `aPartirDe` | Traz data (AAAA-MM-DD) igual ou posterior |

| Tipo | Parâmetros | Confere |
|---|---|---|
| `obrigatorio` | Nenhum | Campo presente e preenchido em cada item da lista |
| `completo` | `campos` | Todos os campos presentes quando o grupo é informado; `tags` segue a ordem de `campos` |
| `proibido`, `aviso` | Nenhum | Campo informado quando a regra vale |
| `digitos` | `quantidade` (número ou lista) | Quantidade de dígitos, ignorando a máscara |
| `formato` | `expressao` | Expressão regular |
| `tamanho` | `minimo`, `maximo` | Quantidade de caracteres |
| `faixa` | `minimo`, `maximo`, `acimaDe` | Valor numérico; `acimaDe` não inclui o próprio valor |
| `enumerado` | `valores` | Valor dentro da lista |
| `limite` | `ate` | Número ou data até o valor de outro campo |
| `umDeles` | `alternativas` | Ao menos um dos campos presente |
| `soUmDeles` | `alternativas` | No máximo um dos campos presente |

Toda regra tem, em `testes/teste-regras.mjs`, um JSON fictício que a dispara e
um que não a dispara. O código citado precisa existir na tag em cada leiaute
declarado, com o mesmo texto oficial quando vale nos dois. Regra que o Anexo I
não diz onde é executada só vira `erro` com a documentação da API.

`apelidos` lista nomes de campo escritos errado com frequência e o nome certo,
para o validador sugerir a correção.

`prazoDoIbsCbs` guarda os prazos do Ato Conjunto RFB/CGIBS nº 4/2026, com a
redação dos nº 7/2026 e nº 27/2026, para o achado "JSON sem o grupo ibscbs". Em
`prazos`, `servicos` traz os prefixos do código do serviço, e vale a primeira
linha que serve; a última, com o prefixo vazio, cobre os demais. `desde` é a data
do serviço, e `simplesNacional`, a do optante fora do regime regular do IBS e da
CBS. O JSON não diz se o optante escolheu o regime regular, e o achado dá as duas
datas. `plataformaDigital` é a dos serviços de plataforma, que o JSON também não
identifica. `orientacao` é o que o Portal informou sobre a rejeição.

Ato novo só muda esse bloco, com a data em `conferidoEm`. Ele não sai no Portal
da NFS-e: confira os [atos conjuntos](https://www.cgibs.gov.br/atos-conjuntos),
no site do Comitê Gestor do IBS, e o
[cronograma da Receita](https://www.gov.br/receitafederal/pt-br/acesso-a-informacao/acoes-e-programas/reforma-tributaria-do-consumo/orientacoes-da-reforma-tributaria/cronograma),
que traz as datas já consolidadas.

> [!CAUTION]
> Regra sem fonte documentada não entra. Nada de conhecimento geral: se não for
> possível apontar o anexo, a documentação, a lib, o script ou o cálculo que a
> sustenta, a regra fica de fora.

## Situação da NT 009

`situacao-nt009.json` guarda, para cada item da Nota Técnica 009, se o Nacional
já aceita, desde quando e o que a API PlugNotas faz com ele. É a única lista de
itens da nota no projeto.

```json
{
  "id": "2.13",
  "item": "2.13",
  "assunto": "Ajuste da base de IBS e CBS no comércio exterior",
  "release": "Release 2",
  "situacao": "producao",
  "restritaDesde": "2026-11-24",
  "producaoDesde": "2026-12-08",
  "previsao": "",
  "plugnotas": { "situacao": "aceito", "detalhe": "Campo valorAjusteBCIBSCBSComExt em servico[].ibscbs." },
  "observacao": "O valor pode ser positivo ou negativo.",
  "fontes": ["cronograma", "nota-tecnica", "xsd-1.02", "plugnotas"],
  "tags": ["NFSe/infNFSe/DPS/infDPS/valores/vAjusteBC/vAjusteBCIBSCBSComExt"]
}
```

| Atributo | Significado |
|---|---|
| `id`, `item` | Identificador único e número na nota técnica. `item` fica vazio no que o cronograma traz fora da nota |
| `situacao` | `producao`, `restrita`, `indisponivel` ou `naoConfirmado`; os rótulos ficam em `situacoes` |
| `restritaDesde`, `producaoDesde` | Data em que entrou em cada ambiente, em `AAAA-MM-DD`; vazio quando não entrou ou quando a fonte não informa |
| `previsao` | Data prevista no cronograma, só para o que ainda não entrou e nunca anterior a `conferidoEm` (há teste). Se o Portal errar a data, `observacao` explica qual vale |
| `plugnotas.situacao` | `aceito`, `recusado`, `naoDepende` ou `naoConfirmado`; os rótulos ficam em `situacoesNoPlugNotas` |
| `fontes` | Ids de `fontes`, no mesmo arquivo, cada uma com endereço, data da página e data da conferência. `aviso`, quando há, é a ressalva do Portal, que a tela e o validador repetem |
| `tags` | Tags ligadas ao item. Caminho completo vale só para a tag; terminado em `/`, vale para o grupo inteiro; nome sem barra vale para toda tag com esse nome. Entre dois itens, vale o caminho mais específico |
| `regras` | Códigos de regra do item cuja tag não pertence a ele |
| `rotas` | Ids de `rotas-nacional.json` afetadas |
| `tabelas` | Tabelas da tela Relação IBS e CBS que o item explica: `indOp`, `atividadesSN` ou `cClassTrib`. A tela mostra a situação e a `observacao` do item em **Avisos sobre estas tabelas** |
| `mudancas` | Tags que mudaram de lugar ou de nome, com o caminho no leiaute 1.01 (`de`) e no 1.02 (`para`). Num grupo, as tags de dentro acompanham quando existem no destino com o mesmo nome. `para` vazio é tag que saiu, e aí `detalhe` explica. `fonte` só quando não for a nota técnica |

`regrasDesligadas` lista as regras que o Portal desligou depois de publicar o
Anexo I: `leiaute`, `regras`, `desde` e `fonte`.

`leiautes` lista os leiautes que a tela do de-para oferece, na ordem do
seletor; o primeiro é o padrão. `rotulo` é o nome do botão, `significado` diz em
que ambiente e com qual `versaoEsquema` o leiaute vale, e `producaoDesde` é a
data a partir da qual valem as regras novas dele, quando a fonte informa.

Só entra o que tiver fonte. O que nenhuma fonte confirma fica como
`naoConfirmado`, com o motivo em `observacao`.

## Release nova da NT 009, passo a passo

Quando o Portal publicar um release, uma versão da nota ou um anexo novo:

1. **Páginas.** Leia o
   [cronograma](https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/atualizacoes-e-implantacoes/cronograma-das-releases-da-nota-tecnica-009),
   as páginas de documentação de produção e de produção restrita e o campo
   `versaoEsquema` da documentação da API. Abra o cronograma no navegador: o
   quadro com as datas não vem no texto extraído da página. Leia também os
   [atos conjuntos](https://www.cgibs.gov.br/atos-conjuntos) e os
   [atos técnicos](https://www.cgibs.gov.br/atos-tecnicos-conjuntos) do Comitê
   Gestor do IBS e da Receita: os prazos do IBS e da CBS saem ali, não no Portal
   da NFS-e, e ficam em `prazoDoIbsCbs`.
2. **Fontes.** Em `fontes/nacional/fontes.json`, troque `arquivo`, `url`,
   `titulo` e `publicadoEm` do papel que mudou e apague o arquivo antigo. No
   anexo VII, o arquivo atual passa ao papel `anexo-vii-anterior`.
   Depois rode, na raiz:

   ```bash
   python ferramentas/atualizar_fontes.py --gravar
   ```

   Sem `--gravar`, o comando só compara cada arquivo com a origem.
3. **Catálogo.** Em `situacao-nt009.json`, atualize `situacao`, as datas,
   `previsao`, `plugnotas` e `observacao` dos itens, as datas em `fontes` e
   `conferidoEm`. Item novo leva também `tags` e `mudancas`.
4. **Geração.** Gere de novo, na raiz:

   ```bash
   python ferramentas/gerar_definicoes.py --anexos fontes/nacional --api <api.json>
   ```

   O `api.json` é público: baixe em `https://docs.plugnotas.com.br/api.json`.
   Confira `leiautes` em `ferramentas/relatorio-geracao.json`: tag nova sem
   item, item liberado fora do XSD e o contrário pedem ajuste no catálogo. O
   que a lib faz com cada campo fica como na última leitura dos insumos
   internos; para atualizar, siga o guia em
   [ferramentas](../ferramentas/README.md#gerar-com-os-insumos-internos).
   Se o anexo VIII mudar o título de uma coluna da tabela de operações não
   onerosas e do exterior, ela aparece sem o ícone que a explica, até o texto
   entrar em `js/colunas-ibscbs.js`.
5. **Testes.** Rode `python testes/teste_fontes.py`,
   `python testes/teste_gerador.py` e `cd testes && npm test`.
6. **Registro.** Anote a mudança no `CHANGELOG.md`.

## Configuração

| Chave de `config.json` | Valor atual | Efeito |
|---|---|---|
| `atualizacaoRemota` | `false` | Leitura das definições direto do GitHub. Desligada porque o repositório é privado |
| `botaoRepositorio` | `false` | Exibe o botão Repositório no cabeçalho, apontando para `repositorio` |
| `repositorio` | vazio | Dono e nome do repositório (`dono/nome`), usados pela leitura remota e pelo botão. Fica vazio enquanto os dois estão desligados, para o site aberto não expor o repositório privado; o teste de segurança cobra |
| `branch`, `pasta` | `main`, `definicoes` | Branch e pasta lidos pela leitura remota |

Religar `atualizacaoRemota` exige incluir `https://raw.githubusercontent.com`
no `connect-src` do `vercel.json`. Sem isso, a CSP bloqueia a leitura e o
painel usa a cópia publicada. O teste de segurança cobra essa ligação.

## Arquivos gerados

`nacional-101.json`, `nacional-102.json`, `plugnotas-nacional.json` e
`ibscbs.json` saem de `ferramentas/gerar_definicoes.py`. Os dois leiautes e as
tabelas do IBS e da CBS usam só as fontes públicas de `fontes/nacional`. O lado
do PlugNotas usa também a documentação pública da API, o que foi guardado da
leitura dos insumos internos e a conferência de notas reais. A próxima geração
sobrescreve qualquer edição manual: para corrigir um conteúdo, corrija a fonte
e gere de novo. O formato de cada arquivo está no
[README das ferramentas](../ferramentas/README.md).

As regras de IBS e CBS de `regras-validacao.json` usam `servico[].ibscbs`, o
lugar que a documentação da API dá ao grupo.

## Checklist antes de publicar

- [ ] O JSON é válido.
- [ ] Nenhum dado real de cliente: CNPJ, razão social, chave de acesso, ID e
      API Key são fictícios ou públicos.
- [ ] Rota nova conferida na documentação do PlugNotas e no teste de contrato.
- [ ] Regra nova com `fonte`.
- [ ] `cd testes && npm test` verde. A varredura de dados sensíveis cobre esta
      pasta.
