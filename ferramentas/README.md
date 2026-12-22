# Ferramentas

Scripts que rodam **fora do site**, na máquina de quem mantém o painel. A pasta
inteira fica fora do deploy (`.vercelignore`).

| Arquivo | Função | Dependências |
|---|---|---|
| [`gerar_definicoes.py`](gerar_definicoes.py) | Gera `definicoes/nacional-101.json`, `nacional-102.json`, `de-para-nacional.json` e `ibscbs.json` | Python 3.10+, openpyxl e, com `--lib`, Node |
| [`leiaute_nacional.py`](leiaute_nacional.py) | Monta os leiautes 1.01 e 1.02 com os XSD, o Anexo I, o Anexo VI e o catálogo de situação | Python, openpyxl |
| [`tabelas_ibscbs.py`](tabelas_ibscbs.py) | Monta as tabelas do IBS e da CBS pelos papéis do manifesto e pelo título das colunas | Python, openpyxl |
| [`atualizar_fontes.py`](atualizar_fontes.py) | Confere se os arquivos de `fontes/nacional` mudaram na origem e, com `--gravar`, baixa a versão nova | Python |
| [`leitura_xsd.py`](leitura_xsd.py) | Lê os esquemas XSD da NFS-e direto do zip do Portal | Python |
| [`leitura_planilhas.py`](leitura_planilhas.py) | Lê o leiaute e as regras do Anexo I e do Anexo VI pelo título das colunas, sem o texto tachado | Python, openpyxl |
| [`documentacao_api.py`](documentacao_api.py) | Lê o `api.json` público da documentação da API: achata o esquema do Nacional e tira das descrições o nome no XML e o que muda na NT 009 | Python |
| [`sondar_lib.py`](sondar_lib.py) | Executa as props da lib com notas sintéticas e descobre o que cada chave faz | Python, Node |
| [`executar_lib.cjs`](executar_lib.cjs) | Carrega as props da lib no Node, com substitutos para as utilidades ausentes | Node |
| [`leitura_da_lib.py`](leitura_da_lib.py) | Lê nas props, sem executá-las, os campos do JSON que a lib usa, inclusive os que a documentação não traz | Python |
| [`leitura_getrps.py`](leitura_getrps.py) | Lê o `getRps.js` sem executá-lo (fonte secundária) | Python |
| [`leitura_componente.py`](leitura_componente.py) | Lê o script e o mapeamento do componente, sem executá-los (apoio) | Python |
| [`conferir_notas.py`](conferir_notas.py) | Compara pares de JSON e XML de notas reais com o de-para | Python, Node |
| [`gerar_manual.py`](gerar_manual.py) | Gera o manual de uso `documentacao.pdf` | Python 3.10+, reportlab, svglib |
| [`expurgar_historico.mjs`](expurgar_historico.mjs) | Prepara, num espelho temporário, o expurgo das versões antigas com dado sensível do histórico do Git; não publica nada | Node, git 2.24+, git-filter-repo 2.47.0 |
| `relatorio-geracao.json` | Cobertura e lacunas da última geração do de-para | Gerado |
| `conferencia-notas.json` | Resultado agregado da última conferência de notas (só nomes e contagens) | Gerado |

## Instalação

```bash
pip install openpyxl reportlab svglib
```

O gerador também precisa do Node (o mesmo dos testes), para executar as props.

## Gerar só com fontes públicas

```bash
python ferramentas/gerar_definicoes.py --anexos fontes/nacional
```

Grava os dois leiautes do Nacional e as tabelas do IBS e da CBS. O
`de-para-nacional.json` fica como na última geração, porque depende da lib.
Não precisa de nenhum insumo interno.

### Leiautes 1.01 e 1.02

`leiaute_nacional.py` acha cada arquivo pelo papel no manifesto
`fontes/nacional/fontes.json` e grava `nacional-101.json` e
`nacional-102.json`, com uma entrada por tag, na ordem do XML:

