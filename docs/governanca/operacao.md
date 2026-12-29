# Arquitetura e operação

## Arquitetura simplificada

```
Navegador do consultor
 ├─ site estático (HTML, CSS, JS em módulos ES, sem build)
 ├─ API PlugNotas (https://api.plugnotas.com.br), direto, com a API Key da tela
 └─ /api/proxy (função Node 24 na Vercel, região gru1)
      └─ ADN e Sefin do Nacional (gov.br), com o A1 do consultor, exigido na conexão
/api/saude (função Node 24): verificação de saúde
```

- A API Key nunca passa pelo servidor da ferramenta: o navegador chama a API
  PlugNotas direto, e o código recusa enviar a chave a qualquer outra origem.
- O navegador não chama o gov.br direto (sem CORS). O repasse aceita só
  `https`, os domínios da lista e a porta padrão, só os caminhos e parâmetros
  do catálogo do Nacional e só pedidos POST, com corpo JSON até 64 KB e
  certificado, prazo de 30 s e resposta até 4 MB. Pedido de navegador vindo de
  outro site é recusado; cliente fora do navegador, como curl, passa. Sem
  certificado, recusa antes de chamar o Nacional, que exige certificado em
  toda consulta.
- O certificado A1 é lido no navegador (node-forge, com SRI). A senha não sai
  do navegador; a chave e a cadeia seguem ao repasse só durante a consulta, e a
  conexão é fechada ao fim.
- Detalhes em `CLAUDE.md` (seções 5 e 6) e no `README.md`.

## Tecnologias

| Camada | Tecnologia |
|---|---|
| Front-end | HTML, CSS e JavaScript em módulos ES, sem framework e sem build |
| Função | Node.js 24 (Vercel Functions) |
| Biblioteca no navegador | node-forge 1.6.0 vendorizado, com SRI |
| Fonte | Quicksand v37 vendorizada, licença OFL |
| Ferramentas | Python 3.10+ (openpyxl, reportlab, svglib) |
| Testes | Node com jsdom e node-forge; Python com openpyxl |

### Justificativa da stack

O Padrão Técnico recomenda React ou Vue.js, e outra tecnologia exige
justificativa aprovada por Arquitetura na aplicação crítica. O front-end usa a
própria plataforma web, sem framework, porque:

- a aplicação é pequena e guiada por catálogo (`definicoes/`), sem estado
  compartilhado complexo;
- sem etapa de build e sem dependências de runtime, a superfície de cadeia de
  suprimentos é mínima (uma biblioteca vendorizada, com SRI);
- a CSP pode ser estrita (`script-src 'self'`, nada inline);
- migrar para React ou Vue custaria semanas, traria build e dependências e não
  entregaria ganho funcional.

Node.js e Python, usados na função e nas ferramentas, estão na lista
homologada.

## Integrações e dependências externas

| Integração | Uso | Autenticação |
|---|---|---|
| API PlugNotas | Todas as telas do PlugNotas | API Key do consultor, direto do navegador |
| ADN e Sefin do Nacional (produção e produção restrita) | Telas do Nacional | A1 do consultor, exigido pelo Nacional em todas as consultas |
| Portal da NFS-e (gov.br), SVRS e documentação da API do PlugNotas | Arquivos públicos que alimentam `definicoes/`, baixados por `ferramentas/atualizar_fontes.py` ou à mão na máquina de quem mantém; o site não os consulta | Nenhuma |
| Vercel | Hospedagem do site e das funções | Conta do responsável técnico (em exceção) |
| GitHub | Repositório (deploy automático a cada commit no main) e pipeline de verificação (GitHub Actions) | Conta do responsável técnico (em exceção); o pipeline só lê o repositório (`permissions: contents: read`) |

## Implantação

