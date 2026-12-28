# Ferramentas

Scripts que rodam **fora do site**, na máquina de quem mantém o painel. A pasta
inteira fica fora do deploy (`.vercelignore`).

| Arquivo | Função | Dependências |
|---|---|---|
| [`gerar_definicoes.py`](gerar_definicoes.py) | Gera `definicoes/nacional-101.json`, `nacional-102.json`, `plugnotas-nacional.json` e `ibscbs.json` | Python 3.10+, openpyxl e, com `--lib`, Node |
| [`leiaute_nacional.py`](leiaute_nacional.py) | Monta os leiautes 1.01 e 1.02 com os XSD, o Anexo I, o Anexo VI e o catálogo de situação | Python, openpyxl |
| [`plugnotas_nacional.py`](plugnotas_nacional.py) | Monta o lado do PlugNotas: que campo do JSON preenche cada tag da DPS no 1.01 e no 1.02. Não abre insumo interno | Python |
| [`inconsistencias.py`](inconsistencias.py) | Compara as fontes de cada tag e escreve o que não bate | Python |
| [`tabelas_ibscbs.py`](tabelas_ibscbs.py) | Monta as tabelas do IBS e da CBS pelos papéis do manifesto e pelo título das colunas | Python, openpyxl |
| [`atualizar_fontes.py`](atualizar_fontes.py) | Confere se os arquivos de `fontes/nacional` mudaram na origem e, com `--gravar`, baixa a versão nova | Python |
| [`leitura_xsd.py`](leitura_xsd.py) | Lê os esquemas XSD da NFS-e direto do zip do Portal | Python |
| [`leitura_planilhas.py`](leitura_planilhas.py) | Lê o leiaute e as regras do Anexo I e do Anexo VI pelo título das colunas, sem o texto tachado | Python, openpyxl |
| [`documentacao_api.py`](documentacao_api.py) | Lê o `api.json` público da documentação da API: achata o esquema do Nacional e tira das descrições o nome no XML e o que muda na NT 009 | Python |
| [`leitura_dos_insumos.py`](leitura_dos_insumos.py) | Lê os insumos internos e guarda só nomes, linhas e tabelas de valores. É o único passo que os abre | Python, Node |
| [`sondar_lib.py`](sondar_lib.py) | Executa as props da lib com notas sintéticas e descobre o que cada chave faz | Python, Node |
| [`executar_lib.cjs`](executar_lib.cjs) | Carrega as props da lib no Node, com substitutos para as utilidades ausentes | Node |
| [`leitura_da_lib.py`](leitura_da_lib.py) | Lê nas props, sem executá-las, os campos do JSON que a lib usa, inclusive os que a documentação não traz | Python |
| [`leitura_getrps.py`](leitura_getrps.py) | Lê o `getRps.js` sem executá-lo (fonte secundária) | Python |
| [`leitura_mapping.py`](leitura_mapping.py) | Lê o `Mapping.json` do Nacional, o elo entre a chave da lib e a tag do XML | Python |
| [`leitura_componente.py`](leitura_componente.py) | Lê o script e o mapeamento do componente, sem executá-los (apoio) | Python |
| [`leitura_das_notas.py`](leitura_das_notas.py) | Lê as notas da conferência, de uma pasta ou de um zip, e junta o JSON e o XML de cada uma | Python |
| [`conferir_notas.py`](conferir_notas.py) | Compara pares de JSON e XML de notas reais com o de-para, com a lib ou com a última leitura dela | Python e, com `--lib`, Node |
| [`gerar_manual.py`](gerar_manual.py) | Gera o manual de uso `documentacao.pdf` | Python 3.10+, reportlab, svglib |
| [`expurgar_historico.mjs`](expurgar_historico.mjs) | Prepara, num espelho temporário, o expurgo das versões antigas com dado sensível do histórico do Git; não publica nada | Node, git 2.24+, git-filter-repo 2.47.0 |
| `leitura-dos-insumos.json` | O que a última leitura dos insumos guardou | Gerado |
| `conferencia-notas.json` | Resultado agregado da última conferência de notas, por leiaute (só nomes e contagens) | Gerado |
| `relatorio-geracao.json` | Cobertura e lacunas da última geração | Gerado |

