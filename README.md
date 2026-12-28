<div align="center">

<img src="assets/favicon.svg" alt="" width="72" height="72" />

# Painel Técnico NFS-e

**A ferramenta de trabalho da Consultoria Técnica NFS-e da TecnoSpeed (PlugNotas).**

Operações em lote na API PlugNotas, consultas ao Ambiente Nacional da NFS-e,
de-para do XML do Nacional, relação IBS e CBS e validação do JSON de emissão,
num único painel que roda no navegador.

![Versão](https://img.shields.io/badge/vers%C3%A3o-4.8.0-4f46e5)
![Node](https://img.shields.io/badge/node-24.x-339933?logo=node.js&logoColor=white)
![Hospedagem](https://img.shields.io/badge/hospedagem-Vercel%20gru1-000000?logo=vercel&logoColor=white)
![Build](https://img.shields.io/badge/build-nenhum-6b7280)
![Uso](https://img.shields.io/badge/uso-interno-b91c1c)

[Visão geral](#visão-geral) ·
[Funcionalidades](#funcionalidades) ·
[Arquitetura](#arquitetura) ·
[Primeiros passos](#primeiros-passos) ·
[Testes](#testes) ·
[Publicação](#publicação) ·
[Segurança](#segurança) ·
[Governança](#governança)

</div>

---

## Sumário

- [Visão geral](#visão-geral)
- [Funcionalidades](#funcionalidades)
- [Arquitetura](#arquitetura)
- [Primeiros passos](#primeiros-passos)
- [Testes](#testes)
- [Definições e catálogos](#definições-e-catálogos)
- [Regenerar o de-para e as tabelas do IBS e da CBS](#regenerar-o-de-para-e-as-tabelas-do-ibs-e-da-cbs)
- [Publicação](#publicação)
- [Segurança](#segurança)
- [Governança](#governança)
- [Estrutura do repositório](#estrutura-do-repositório)
- [Limitações conhecidas](#limitações-conhecidas)
- [Contribuição](#contribuição)
- [Documentação relacionada](#documentação-relacionada)

## Visão geral

O Painel Técnico NFS-e reúne, numa só ferramenta, o que o consultor usa no
suporte técnico de NFS-e:

| Objetivo | Como o painel resolve |
|---|---|
| Executar rotas do PlugNotas em lote | Uma tela por rota, com lista de IDs, execução em paralelo e retorno completo |
| Consultar o Ambiente Nacional (ADN e Sefin) | Repasse próprio para o gov.br, com o certificado A1 do consultor |
| Entender o XML do Nacional | De-para de cada tag dos leiautes 1.01 e 1.02, com regras de negócio e o campo do PlugNotas que a preenche |
| Acompanhar a NT 009 | Situação de cada item na produção, na produção restrita e no PlugNotas, com fonte e data |
| Classificar IBS e CBS | Relação entre item da LC 116, NBS, indOp, CST e cClassTrib (anexos VII e VIII e tabela oficial) |
| Evitar rejeições | Validador do JSON de emissão, pelo leiaute do `versaoEsquema`, com a fonte de cada achado |

**Público:** consultores internos da TecnoSpeed. Não é um produto para o
cliente final.

**Princípios do projeto**

- **A API Key não passa pelo servidor.** O navegador chama a API PlugNotas
  direto. Só os perfis salvos ficam gravados no navegador, cifrados com uma
  chave que o próprio navegador cria; a chave digitada sem perfil fica só na
  aba aberta.
- **Nada é afirmado sem fonte.** Toda regra, limite ou mensagem vem de um
  documento: XSD, anexos e notas técnicas do Nacional, documentação do
  PlugNotas, lib, script ou cálculo sobre o JSON.
- **Simplicidade.** HTML, CSS e JavaScript em módulos ES, sem framework, sem
  build e sem banco de dados. O único backend é o repasse do Nacional.

## Funcionalidades

### Rotas do PlugNotas

| Grupo | Telas |
|---|---|
| **Notas** | Resolve em lote (situação conferida antes e depois); consulta por ID, idIntegracao ou período, com consulta completa pelo ID; download de XML e PDF, regeração de PDF e reenvio por e-mail; cancelamento e status do cancelamento, eventos, sincronização e interrupção |
| **Empresa** | Cadastro (por CNPJ, todas da conta e logotipo), webhook da empresa ou da organização (com envio de teste) e certificados |

- Listas de IDs coladas, digitadas ou importadas de CSV ou TXT, com os
  repetidos removidos.
- Execução em paralelo, com barra de progresso, cancelamento e exportação em
  CSV.
- O cartão **Retorno** mostra a resposta crua: corpo, status HTTP, tipo do
  conteúdo, tempo e URL chamada.
- Rotas que alteram dados aparecem marcadas no menu e pedem confirmação.
- O **Resolve** faz novas tentativas em falhas temporárias, respeita
  `Retry-After`, espera os eventos do emissor Nacional e fecha cada nota com
  um desfecho claro (Resolvido, Continua rejeitada, Cancelado e outros).
- Campos com formato definido são preenchidos com a máscara enquanto o
  consultor digita: código de tributação (`00.00.00.000`), CPF, CNPJ e código
  IBGE. Valor incompleto é recusado antes de chamar a API.

### Ambiente Nacional

- Consultas ao ADN e à Sefin: convênio, alíquota e serviços do município,
  benefício, CNC, NFS-e por chave e DPS, em produção ou produção restrita. O
  DANFSe saiu porque o Nacional desativou essa API em 03/08/2026; o documento
  sai pela Consulta Pública, pelo Portal do Contribuinte ou pelo Painel
  Municipal.
- A produção tem dois ambientes desde 08/12/2026: o 1, com o leiaute 1.01, e o
  2, com o 1.02 da NT 009. NFS-e por chave e DPS começam pelo 1 e, se ele não
  encontrar a nota, seguem para o 2, onde fica a emitida com `RTC009`. Com
  letras no identificador, a consulta vai direto ao 2. O cartão **Retorno**
  mostra a resposta de cada ambiente consultado.
- **As consultas exigem certificado digital.** O consultor carrega um A1
  ICP-Brasil (`.pfx` ou `.p12`) e a senha na tela. Serve o de qualquer CNPJ,
  menos na DPS: ali o Nacional só devolve a chave da nota ao prestador, ao
  tomador ou ao intermediário. O arquivo e a senha são lidos no navegador; só a
  chave e a cadeia seguem para o repasse, a cada consulta, sem serem guardadas.

### Conhecimento do XML e da reforma tributária

- **De-para do Nacional:** todas as tags dos leiautes 1.01 e 1.02 (NT 009), à
  escolha na tela, com nome, ordem e ocorrência do XSD e regras do Anexo I. A
  busca aceita tag, descrição, caminho, código de rejeição (ex.: `E0580`) ou
  campo do JSON. O popup de cada tag traz a descrição, o campo do JSON que a
  preenche, as rejeições (fechadas, com código e resumo; a do código buscado já
  vem aberta), a situação na NT 009 e a posição no outro leiaute. Dá para copiar
  o popup inteiro ou uma rejeição só.
- **Situação da NT 009:** o que cada item da nota já permite na produção, na
  produção restrita e no PlugNotas, com release, datas e fontes. O mesmo
  indicativo aparece no de-para, na relação IBS e CBS, no validador e nas
  consultas da Sefin.
- **Relação IBS e CBS:** pesquisa por item da LC 116, por indOp ou por CST e
  cClassTrib, cada código com a descrição da tabela oficial e cada coluna com o
  significado dela. Mostra o que mudou na tabela de indOp, onde cada código
  aparece e quando `gIBSCBS` e `cIndOp` se aplicam ao CST. Os avisos sobre as
  tabelas ficam recolhidos abaixo da busca.
- **Validador de JSON:** confere o corpo do `POST /nfse` no próprio navegador,
  pelo leiaute do `versaoEsquema` de cada nota (1.02 com `RTC009`, 1.01 com
  `RTC007` ou sem o campo) e pelo ambiente da empresa. Aponta o campo que a
  NT 009 substituiu, o que ainda não é aceito e o que a API ignora. Cada achado
  cita a fonte e liga as tags afetadas ao popup de cada uma.

### Recursos da interface

- Padrão visual do design system da TecnoSpeed, com tema claro e escuro e a cor
  da marca. No celular, o menu vira gaveta aberta por um botão flutuante.
- Painel de **Logs** da sessão, com identificação do consultor e exportação em
  TXT.
- Perfis de API Key por apelido, gravados no navegador e cifrados
  automaticamente, sem senha, para alternar entre contas sem digitar a chave
  de novo.
- Manual de uso em PDF no botão **Documentação**.

## Arquitetura

```mermaid
flowchart LR
    subgraph Navegador["Navegador do consultor"]
        UI["Site estático<br/>HTML, CSS e JS em módulos ES"]
        A1["Leitura do A1<br/>(node-forge)"]
    end

    subgraph Vercel["Vercel (região gru1)"]
        Proxy["/api/proxy<br/>repasse do Nacional"]
        Saude["/api/saude<br/>verificação de saúde"]
    end

    PlugNotas["API PlugNotas<br/>api.plugnotas.com.br"]
    Nacional["Ambiente Nacional<br/>ADN e Sefin (gov.br)"]

    UI -- "API Key, direto do navegador" --> PlugNotas
    UI -- "POST com URL e certificado em PEM" --> Proxy
    A1 --> UI
    Proxy -- "mTLS com o A1" --> Nacional
```

| Camada | Tecnologia |
|---|---|
| Front-end | HTML, CSS e JavaScript em módulos ES nativos, sem framework e sem build |
| Funções | Node.js 24 na Vercel, região `gru1` (São Paulo) |
| Biblioteca no navegador | node-forge 1.4.4, vendorizado e carregado com SRI só para ler o A1 |
| Fonte | Quicksand, servida pelo próprio site |
| Dados | JSON versionados em `definicoes/` |
| Ferramentas | Python 3.10+ (openpyxl, reportlab e svglib), fora do site |
| Testes | Node com jsdom e node-forge; Python com openpyxl |

**Telas guiadas por catálogo.** Cada rota de `definicoes/rotas.json` e
`definicoes/rotas-nacional.json` vira item de menu e tela, sem código novo. O
código de cada tela é carregado só quando ela é aberta.

**Por que um repasse?** O navegador não consegue chamar o gov.br direto (não
há CORS), e o Nacional exige certificado de cliente na conexão. O repasse
aceita só as consultas do catálogo, por POST e com certificado, e não guarda
nada.

## Primeiros passos

### Requisitos

- [Node.js 24](https://nodejs.org/) para os testes e o servidor local.
- Python 3.10 ou mais novo, só para regenerar as definições e o manual.
- Chrome ou Edge, para a verificação de CSP no navegador.

### Executar localmente

```bash
git clone https://github.com/hugozuin/painel-tecnico-nfse.git
cd painel-tecnico-nfse

# servidor estático na porta 3500
npm run dev
```

Abra `http://localhost:3500`. No servidor estático, as telas do Nacional não
funcionam, porque dependem da função `api/proxy`. Para testá-las localmente,
use a CLI da Vercel (exige login e vínculo com o projeto):

```bash
npx vercel dev
```

No Windows, o `iniciar.bat` (fora do Git) confere o Node.js, sobe o servidor e
abre o navegador.

### Preparar o ambiente de desenvolvimento

```bash
cd testes && npm install        # dependências dos testes e gancho pre-push, uma vez
```

O `npm install` também liga o gancho `.githooks/pre-push` (script `prepare`),
que roda o `npm test` antes de cada push. Quem instalar com `--ignore-scripts`
liga à mão com `git config core.hooksPath .githooks`.

## Testes

```bash
cd testes
npm test                  # todas as suítes
npm run test:detalhes     # cada verificação, uma por linha
npm run verificar:csp     # CSP, SRI e cifra dos perfis num Chrome ou Edge real
```

```bash
python testes/teste_fontes.py     # leiautes e tabelas conferidos contra os XSD e os anexos
python testes/teste_gerador.py    # ferramentas do de-para, com insumos fictícios
```

São 19 suítes Node, com cerca de 1.700 verificações, entre elas:

| Área | O que é garantido |
|---|---|
| Segurança | Destino da API Key, perfis só cifrados no navegador, com a chave não exportável e separada deles, cabeçalhos, entrada e saída do repasse, A1 sem vestígio no navegador, CSV sem fórmula, varredura de dados sensíveis no código e em todo o histórico do Git, limites do assistente de IA |
| Contrato | Rotas conferidas na documentação do PlugNotas e todo o catálogo conferido por teste genérico |
| Validador | Toda regra com um JSON fictício que a dispara e outro que não, nos dois leiautes, e nove notas completas com a lista inteira de achados |
| NT 009 | Catálogo com fonte, datas coerentes com a situação e tags que existem no leiaute |
| Interface | A aplicação montada no jsdom, tela a tela, e o popup de cada tag dos dois leiautes |
| Padrões | Sem comentários no código, sem `innerHTML` e afins, tela sem importar outra tela, núcleo sem DOM, gancho `pre-push` ligado, pipelines com actions fixadas por SHA e só leitura |
| Desempenho | JS da abertura até 49 KB com gzip; buscas e validação dentro do orçamento |

O GitHub Actions (`.github/workflows/verificacao.yml`) roda o `npm test`, o
`npm audit` e os testes Python a cada push e pull request. O `.gitlab-ci.yml`
deixa o mesmo pipeline pronto para o GitLab corporativo, com SAST e detecção
de segredos.

O guia completo das suítes está em [`testes/README.md`](testes/README.md).

## Definições e catálogos

O comportamento das telas vem dos arquivos de `definicoes/`:

| Arquivo | Conteúdo | Origem |
|---|---|---|
| `rotas.json` | Catálogo das rotas do PlugNotas | Escrito à mão |
| `rotas-nacional.json` | Catálogo das consultas do Nacional | Escrito à mão |
| `regras-validacao.json` | Regras declarativas do validador, cada uma com fonte, e os prazos do IBS e da CBS | Escrito à mão |
| `situacao-nt009.json` | Situação de cada item da NT 009, com fontes e datas | Escrito à mão |
| `config.json` | Leitura remota e botão Repositório | Escrito à mão |
| `nacional-101.json`, `nacional-102.json` | Leiautes 1.01 e 1.02 do Nacional: tags, posições e regras | Gerado |
| `plugnotas-nacional.json` | Campo do JSON do PlugNotas que preenche cada tag da DPS | Gerado |
| `ibscbs.json` | Tabelas do IBS e da CBS (anexos VII e VIII, Anexo C, Anexo I e tabela de CST e cClassTrib) | Gerado |

Uma rota nova entra no catálogo, sem código novo:

```json
{
  "id": "email",
  "grupo": "Notas",
  "titulo": "Envio de e-mail",
  "metodo": "POST",
  "caminho": "/nfse/email/{item}",
  "entrada": { "tipo": "lote", "rotulo": "IDs das notas" },
  "campos": [
    { "id": "destinatarios", "rotulo": "Destinatários", "tipo": "lista", "obrigatorio": true, "destino": "corpo.destinatarios" }
  ],
  "resultado": { "tipo": "mensagem" },
  "sensivel": true,
  "confirmar": "Um e-mail será enviado para os destinatários informados."
}
```

A referência de todos os atributos está em
[`definicoes/README.md`](definicoes/README.md).

## Regenerar o de-para e as tabelas do IBS e da CBS

```bash
pip install openpyxl

# confere se algum arquivo do Portal mudou; com --gravar, baixa a versão nova
python ferramentas/atualizar_fontes.py

# só com fontes públicas (baixe o api.json em https://docs.plugnotas.com.br/api.json)
python ferramentas/gerar_definicoes.py --anexos fontes/nacional --api <api.json>
```

O XSD dá nome, ordem, tipo e ocorrência de cada tag; o Anexo I, as regras e os
códigos de rejeição; a NT 009 e o anexo VI, o que ainda vem; o `api.json`, o
lado do PlugNotas. Divergência entre eles aparece na tela, e as lacunas da
última geração ficam em `ferramentas/relatorio-geracao.json`. Quando não há
fonte para o campo que preenche uma tag, a tela diz que ele não foi
identificado, em vez de supor.

A leitura da lib, das notas e do componente é um passo à parte, que só quem tem
esses insumos roda. O passo a passo para uma release nova da NT 009 está em
[`definicoes/README.md`](definicoes/README.md#release-nova-da-nt-009-passo-a-passo).

> [!IMPORTANT]
> Os insumos internos do PlugNotas (lib, `getRps.js`, `Mapping.json`, script e
> mapeamento do componente e notas reais) entram no gerador só por parâmetro e
> **nunca** vão para o repositório. O JSON publicado guarda nomes de campo,
> números de linha e tabelas de valores, nunca trechos de código.

Parâmetros, formato dos arquivos e regras do gerador em
[`ferramentas/README.md`](ferramentas/README.md). Para o manual em PDF:
`python ferramentas/gerar_manual.py`.

## Publicação

| Item | Configuração |
|---|---|
| Plataforma | Vercel, Framework Preset **Other**, sem comando de build e sem variáveis de ambiente |
| Deploy | Automático a cada commit no `main`, em cerca de um minuto; se falhar, o anterior continua no ar |
| Proteção | Produção aberta, sem login. As prévias de outros branches também abrem sem login (conferido em 23/12/2026), embora a decisão seja protegê-las com Deployment Protection em **Standard Protection**: pendência na seção 9 do `CLAUDE.md` |
| Funções | `api/proxy.js` e `api/saude.js`, Node 24, região `gru1` |
| Fora do site | Gerador, anexos, testes, documentação e READMEs (`.vercelignore`) |

Depois de cada deploy, confira a saúde e os cabeçalhos:

```bash
curl -s https://painel-tecnico-nfse.vercel.app/api/saude
curl -sI https://painel-tecnico-nfse.vercel.app/
```

A resposta esperada da saúde é `{"situacao":"ok","versao":"<versão do package.json>"}`.
O procedimento de recuperação está em
[`docs/governanca/operacao.md`](docs/governanca/operacao.md).

## Segurança

| Tema | Controle |
|---|---|
| **API Key** | Vai só para `https://api.plugnotas.com.br`; outro destino é recusado antes do `fetch`. Os perfis ficam no `localStorage`, cifrados com AES-GCM por uma chave que o navegador cria, não exportável e guardada no IndexedDB, até serem apagados na tela ou até a limpeza dos dados do navegador. Quem usa o mesmo navegador consegue usar os perfis (exceção E5). A chave de um perfil carregado fica só na memória da aba; a digitada sem perfil fica só no `sessionStorage` da aba |
| **Certificado A1** | Lido no navegador; a senha nunca sai dele e é apagada do campo depois de cada leitura. Nada é persistido |
| **Repasse** | Só `https`, só os domínios do ADN e da Sefin na porta padrão, só os caminhos e parâmetros do catálogo do Nacional, só POST em JSON, pedido de navegador vindo de outro site recusado (cliente fora do navegador, como curl, passa), corpo até 64 KB, certificado obrigatório com o PEM conferido, TLS 1.2 ou superior, prazo de 30 s, resposta até 4 MB. Toda resposta sai com CSP `sandbox`, `nosniff`, `no-store` e CORP `same-origin` |
| **Log** | Uma linha JSON por consulta ao repasse, sem corpo, identificadores, chave ou certificado; no log da sessão, o CPF do e-CPF e o CPF e o e-mail das mensagens de erro da API saem mascarados |
| **Exportação** | No CSV, texto que começa com `=`, `+`, `-` ou `@` (também na largura total), tabulação ou retorno de carro ganha um apóstrofo, para a planilha não executar fórmula; números saem como estão |
| **Cabeçalhos** | CSP estrita (tudo do próprio site, conexões só com o site e a API PlugNotas), Permissions-Policy, COOP e `X-Robots-Tag: noindex, nofollow` |
| **DOM** | Sem `innerHTML`, `eval` e afins; tudo por `textContent` |
| **Dependências** | Nada de CDN; bibliotecas vendorizadas com versão fixa, licença e SRI |
| **Sigilo** | Varredura automática de IDs, CNPJs, CPFs, chaves e tokens em todo o repositório e em todas as versões do histórico do Git |
| **Pipeline** | GitHub Actions com actions fixadas por SHA, permissão só de leitura e `npm audit`; gancho `pre-push` ligado pelo `npm install` |
| **Assistente de IA** | `.claude/settings.json` nega ao Claude Code a leitura de certificados, chaves e insumos internos, a publicação externa, o push no `main`, o push forçado e o deploy pela CLI, e pede confirmação para todo push. As regras comparam o texto do comando ou o caminho lido e reduzem o risco sem ser barreira; o que segura a publicação é a confirmação humana, o gancho `pre-push` e o pipeline (`docs/governanca/operacao.md`) |

Os requisitos completos estão nas seções 6 e 11 do [`CLAUDE.md`](CLAUDE.md).

> [!NOTE]
> Não há limitador por IP no código do repasse. A proteção recomendada é uma
> regra de rate limit no firewall (WAF) da Vercel para `/api/proxy`.

## Governança

Pelas políticas corporativas, o painel é classificado como **Aplicação
crítica**: executa ações fiscais na API de produção, fica exposto na internet e
usa credenciais de clientes.

A ficha da aplicação, o checklist por etapa, o inventário de dados e LGPD, a
operação e as exceções em aberto estão em
[`docs/governanca/`](docs/governanca/README.md).

## Estrutura do repositório

```
.
├── index.html            estrutura da página, cabeçalho, menu e modais
├── styles.css            tema claro e escuro com os tokens da marca
├── assets/               logotipos, favicon e vendor/ (forge, Quicksand e licenças)
├── js/
│   ├── app.js            catálogo de telas, menu, roteamento e logs
│   ├── plugnotas.js      cliente HTTP da API PlugNotas
│   ├── fluxo-resolve.js  regras, tentativas e orquestração do Resolve
│   ├── registro.js       histórico de logs da sessão, sem DOM
│   ├── credencial.js     API Key e perfis salvos
│   ├── perfis.js         cifra dos perfis (Web Crypto), sem DOM
│   ├── chave-dos-perfis.js  chave que cifra os perfis, guardada no IndexedDB
│   ├── certificado.js    leitura do A1 no navegador
│   ├── mascaras.js       máscaras dos campos do catálogo
│   ├── leiautes.js       leiautes 1.01 e 1.02 junto do lado do PlugNotas
│   ├── situacao.js       distintivo e popup da situação da NT 009
│   ├── analise/          uma conferência do validador por módulo
│   └── telas/            telas de rota, Resolve, Nacional, de-para, situação, IBS e CBS e validador
├── api/
│   ├── proxy.js          repasse das consultas do Nacional
│   └── saude.js          verificação de saúde
├── definicoes/           catálogos, regras, de-para e tabelas do IBS e da CBS
├── fontes/nacional/      XSD, anexos e NT 009 do Portal, com manifesto (públicos)
├── ferramentas/          gerador das definições e do manual
├── testes/               suítes Node, conferência das planilhas e verificação no navegador
├── docs/governanca/      ficha, checklist, dados e LGPD, operação e exceções
├── .github/workflows/    pipeline de verificação (GitHub Actions)
├── .gitlab-ci.yml        o mesmo pipeline para o GitLab, com SAST e detecção de segredos
├── .githooks/pre-push    roda o npm test antes de cada push
├── .claude/settings.json limites do assistente de IA neste repositório
├── CHANGELOG.md          histórico de versões
└── documentacao.pdf      manual de uso
```

## Limitações conhecidas

- **Lado do PlugNotas no 1.02.** Vem da documentação da API e do que valia no
  1.01, porque a lib ainda não foi lida com `RTC009`. Parte das ligações sai
  dos nomes do componente; o popup diz de onde veio cada uma.
- **Alcance do validador.** Regras que dependem de parametrização municipal, de
  cadastro no ADN ou de outra nota aparecem no popup, mas não são conferidas.
- **CNPJ alfanumérico.** O Nacional já aceita, mas a documentação da API não
  confirma o uso na NFS-e. Os campos do painel seguem só com dígitos.

## Contribuição

1. Leia o [`CLAUDE.md`](CLAUDE.md): arquitetura, requisitos de segurança,
   padrões de código e decisões registradas.
2. Código, textos e mensagens de commit em português; nomes descritivos e sem
   comentários no código.
3. Branch com nome que diz o que ela faz, no padrão
   [Conventional Branch](https://conventional-branch.github.io/) (ex.:
   `feature/nt009-ambiente-2-e-parametros-municipais`), e commits pequenos, com
   mensagem no imperativo (ex.: "Adiciona CSP no vercel.json").
4. `npm test` verde antes de cada commit. Todo defeito corrigido ganha um teste
   que falha no código antigo.
5. Rota nova ou alterada é conferida antes na
   [documentação do PlugNotas](https://docs.plugnotas.com.br) e entra no teste
   de contrato.
6. Siga as regras permanentes de segurança e uso de IA da seção 11 do
   [`CLAUDE.md`](CLAUDE.md).

> [!WARNING]
> Todo commit no `main` vai ao ar. Nunca use IDs, CNPJs, chaves de acesso ou
> API Keys reais em código, catálogos, exemplos ou testes.

## Documentação relacionada

| Documento | Conteúdo |
|---|---|
| [`CLAUDE.md`](CLAUDE.md) | Referência técnica completa: arquitetura, segurança, padrões e decisões |
| [`CHANGELOG.md`](CHANGELOG.md) | Histórico de versões |
| [`definicoes/README.md`](definicoes/README.md) | Como alimentar os catálogos e as regras |
| [`ferramentas/README.md`](ferramentas/README.md) | Gerador das definições e do manual |
| [`testes/README.md`](testes/README.md) | Guia das suítes de teste |
| [`docs/governanca/`](docs/governanca/README.md) | Governança, dados e LGPD, operação e exceções |
| `documentacao.pdf` | Manual de uso para o consultor |

---

<div align="center">

**Painel Técnico NFS-e · Consultoria Técnica NFS-e** · TecnoSpeed<br/>
<sub>Desenvolvido por Hugo Zuin · Uso interno, código proprietário</sub>

</div>