| Campo | Conteúdo |
|---|---|
| `tag`, `caminho`, `elemento`, `ocorrencia`, `tamanho`, `valores` | Do XSD |
| `titulo`, `descricao`, `notas`, `tipo` | Do Anexo I. Tag que ele não traz fica com a descrição do XSD |
| `regras` | Regras do Anexo I. `execucao` só aparece quando a Sefin não executa a regra (`adn`, `nenhuma` ou `semMarca`); `novidade` compara com o 1.01 (`nova` ou `alterada`), com `codigoAnterior` quando o mesmo texto tinha outro código; `desligadaEm` vem do catálogo |
| `divergencias` | Diferenças entre o XSD e o Anexo I na mesma tag. Vale o XSD |
| `item`, `situacao` | Item da NT 009 e situação da tag, só no 1.02. O código do item na regra aparece quando difere do da tag |
| `outroLeiaute` | Onde a tag está no outro leiaute (`caminhos`, vazio quando não existe lá). `doGrupo` marca o destino que a nota só dá para o grupo inteiro. Na mesma posição, só `ocorrencia`, quando mudou |

- **Situação.** Tag no XSD da produção está em produção; só no XSD da produção
  restrita, só nela; só no Anexo VI, ainda não disponível. Se o catálogo diz
  que o item não foi liberado, vale o catálogo.
- **Anexo VI.** Só entra com o que ainda não está no XSD nem no Anexo I 1.02.
  Regra que está só nele leva `situacao`: `indisponivel` quando trata de tag
  não liberada e `naoConfirmado` nas demais.
- **Regra com caminho diferente.** Vai para a tag de mesmo nome com o caminho
  mais parecido, sem empate, com o caminho da planilha em
  `caminhoNaAbaDeRegras`.

`relatorio-geracao.json`, em `leiautes`, traz o que pede conferência: linha do
Anexo I sem tag no XSD, regra sem tag, tag nova sem item no catálogo, item
liberado fora do XSD e o contrário, tag do 1.01 sem destino no 1.02 e regra
que está só no Anexo VI.

### Tabelas do IBS e da CBS

Cada código de operação (indOp) sai do anexo VII com todas as colunas e com:

| Campo | O que diz | De onde sai |
|---|---|---|
| `novo`, `antes` | Código que não havia, ou valor anterior de cada coluna que mudou | Comparação com o papel `anexo-vii-anterior` |
| `noAnexoC` | Se está na tabela que a documentação de produção lista | Anexo C |
| `noAnexoI` | `mantido`, `entra` ou `sai` na troca da tabela | Aba de códigos de operação do Anexo I 1.02 |

`indOpForaDaTabela` guarda os códigos que só o Anexo C traz. `trocaDoIndOpEm`
fica vazio enquanto o Anexo I deixar a data de corte em branco.

A correlação sai do anexo VIII: `relacoes` é uma lista de
`[item, NBS, atividade no Simples Nacional, indOp, posição em locais, cClassTrib]`,
sem repetição, e os nomes ficam em `itens`, `nbs` e `atividadesSN`. Código com
nomes diferentes na planilha fica com o mais curto, e o caso vai para o
relatório. `regraDosIndOp` é a aba com o indOp das operações não onerosas e do
exterior.

`cst` e `cClassTrib` saem da tabela oficial da SVRS, inteira, com a marca de
NFS-e, as reduções e a vigência. `exigeGrupo` é a coluna "Exige tributação": o
indicador `ind_gIBSCBS`, que a NT 009 (item 2.16) manda usar para saber se
`gIBSCBS` e `cIndOp` se aplicam. cClassTrib do anexo VIII fora da tabela
oficial interrompe a geração.

Aba sem código ou coluna que muda de título interrompe a geração. O que pede
conferência fica em `tabelasDoIbsCbs`, no `relatorio-geracao.json`.