## Instalação

```bash
pip install openpyxl reportlab svglib
```

O gerador também precisa do Node (o mesmo dos testes), para executar as props.

## Gerar só com fontes públicas

```bash
python ferramentas/gerar_definicoes.py --anexos fontes/nacional --api <api.json>
```

Grava os dois leiautes do Nacional, as tabelas do IBS e da CBS e o lado do
PlugNotas. O que vem da lib, do getRps e do componente fica como na última
leitura dos insumos (`leitura-dos-insumos.json`); o resto se atualiza pela
documentação da API. Não precisa de nenhum insumo interno.

O `api.json` é o que o docs.plugnotas.com.br carrega: baixe em
`https://docs.plugnotas.com.br/api.json`. Sem `--api`, saem só os leiautes e as
tabelas.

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

## Gerar com os insumos internos

```bash
python ferramentas/gerar_definicoes.py --anexos fontes/nacional \
  --api <api.json> \
  --lib <pasta props de buildTx2/padrao-NACIONAL> \
  --rps <getRps.js> \
  --script <LoadEnvio.txt> \
  --mapeamento <Mapping.txt> \
  --mapping-json <Mapping.json> \
  --notas <pasta ou zip com as notas>
```

| Parâmetro | Conteúdo | Origem |
|---|---|---|
| `--anexos` | Pasta com o manifesto e os arquivos do Portal | Público, em `fontes/nacional` |
| `--api` | Documentação da API, obrigatória junto de `--lib` e de `--notas` | Público |
| `--lib` | Pasta `props` de `buildTx2/padrao-NACIONAL` | Interno |
| `--rps` | `buildTx2/getRps.js` | Interno |
| `--script` | `Scripts/Nacional/LoadEnvio.txt` do componente | Interno, só apoio |
| `--mapeamento` | `Esquemas/Nacional/v1.01/Mapping.txt` do componente | Interno, só apoio |
| `--mapping-json` | `Mapping.json` do Nacional | Interno, opcional |
| `--notas` | Pasta ou zip com o JSON de emissão e o XML de cada nota (formatos em "As notas da conferência") | Interno e sensível |
| `--saida` | Pasta de destino dos JSON (`definicoes`, se omitido) | |

Os outros parâmetros internos só valem junto de `--lib`, menos `--notas`: sem a
lib, a conferência usa a última leitura dela. Sem `--notas`, vale o último
`conferencia-notas.json`; com `--notas`, cada nota entra no leiaute da versão da
DPS dela, e só muda a conferência do leiaute que tiver nota.
O uso completo está em `python ferramentas/gerar_definicoes.py --help`.

> [!IMPORTANT]
> Lib, getRps, `Mapping.json`, script, mapeamento e notas são **internos**. Entram só por
> parâmetro, de uma pasta fora do repositório, e nunca vão para o Git. A
> leitura guarda nomes de campo, números de linha e tabelas de valores; o
> relatório da conferência guarda só nomes de tag, nomes de campo documentados
> ou lidos pela lib, o `verAplic` e contagens. Nenhum valor de nota sai da
> máquina.

### Os dois passos

```mermaid
flowchart LR
    Insumos["Lib, getRps, Mapping.json<br/>e componente<br/>(internos)"] -- "leitura_dos_insumos.py" --> Leitura["leitura-dos-insumos.json"]
    Notas["Notas reais<br/>(internas)"] -- "conferir_notas.py" --> Conferencia["conferencia-notas.json"]
    API["api.json"] --> Montagem["plugnotas_nacional.py"]
    Leiautes["Leiautes 1.01 e 1.02"] --> Montagem
    Leitura --> Montagem
    Conferencia --> Montagem
    Montagem --> Saida["plugnotas-nacional.json"]
```