1. Commit no branch `main` gera deploy automático na Vercel, em geral em
   cerca de um minuto. A Vercel não roda os testes. Antes do push, o gancho
   `.githooks/pre-push` roda o `npm test`; o `npm install` em `testes/` o liga
   pelo script `prepare`. Depois do push, o GitHub Actions
   (`.github/workflows/verificacao.yml`) roda o `npm test` com a varredura do
   histórico, o `npm audit` e os testes Python, mas o deploy não espera por
   ele. Para o domínio de produção só mudar com o pipeline verde, ligue as
   Deployment Checks (abaixo). Não publique pela CLI da Vercel: o deploy sai
   só do `main`.
2. Depois do deploy, confira `GET /api/saude` (versão esperada) e os
   cabeçalhos com `curl -sI` na produção.
3. Configuração da Vercel: Framework Preset "Other", sem comando de build e
   sem variáveis de ambiente; região das funções em `vercel.json`.
4. Correção urgente (hotfix): branch `hotfix/<assunto>` a partir do `main`,
   `npm test` verde, entrada no `CHANGELOG.md` com o motivo e a urgência, e
   integração no `main` pelo responsável técnico. Com o GitLab, o Merge Request
   do hotfix passa pela revisão depois da publicação (Padrão, seção 5).

### Deployment Checks (a ligar)

Com os checks ligados, a Vercel continua criando o deployment de produção a
cada commit no `main`, mas só o liga aos domínios de produção quando os jobs
exigidos do GitHub Actions passam (vercel.com/docs/deployment-checks, lida em
14/12/2026). Passos no painel do projeto:

1. Deixar o pipeline rodar ao menos uma vez no GitHub, para os jobs existirem
   com o nome definitivo. É precaução: a documentação não diz se o job
   precisa ter rodado para aparecer na busca.
2. Em Settings > Git, confirmar que o projeto está ligado ao repositório pelo
   Vercel for GitHub. Em Settings > Environments > Production, confirmar que a
   atribuição automática do domínio de produção está ligada.
3. Em Settings > Build and Deployment > Deployment Checks, clicar em Add
   Checks, escolher GitHub e selecionar os três jobs de `verificacao.yml`:
   "Testes e varredura do histórico (npm test)", "Vulnerabilidades nas
   dependências (npm audit)" e "Dados contra os anexos e ferramentas do de-para
   (Python)".
4. No próximo commit no `main`, conferir que o deployment fica retido até os
   jobs passarem e que, com um job vermelho, a produção continua no deploy
   anterior.

Cuidados:

- A Vercel identifica o check pelo nome do job. Renomear um job em
  `verificacao.yml` exige atualizar os checks, e jobs com o mesmo nome em
  workflows diferentes entram em conflito.
- Force Promote, na página do deployment, pula os checks: só no hotfix, com
  registro no `CHANGELOG.md`.
- A página não diz se o recurso existe no plano Hobby. Se a seção não
  aparecer ou pedir upgrade, registrar na seção 9 do `CLAUDE.md`.
- Depois de um Instant Rollback (abaixo), os checks não promovem mais nada até
  o rollback ser desfeito.

### Proteção do `main` e franquia do GitHub Actions

No GitHub Free, repositório privado de conta pessoal não tem proteção de
branch nem rulesets aplicados: o GitHub Pro acrescenta a proteção em
repositório privado, e os rulesets do Free valem só em repositório público
(docs.github.com, "GitHub's plans", e github.com/pricing, lidas em
14/12/2026). Nada no servidor impede push direto ou forçado no `main`, e todo
commit no `main` vai ao ar. Hoje seguram o `main` o gancho `pre-push`, as
regras do Claude Code (push no `main` e push forçado negados ao agente), a
integração feita só pelo Hugo e, quando ligadas, as Deployment Checks.

Decisão (14/12/2026, delegada pelo Hugo): manter assim até o GitLab
corporativo, com o registro na exceção E3. Assinar o Pro seria custo novo
numa conta pessoal, que a política quer tirar de uso. Se a migração atrasar,
a alternativa é o Pro, com a regra clássica de proteção do `main`:

- exigir pull request e os três jobs de `verificacao.yml`;
- manter o bloqueio padrão de push forçado e de exclusão do branch;
- marcar "Do not allow bypassing the above settings".

O preço do Pro e os rulesets nesse plano não foram confirmados em página
oficial.

Franquia do Actions no Free: US$ 12 por mês de computação, cerca de 2.000
minutos no runner Linux de 2 núcleos, e 500 MB de artefatos. Sem forma de
pagamento cadastrada, o uso é bloqueado quando a franquia acaba, sem cobrança
(docs.github.com, "GitHub Actions billing", lida em 14/12/2026). Os três jobs
rodam em `ubuntu-24.04` a cada push e pull request. Acompanhar o consumo na
página de cobrança da conta e, se faltar, cortar execuções duplicadas antes de
cadastrar pagamento.

## Recuperação

- **Deploy com problema:** no painel da Vercel, use o Instant Rollback ou
  reverta o commit no `main` (`git revert`), o que gera um deploy novo. No
  Hobby, o rollback só volta para o deployment de produção imediatamente
  anterior (bloco Production Deployment > Instant Rollback, ou Deployments >
  ⋮ > Instant Rollback). Depois dele, a Vercel desliga a atribuição automática
  do domínio de produção: os commits no `main` deixam de entrar no ar até o
  rollback ser desfeito pelo botão Manage, promovendo um deployment
  (vercel.com/docs/instant-rollback, lida em 14/12/2026).
- **Dados:** não há dado persistido para restaurar. Código, definições e
  manual estão no Git.
- **Perfis cifrados:** voltar para uma versão anterior à cifra automática
  dos perfis (4.1.0 ou o `main` antes dela) não apaga os perfis cifrados, mas
  eles somem do cartão até a versão nova voltar. Perfis salvos nesse meio
  tempo ficam sem cifra e são cifrados quando ela voltar.
- **RTO e RPO:** não definidos formalmente. Proposta: RTO de 1 hora (tempo de
  um rollback) e RPO zero, porque não há dado.

### Interrupção do repasse e do site

Pelo painel da Vercel, sem deploy (documentação da Vercel lida em 13 e
14/12/2026: vercel-firewall/vercel-waf/custom-rules, vercel-firewall/attack-mode,
projects/managing-projects e instant-rollback):

| Situação | Ação |
|---|---|
| Abuso ou falha do repasse | Regra personalizada do Firewall com a ação Deny para o caminho `/api/proxy`; vale na hora, sem deploy, e o resto do site continua no ar. O Hobby permite 3 regras personalizadas (a de rate limit conta entre elas) e 10 bloqueios de IP, sem custo; o tráfego barrado não conta no uso |
| Ataque ao site | Attack Mode (antes Attack Challenge Mode): Firewall > ⋯ > Enable Attack Mode, por 1, 6 ou 24 horas, sem custo. Todo visitante resolve um desafio; o navegador e o `fetch` da própria página passam, mas cliente que não é navegador pode ser barrado (um `curl` na `/api/saude`, por exemplo). Desliga sozinho no fim do prazo ou por ⋯ > Disable Attack Mode |
| Tirar tudo do ar | Settings > General > Pause Project, confirmando com o nome do projeto: a produção responde 503 `DEPLOYMENT_PAUSED`. Resume Project, no mesmo lugar, volta em alguns minutos, sem novo deploy. Exige papel Owner, Member ou Project Administrator |
| Versão com defeito | Instant Rollback para o deployment anterior (Recuperação, acima) |

Depois da interrupção, registre o motivo no `CHANGELOG.md` e, se envolver dado
pessoal ou credencial, comunique Segurança da Informação (Dados, seção 8).

## Guia de operação