## Gerar o de-para e as tabelas do IBS e da CBS

```bash
python ferramentas/gerar_definicoes.py --anexos fontes/nacional \
  --api <api.json> \
  --lib <pasta props de buildTx2/padrao-NACIONAL> \
  --rps <getRps.js> \
  --script <LoadEnvio.txt> \
  --mapeamento <Mapping.txt> \
  --notas <pasta com pares de notas> \
  --saida definicoes
```

| Parâmetro | Conteúdo | Origem |
|---|---|---|
| `--anexos` | Anexos VI (1.04 e 1.03), VII e VIII e a NT 009 | Públicos, em `fontes/nacional` |
| `--api` | `api.json` que o docs.plugnotas.com.br carrega | Público, baixar em `https://docs.plugnotas.com.br/api.json` |
| `--lib` | Pasta `props` de `buildTx2/padrao-NACIONAL` | Interno |
| `--rps` | `buildTx2/getRps.js` | Interno |
| `--script` | `Scripts/Nacional/LoadEnvio.txt` do componente | Interno, só apoio |
| `--mapeamento` | `Esquemas/Nacional/v1.01/Mapping.txt` do componente | Interno, só apoio |
| `--notas` | Pasta com pares `<nome>.json` (JSON de emissão) e `<nome>.xml` (DPS gerada) | Interno e sensível |
| `--saida` | Pasta de destino dos JSON (`definicoes`) | |

Sem `--notas`, vale o último `conferencia-notas.json`. O uso completo está em
`python ferramentas/gerar_definicoes.py --help`.

> [!IMPORTANT]
> Lib, getRps, script, mapeamento e notas são **internos**. Entram só por
> parâmetro, de uma pasta fora do repositório, e nunca vão para o Git. O
> de-para guarda nomes de campo, números de linha e tabelas de valores; o
> relatório da conferência guarda só nomes de tag, nomes de campo documentados
> ou lidos pela lib, a versão da DPS, o `verAplic` e contagens. Nenhum valor de
> nota sai da máquina.

### Como a cadeia é montada

```mermaid
flowchart LR
    JSON["Campo do JSON<br/>(documentação da API)"] -- "props da lib<br/>(sondagem)" --> Chave["Chave da lib<br/>e conversão"]
    Chave -- "conferência de notas,<br/>documentação ou<br/>componente (apoio)" --> Tag["Tag do anexo VI<br/>e regras"]
    Tag -- "NT 009" --> Anterior["Caminho no<br/>leiaute anterior"]
```

1. **Documentação da API** (`documentacao_api.py`). Achata o esquema
   `dadosNfseNacional` em caminhos (`servico[].iss.aliquota`), com tipo,
   tamanho, valores aceitos, padrão e o nome no XML que a descrição cita. Da
   descrição saem também as marcas da NT 009, sem lista digitada, e a marca de
   um grupo vale para tudo o que está dentro dele:

   | Marca | O que a documentação diz |
   |---|---|
   | `naoAceito` | Ainda não aceito pelo ambiente nacional, com o item, a previsão e, em `exceto`, os valores que já são aceitos |
   | `liberado` | Aceito, com o item e as datas na homologação e na produção |
   | `soComRtc009` | Sem RTC009, a API ignora o campo, sem erro |
   | `valoresSoComRtc009` | Valores que a API recusa sem RTC009 |
   | `recusadoComRtc009` | Com RTC009, a API recusa o campo: em `quando`, só acima de zero ou diferente de zero; em `substitutos`, os campos que o texto manda usar |
2. **Sondagem das props** (`sondar_lib.py` e `executar_lib.cjs`). Monta notas
   sintéticas com um valor sentinela em cada campo documentado, varia um campo
   por vez, sem e com `versaoEsquema` RTC007, e observa a saída de cada chave.
   Daí saem a origem, a cópia direta, o arredondamento, a data, a concatenação,
   a soma, as tabelas de conversão, as condições e os campos que a lib só lê
   como número. `formatRounding` e `formatDate` não estão nos insumos e são
   substituídos: o arredondamento sai como "regra não confirmada".