O primeiro passo abre os insumos e roda só na máquina de quem os tem. O segundo
usa o que ele guardou, por isso uma release nova da NT 009 ou uma mudança na
documentação da API não depende dos insumos.

> [!NOTE]
> A lib e o getRps do `leitura-dos-insumos.json` de hoje são da leitura de
> 29/09/2026, montada a partir do de-para que estava publicado. Falta o que
> aquele de-para não mostrava: 64 chaves da lib que não tinham tag no anexo VI
> 1.04 (`insumos.semLugarNoDeParaAnterior`, no `relatorio-geracao.json`) e as
> leituras do getRps iguais às da lib. Por isso, endereço do imóvel e parte de
> `docDedRed` aparecem sem campo no 1.01. Os nomes do componente são de
> 23/12/2026 (`componenteLidoEm`), lidos à parte, só do script e do mapeamento
> do 1.01: naquela data o componente ainda não tinha o do 1.02. Gerar uma vez
> com os insumos traz tudo com a mesma data.

### Como a ligação é montada

1. **Documentação da API** (`documentacao_api.py`). Achata o esquema
   `dadosNfseNacional` em caminhos (`servico[].iss.aliquota`), com tipo,
   tamanho, valores aceitos, padrão e o nome no XML que a descrição cita. Da
   descrição saem também as marcas da NT 009, sem lista digitada, e a marca de
   um grupo vale para tudo o que está dentro dele:

   | Marca | O que a documentação diz |
   |---|---|
   | `naoAceito` | Ainda não aceito pelo ambiente nacional, com o item, o release e, em `exceto`, os valores que já são aceitos. A data prevista fica de fora: ela vem do cronograma, no catálogo da NT 009 |
   | `liberado` | Aceito, com o item e as datas na homologação e na produção |
   | `soComRtc009` | Sem RTC009, a API ignora o campo, sem erro |
   | `valoresSoComRtc009` | Valores que a API recusa sem RTC009 |
   | `recusadoComRtc009` | Com RTC009, a API recusa o campo: em `quando`, só acima de zero ou diferente de zero; em `substitutos`, os campos que o texto manda usar |
   | `definidoPelaApi` | Atributo do XML que a API define, com o campo do JSON que decide. Hoje, `versao`, conforme o `versaoEsquema` |
2. **Sondagem das props** (`sondar_lib.py` e `executar_lib.cjs`). Monta notas
   sintéticas com um valor sentinela em cada campo documentado, varia um campo
   por vez e observa a saída de cada chave. Daí saem a origem, a cópia direta,
   o arredondamento, a data, a concatenação, a soma, as tabelas de conversão,
   as condições e os campos que a lib só lê como número. `formatRounding` e
   `formatDate` não estão nos insumos e são substituídos: o arredondamento sai
   como "regra não confirmada". São três cenários:

   | Leiaute | `versaoEsquema` | Campos na nota sintética |
   |---|---|---|
   | 1.01 | Ausente e RTC007, comparados; o que muda vira condição | Sem os que a API ignora fora do RTC009 |
   | 1.02 | RTC009. Se a lib não muda com ele, RTC007, porque a documentação diz que o RTC009 inclui todas as regras dele | Sem os que a API recusa com RTC009 |

   O `versaoEsquema` vai como segundo argumento para toda função das props que
   o cita. O relatório da geração, em `insumos.lib`, traz as funções que as
   props exportam e a sondagem não chama, as que receberam o esquema e as que
   falharam: nelas, a sondagem não vê as chaves.
3. **getRps.js** (`leitura_getrps.py`). Leitura estática, só para tags que as
   props não cobrem (datas, série, número, substituição). Nas funções com ramos
   por padrão, vale o último retorno. Uso no Nacional não confirmado.