| Sinal | Onde ver | O que fazer |
|---|---|---|
| Saúde da função | `GET /api/saude` responde 200 com a versão | Se falhar, conferir o deploy e os logs da função |
| Consultas ao Nacional | Log da função: uma linha JSON por chamada (`evento: "repasse-nacional"`). NFS-e por chave e DPS deixam duas quando o ambiente 1 não acha a nota: a primeira com 404 em `/SefinNacional` e a segunda em `/v2`; com letras no identificador, só a de `/v2` | Muitos 502 com `ETIMEDOUT`: instabilidade do Nacional; muitos 403: alguém tentando usar o repasse para outros destinos; muitos 400 com `recusa: "sem-certificado"` ou 405: chamadas feitas fora da tela |
| Abuso do repasse | Log da função (campo `recusa`) e regra de rate limit no Firewall da Vercel (a criar, abaixo) | Ajustar o limite da regra; se não bastar, bloquear o repasse (Interrupção) |
| Erros de tela | Painel de logs da sessão (botão Logs) e exportação em TXT | Anexar o log exportado ao chamado |

Os logs de função ficam 1 hora no plano Hobby (1 dia no Pro), e os Drains,
que enviam logs para fora, só existem no Pro e no Enterprise
(vercel.com/docs/logs/runtime e vercel.com/docs/drains, lidas em 14/12/2026):
um incidente precisa ser investigado na hora, e a integração ao monitoramento
centralizado depende do plano pago ou da hospedagem corporativa.

### Regra de rate limit do repasse (a criar)

No Firewall da Vercel, o Hobby permite 1 regra de rate limit, que conta entre
as 3 regras personalizadas. A regra usa janela fixa de 10 s a 10 min, chave
por IP ou JA4 e ação Log, 429 (padrão), Deny ou Challenge, e inclui 1.000.000
de requisições permitidas. Os contadores são por região, então o mesmo
cliente pode passar do limite somando regiões. Rate limit não pode ficar no
`vercel.json`, que só aceita regras com as ações deny e challenge: a regra
fica no painel, e o registro versionado é a seção 9 do `CLAUDE.md`
(vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting, lida em
14/12/2026).

1. No projeto: Firewall > Configure > + New Rule. Dar um nome; em If, Request
   Path Equals `/api/proxy`; em Then, Rate Limit (na primeira vez, revisar o
   aviso de preço e clicar em Continue); Fixed Window; chave IP.
2. Começar com a ação Log, com janela e limite folgados, e salvar: Save Rule >
   Review Changes > Publish. Medir por uma semana o pico por IP nos lotes da
   equipe (os consultores podem sair pelo mesmo IP da empresa), pela visão
   geral do Firewall e pelos logs da função, que duram 1 hora. Em NFS-e por
   chave e DPS, cada item pode gerar duas chamadas, uma por ambiente da
   produção.
3. Trocar a ação para 429, com limite acima do pico medido.
4. Registrar nome, janela, limite, ação e data na seção 9 do `CLAUDE.md`.

O Hobby não tem ação persistente (bloquear o IP por um tempo depois que a
regra dispara) nem chave de contagem por cabeçalho. A documentação não diz o
que acontece depois de esgotadas as requisições incluídas.

## Sustentação (proposta, a confirmar pelo responsável de negócio)

- **Responsável técnico:** Hugo Zuin.
- **Suporte:** canal a definir pela área; até lá, contato direto com o
  responsável técnico.
- **Escopo:** correções e evolução pelo responsável técnico; a Consultoria
  Técnica reporta falhas com o log exportado.
- **SLA:** não formal. Uso interno, com alternativa manual (interface do
  PlugNotas) se o Painel ficar fora do ar.
- **Continuidade:** indicar um segundo mantenedor, que também pode ser o
  revisor independente.

## Uso de IA

Declaração exigida pela Política de Uso Responsável de IA (seções 4 a 6), pelo
Padrão Técnico (seções 13 a 15) e pela Etapa 3 do checklist.

### Na aplicação

Nenhum uso. O Painel não chama modelo, agente nem MCP e não envia dado a
serviço de IA: o `connect-src` da CSP só libera a própria origem e a API
PlugNotas, e o repasse só fala com os domínios do Nacional.