3. **getRps.js** (`leitura_getrps.py`). Leitura estática, só para tags que as
   props não cobrem (datas, série, número, substituição). Nas funções com ramos
   por padrão, vale o último retorno. Uso no Nacional não confirmado.
4. **Ponte da chave para a tag.** Em ordem de força: conferência de notas,
   citação na documentação da API, nomes do script e do mapeamento do
   componente (só apoio) e, para chaves com tabela de códigos, nome da chave e
   códigos aceitos pela tag.
5. **Conferência de notas** (`conferir_notas.py`). Para cada tag do XML,
   compara o valor com os campos do JSON e com a saída da lib aplicada à mesma
   nota. Compara só quando o campo de origem está no JSON (a API completa o
   prestador pelo cadastro e calcula valores antes da lib).
6. **Leiaute anterior.** O XML gerado hoje segue o anexo VI 1.03. As mudanças
   de caminho para o 1.04 vêm dos itens 2.2, 2.3, 2.6 e 2.7 da NT 009
   (`EQUIVALENCIAS_DA_NT009`); uma equivalência só vale se o destino existir no
   anexo 1.04.

### Formato 3 do de-para

Cada tag da DPS traz `plugnotas` com:

| Campo | Conteúdo |
|---|---|
| `situacao` | `preenchida`, `semCampoJson` (fixo, numeração ou cadastro), `camposPrefeitura` (só pelos campos da prefeitura, via `@`) ou `semOrigem` |
| `json`, `jsonCopiaDireta` | Campos do JSON; os de cópia direta recebem a conferência de tamanho e tipo no validador |
| `origens` | Fonte (`lib`, `getRps` ou `json`), chave, arquivo e linha, campos com modo e condições, tabelas, `ligacao` e `notas` da conferência |
| `documentacao` | O que a documentação da API diz de cada campo |
| `inconsistencias` | Tipo, texto e fontes; na tela, viram o aviso discreto |
| `caminhoNoXmlGerado` | Caminho da tag no XML gerado hoje, quando difere do anexo 1.04 |
| `apoio` | Origens do componente e do getRps que não viraram principais, campos do TX2, mapeamento e linhas do script |

A entrada também pode trazer `leiauteAnterior`, com o caminho no anexo 1.03 e o
item da NT 009.

### Como o gerador decide

| Tema | Função | Regra |
|---|---|---|
| Descoberta nas notas | `escolher_descobertas` | Valor longo: fica o candidato igual em todas as notas e presente no maior número delas. Código curto (até 2 caracteres): só com nome parecido com a tag (`semelhanca`, sem palavras genéricas como "tipo") e em pelo menos 3 notas, ou com semelhança forte |
| Domínio | `dentro_do_dominio` | Chave com tabela só liga a tag cujos códigos no anexo VI cobrem todas as saídas |
| Bloqueio da descoberta | `decidir` | Não procura candidatos novos quando uma chave da lib proposta já foi confirmada |
| Fonte principal | `decidir` | Com origem na lib, getRps e JSON que leem outro campo vão para `apoio` e geram inconsistência |
| Cópia direta | `manter_copia_direta_so_com_tag_unica` | Só quando o campo alimenta uma única tag (ex.: `prestador.cpfCnpj` alimenta CPF e CNPJ e fica sem) |
| Campo documentado não lido | `campo_documentado_para` | Campo fora da documentação ganha o par documentado do mesmo grupo cuja descrição começa pelo título da tag |
| Título da tag | `titulo_da_descricao` | Trecho da descrição do anexo antes dos dois pontos ou a primeira frase, sem a lista de códigos, cortado em 120 caracteres |
| Caminhos da aba de regras | `aproximar_caminho` | Regra cujo caminho difere do leiaute é ligada à tag de mesmo nome mais parecida, sem empate, e marcada com `caminhoNaAbaDeRegras` |