4. **Mapping.json** (`leitura_mapping.py`). Opcional. Liga a chave da lib à tag,
   no lugar da ligação inferida pelos nomes do componente. A estrutura do
   arquivo não é conhecida aqui, então a leitura aceita a árvore do XML com a
   chave na folha, a chave com o caminho no valor e registros com os dois em
   campos separados. Caminho só vale quando aponta uma única tag do leiaute. O
   relatório da geração, em `insumos.mappingJson`, traz a forma do arquivo, sem
   os valores, quantas tags e chaves foram ligadas em cada leiaute e os nomes
   das chaves que ficaram de fora: é o que basta para ajustar a leitura.
5. **Ligação no 1.01.** Em ordem de força: conferência de notas, `Mapping.json`,
   citação na documentação da API, nomes do script e do mapeamento do
   componente (só apoio) e, para chaves com tabela de códigos, nome da chave e
   códigos aceitos pela tag.
6. **Ligação no 1.02.** Herda as do 1.01 na posição nova da tag
   (`outroLeiaute`, no leiaute), sem os campos que a API recusa com RTC009, e
   recebe os campos que a documentação liga à tag. Quando a documentação troca
   um grupo por outro, vale a mesma informação dentro do grupo novo.
7. **Conferência de notas** (`conferir_notas.py`). Para cada tag do XML,
   compara o valor com os campos do JSON e com a saída da lib aplicada à mesma
   nota. Compara só quando o campo de origem está no JSON (a API completa o
   prestador pelo cadastro e calcula valores antes da lib). Sem a lib,
   `aplicar_leitura` (`sondar_lib.py`) repete em cada nota o que a sondagem
   guardou: origens, condições, tabelas, concatenação e soma. O que a lib grava
   sem depender do JSON fica de fora, e `libExecutada`, no relatório, diz qual
   dos dois valeu.

### As notas da conferência

`leitura_das_notas.py` lê a pasta ou o zip na memória, sem extrair nem gravar
nada:

- **JSON:** o corpo enviado à API ou a nota copiada do Mongo (shell, Compass ou
  Extended JSON), um ou vários por arquivo, em `.json`, `.txt` ou `.js`. Só vale
  como nota o objeto que tem `servico`.
- **XML:** a DPS ou a NFS-e do Nacional, que traz a DPS dentro. XML municipal
  não tem DPS e fica de fora.
- **Par:** o JSON e o XML de mesmo nome ou, na falta dele, o JSON que tem mais
  valores do XML, com ao menos 40% deles (`MINIMO_EM_COMUM`).

As contagens de arquivos ignorados, ilegíveis, sem DPS e sem par saem no fim, sem
nome de arquivo.

### Formato do `plugnotas-nacional.json`

`campos` e `grupos` trazem o que a documentação da API diz de cada caminho, com
as marcas da NT 009. No grupo marcado, `obrigatorios` lista os campos que ele
exige. `leiautes` traz, para cada leiaute, um bloco por folha da
DPS (caminho e tag):

| Campo | Conteúdo |
|---|---|
| `situacao` | `preenchida`, `semCampoJson` (fixo, numeração ou cadastro), `camposPrefeitura` (só pelos campos da prefeitura, via `@`, com o nome em `campoPrefeitura`) ou `semOrigem`, inclusive quando o script lê do TX2 um campo sem chave na leitura da lib |
| `json`, `jsonCopiaDireta` | Campos do JSON; os de cópia direta recebem a conferência de tamanho e tipo no validador |
| `origens` | Fonte (`lib`, `getRps` ou `json`), chave, arquivo e linha, campos com modo e condições, tabelas, `ligacao` e `notas` da conferência. `herdadaDo` marca a ligação que veio do 1.01 sem nota que a confirme no 1.02 |
| `origens[].ligacao` | `conferencia`, `mapping`, `documentacao`, `componente`, `nome` ou `substituicao` (com o campo antigo em `trocaDe`) |
| `apoio` | Origens que não viraram principais, campos do TX2, mapeamento e linhas do script. `leiaute` diz quando os nomes são do mapeamento do 1.01 |
| `inconsistencias` | Tipo, texto e fontes; na tela, viram o aviso discreto |
| `mudaCom` | Em que `versaoEsquema` o preenchimento muda: `RTC007`, `RTC009` ou os dois |