### No desenvolvimento

- **Ferramenta:** Claude Code (assistente de programação da Anthropic), na
  extensão do VS Code e na CLI, na máquina do responsável técnico. Houve também
  sessões na nuvem (Claude Code na web) com escrita no repositório pelo
  aplicativo do GitHub: 6 commits de autoria "Claude" em 28/09/2026 e o branch
  `claude/serene-noether-a9475t`, já incorporado ao `main`; e a adequação à NT
  009 (4.3.0 e 4.4.0), o popup das tags (4.5.0), as colunas explicadas da
  relação IBS e CBS (4.6.0), a situação do Emissor Web (4.6.1), os avisos
  recolhidos, com o adiamento da Release 4 (4.7.0), e o tipo de operação no
  validador (4.8.0), em dezembro de 2026, nos branches
  `claude/dazzling-archimedes-atzhfc`,
  `feature/nt009-ambiente-2-e-parametros-municipais`,
  `feature/depara-popup-ordem-e-rejeicoes`,
  `feature/conferencia-de-notas-sem-a-lib`,
  `feature/depara-rejeicao-buscada-e-copia`,
  `feature/explicacao-das-colunas-ibs-cbs`, `bugfix/situacao-do-emissor-web`,
  `feature/avisos-recolhidos-e-release-4-adiada` e
  `feature/validador-regras-do-tipo-de-operacao`. A adequação à NT 009 usou
  fontes públicas, o que o repositório já publicava e o resultado de três
  scripts de leitura que o Hugo rodou na máquina dele: dois trazem a descrição
  das APIs do Nacional (Swagger) e as respostas a identificadores fictícios; o
  terceiro, do componente, só nomes de tag e de campo e números de linha. Nenhum
  código interno nem certificado entrou na sessão. Em 23/12/2026, um zip com
  notas reais foi anexado a ela: o agente não o abriu, e a conferência de 5
  dessas notas rodou na máquina do Hugo, que devolveu só nomes de campo e
  contagens.
- **Conta:** pessoal, não corporativa, e a homologação da ferramenta não foi
  confirmada. Fica em exceção (E4, `excecoes.md`) até a conta corporativa.
- **Declaração no código:** os commits feitos com o agente levam o trailer
  `Co-Authored-By: Claude ...` (105 dos 116 commits do branch
  `adequacao/seguranca-politicas-corporativas` em 21/12/2026, com os da
  adequação de segurança, e todos os da adequação à NT 009).
- **Origem e licença:** o código gerado é escrito para o projeto e passa pelas
  suítes de teste. Dependência nova só entra com aprovação, versão fixa e
  licença no repositório (`CLAUDE.md`, seção 6).

### Permissões e limites do agente

Ficam em `.claude/settings.json`, versionado, e valem para quem usar o Claude
Code neste repositório. `testes/teste-seguranca.mjs` compara as listas `deny` e
`ask` inteiras com a lista aprovada, então nenhuma regra sai nem entra sem
mudar o teste, e simula comandos de exemplo.