### Leitura do script do componente (apoio)

`ler_script` liga cada campo do dataset aos campos do TX2 que determinam seu
valor (`direto`, `calculado` ou `condicao`), acompanhando os blocos `begin`,
`case` e `try`. Aceita cabeçalhos de `if` e `case` em várias linhas e compara
nomes sem diferenciar maiúsculas, como o `FindField` do componente. A
conferência de notas mostrou que o XML do PlugNotas não sai desse script
(`verAplic` diferente e chaves que o script não lê), por isso ele só serve de
ponte de nomes.

## Conferir notas isoladamente

```bash
python ferramentas/conferir_notas.py --notas <pasta> --lib <pasta props> --api <api.json> --saida <arquivo fora do repositório>
```

Mostra, por tag, os candidatos e as contagens, sem valores. Use para investigar
uma divergência antes de gerar de novo.

## Trocar um anexo por versão nova

1. Siga o passo a passo de release nova em
   [definicoes](../definicoes/README.md#release-nova-da-nt-009-passo-a-passo):
   manifesto, catálogo e geração. Coluna que muda de título interrompe a
   leitura com o nome da aba e da coluna.
2. No anexo VII, passe antes o arquivo atual para o papel `anexo-vii-anterior`:
   é dele que sai o que mudou.
3. No anexo VI 1.04 do de-para, ajuste também o nome no topo do gerador e, se
   o leiaute mudou de caminho, `EQUIVALENCIAS_DA_NT009`.
4. Gere de novo. Para o de-para, com todos os parâmetros.
5. Confira com `python testes/teste_fontes.py`, `python testes/teste_gerador.py`
   e `cd testes && npm test`.

## Gerar o manual

```bash
python ferramentas/gerar_manual.py
```

Regrava o `documentacao.pdf` na raiz. O texto do manual fica no próprio script;
ao mudar um comportamento visível, atualize o texto e gere de novo. A varredura
de dados sensíveis também lê o texto do PDF.

## Expurgar o histórico do Git

```bash
python -m pip install git-filter-repo==2.47.0
node ferramentas/expurgar_historico.mjs <endereço do repositório no GitHub>
```

Só o Hugo roda com o endereço do GitHub, porque o passo seguinte é um push
forçado. O roteiro completo, com o que fazer antes e depois, fica em
`docs/governanca/dados-e-lgpd.md` (seção "Histórico do Git"). A ferramenta:

1. faz um clone espelho novo (`--no-local --mirror`) numa pasta temporária;
2. varre arquivos e mensagens de commit com `testes/historico.mjs`, a mesma
   varredura do `teste-historico.mjs`, e para se houver dado num PDF, arquivo
   de chave fora de `testes/certificados/` ou achado sem posição exata;
3. grava as substituições (`literal:<valor>==>VALOR_REMOVIDO`) num arquivo
   temporário com permissão só do dono, fora do repositório, apagado no fim;
4. roda `git filter-repo --sensitive-data-removal`, que remove
   `testes/certificados/` e troca os valores nos arquivos (`--replace-text`) e
   nas mensagens (`--replace-message`), sem `--force`: a trava de clone novo
   do filter-repo continua valendo;
5. confere o espelho: nenhum achado nem arquivo de chave, nenhum branch ou tag
   a menos, e a mesma árvore nos branches que não tinham dado na versão atual;
6. mostra o comando `push --force --mirror` e os dados do chamado ao suporte
   do GitHub (pull requests afetados e primeiros commits alterados).

Com a pasta de um clone no lugar do endereço, serve de ensaio: o espelho fica
sem o remote `origin`, para nenhum push voltar ao clone de origem. A nota do
filter-repo sobre apagar branches fora de `refs/remotes` não vale para o
espelho, em que esses branches são os que vão para o GitHub.