### Como o gerador decide

| Tema | Função | Regra |
|---|---|---|
| Descoberta nas notas | `escolher_descobertas` | Valor longo: fica o candidato igual em todas as notas e presente no maior número delas; com uma nota só, o de nome mais parecido com a tag. Código curto (até 2 caracteres): só com nome parecido (`semelhanca`, sem palavras genéricas como "tipo") e em pelo menos 3 notas, ou com semelhança forte. Se o escolhido por valor curto ou zerado já tem a própria tag, confirmada por valor maior, a descoberta não vale |
| Valor curto em tag já ligada | `descobrir_nas_notas` | Coincidência de valor curto ou zerado não acrescenta campo à tag que já tem ligação da lib, do elo, da documentação ou do 1.01, a não ser que as notas contradigam todas elas |
| Tag composta | `registro_comparavel` | A tag que o leiaute descreve como concatenação de campos (`infDPS/Id`) não é comparada com um campo só |
| Atributo definido pela API | `atributos_definidos_pela_api` | Fica com o campo que decide (`versao` com `versaoEsquema`), e o campo de mesmo nome do atributo não entra em nenhum leiaute |
| Contagem do getRps | `origem_do_json` | Com vários campos, vale a do mais comparado e, no empate, a do que mais bate. O `versaoEsquema` fica de fora, porque o getRps só o lê para decidir |
| Nome só no componente | `chaves_da_tag` | Sai da tag quando uma chave confirmada por valor longo explica todas as notas em que a tag aparece, porque o script também lê campos só para decidir (ex.: o país do tomador, em `cMun`). O nome continua no apoio |
| Elo do `Mapping.json` | `chaves_da_tag` | Com o elo, outra chave da lib só fica se as notas a confirmarem. Se as notas contradizem o elo, os dois aparecem, com a inconsistência |
| Domínio | `dentro_do_dominio` | Chave com tabela só liga a tag cujos códigos cobrem todas as saídas. Valem os códigos do XSD e, sem eles, os da descrição |
| Bloqueio da descoberta | `descobrir_nas_notas` | Com uma chave da lib já confirmada, outra só entra se ler os mesmos campos |
| Fonte principal | `bloco_da_tag` | Com origem na lib, getRps e JSON que leem outro campo vão para `apoio` e geram inconsistência |
| Campo fora do leiaute | `sem_vez_no_leiaute` | O 1.01 não usa o que só vale com RTC009, e o 1.02 não usa o que a API recusa com ele. A marca do grupo vale também para campo de dentro que a documentação não traz |
| Troca de grupo | `mesma_informacao_no_substituto` | O campo de mesmo nome dentro do substituto que a documentação aponta, se houver um só |
| Cópia direta | `manter_copia_direta_so_com_tag_unica` | Só quando o campo alimenta uma única tag (ex.: `prestador.cpfCnpj` alimenta CPF e CNPJ e fica sem) |
| Campo documentado não lido | `campo_documentado_para` | Campo fora da documentação ganha o par documentado do mesmo grupo cuja descrição começa pelo título da tag |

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
python ferramentas/conferir_notas.py --notas <pasta ou zip> --api <api.json> --saida <arquivo fora do repositório>
```

Mostra, por tag, os candidatos e as contagens, sem valores. Use para investigar
uma divergência antes de gerar de novo. Com `--lib <pasta props>`, executa a lib
em vez de repetir a última leitura dela.

## Trocar um anexo por versão nova

1. Siga o passo a passo de release nova em
   [definicoes](../definicoes/README.md#release-nova-da-nt-009-passo-a-passo):
   manifesto, catálogo e geração. Coluna que muda de título interrompe a
   leitura com o nome da aba e da coluna.
2. No anexo VII, passe antes o arquivo atual para o papel `anexo-vii-anterior`:
   é dele que sai o que mudou.
3. Confira com `python testes/teste_fontes.py`, `python testes/teste_gerador.py`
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