| Regra | O que faz | Por quê |
|---|---|---|
| Negar `mcp__claude-artifacts__*` e `mcp__claude_ai_*`; `enableArtifact: false`; `disableClaudeAiConnectors: true` | O agente não publica páginas nem usa conectores do claude.ai neste projeto | Dados corporativos fora de plataforma autorizada (Dados, seção 5) |
| Negar leitura de `.pfx`, `.p12`, `.key`, `.pem`, `.env` e dos insumos internos (`LoadEnvio.txt`, `Mapping.txt`, `getRps.js`, coleções do Postman, `buildTx2/`), em qualquer pasta | Certificado, chave e código interno não entram no contexto do modelo | IA, seção 4; Padrão, seção 13 |
| Negar push forçado, push no `main` e deploy pela CLI da Vercel (`--prod`, `deploy`, `promote`, `rollback`, `env`, `pull`) | O agente não publica em produção nem reescreve o histórico remoto | Confirmação humana em ação crítica ou irreversível (Padrão, seção 14) |
| Negar `gh pr merge`, `gh repo edit`, `gh repo delete`, `gh repo rename`, `gh repo archive` e `gh secret` | O agente não integra no `main` nem muda a visibilidade do repositório | Idem |
| Perguntar antes de todo `git push`, `git remote add` ou `set-url`, `git reset --hard`, `git clean`, `git branch -D`, reescrita de histórico e qualquer comando `vercel` ou `gh` | Cada ação externa ou destrutiva passa pelo responsável | Supervisão proporcional ao risco (IA, seção 5) |
| Perguntar antes de editar `.claude/`, `.githooks/`, `.github/` e `.gitlab-ci.yml` | O agente não afrouxa os próprios limites nem os portões de teste | Limites de autonomia (Padrão, seção 14) |
| `disableBypassPermissionsMode: "disable"` e nenhuma regra `allow` | Não há modo que pule as confirmações nem liberação ampla | Privilégio mínimo (Padrão, seção 14) |

As regras do Bash e do PowerShell comparam o texto do comando e não são
barreira de segurança: `git -C . push` ou um script que abra o arquivo
escapam delas, como a documentação do Claude Code avisa. A proteção que vale
é a confirmação humana, o gancho `pre-push`, o pipeline e, no GitLab, o `main`
protegido. Contra prompt injection (conteúdo lido de página, PDF ou resposta de
API que tente instruir o agente), o que limita o estrago é o agente não ter
canal de publicação e precisar de confirmação para push e CLIs.

### Rastreabilidade, supervisão e interrupção

- **Rastreabilidade:** o trailer nos commits, o histórico do Git e as
  transcrições das sessões, que ficam na máquina do responsável
  (`~/.claude/projects/`) por 30 dias (`cleanupPeriodDays`, padrão do Claude
  Code). Não há registro central; entra com o monitoramento corporativo.
- **Supervisão:** toda mudança do agente sai num branch, passa pelo `npm test`
  e pelo pipeline e é testada pelo responsável antes do `main`. Falta a
  revisão independente (E3).
- **Interrupção:**
  - na sessão: Esc interrompe a ação em andamento, e fechar a sessão encerra
    o agente;
  - no repositório: `"deny": ["*"]` em `.claude/settings.json` bloqueia todas
    as ferramentas do agente neste projeto;
  - nas sessões na nuvem (docs.github.com, "Reviewing and modifying installed
    GitHub Apps" e "Reviewing and revoking authorization of GitHub Apps", e
    code.claude.com/docs/en/claude-code-on-the-web, lidas em 14/12/2026):
    - antes: em Settings > Integrations > Applications > Installed GitHub
      Apps > Configure, deixar o aplicativo do Claude em "Only select
      repositories", só com este repositório;
    - para cortar: Uninstall, na mesma tela, e Revoke, na aba Authorized
      GitHub Apps. Desinstalar tira o acesso do aplicativo aos repositórios,
      mas a autorização para agir em nome do usuário continua até o Revoke.
      Suspend só pausa o acesso;
    - se o `/web-setup` do Claude Code foi usado, o token do `gh` da máquina
      foi enviado à conta do Claude e alcança qualquer repositório desse
      token, com ou sem o aplicativo: remover essa credencial no Claude e
      revogar o token no GitHub (caminho exato não verificado);
    - encerrar as sessões na nuvem abertas. Pela documentação, a credencial
      do GitHub fica num proxy da Anthropic, então as próximas operações com
      o GitHub devem falhar depois da revogação. Ela não diz que a sessão
      para nem que o código já clonado é apagado;
  - na conta: `/logout` no Claude Code.
- **Revisão periódica:** a cada trimestre, conferir quem tem acesso ao
  repositório e à Vercel, os aplicativos do GitHub instalados (inclusive o do
  Claude) e os tokens de deploy, e se `.claude/settings.json` continua com
  essas regras.
