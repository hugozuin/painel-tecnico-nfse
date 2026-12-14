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
  do catálogo do Nacional e só pedidos POST da própria origem, com corpo JSON
  até 64 KB e certificado, prazo de 30 s e resposta até 4 MB. Sem certificado,
  recusa antes de chamar o Nacional, que exige certificado em toda consulta.
- O certificado A1 é lido no navegador (node-forge, com SRI). A senha não sai
  do navegador; a chave e a cadeia seguem ao repasse só durante a consulta, e a
  conexão é fechada ao fim.
- Detalhes em `CLAUDE.md` (seções 5 e 6) e no `README.md`.

## Tecnologias

| Camada | Tecnologia |
|---|---|
| Front-end | HTML, CSS e JavaScript em módulos ES, sem framework e sem build |
| Função | Node.js 24 (Vercel Functions) |
| Biblioteca no navegador | node-forge 1.4.4 vendorizado, com SRI |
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
   Deployment Checks nas configurações do projeto na Vercel, exigindo o job
   "Testes e varredura do histórico (npm test)" (disponibilidade no plano
   Hobby a confirmar). Não publique pela CLI da Vercel: o deploy sai só do
   `main`.
2. Depois do deploy, confira `GET /api/saude` (versão esperada) e os
   cabeçalhos com `curl -sI` na produção.
3. Configuração da Vercel: Framework Preset "Other", sem comando de build e
   sem variáveis de ambiente; região das funções em `vercel.json`.
4. Correção urgente (hotfix): branch `hotfix/<assunto>` a partir do `main`,
   `npm test` verde, entrada no `CHANGELOG.md` com o motivo e a urgência, e
   integração no `main` pelo responsável técnico. Com o GitLab, o Merge Request
   do hotfix passa pela revisão depois da publicação (Padrão, seção 5).

## Recuperação

- **Deploy com problema:** no painel da Vercel, promova o deploy anterior
  (Instant Rollback) ou reverta o commit no `main` (`git revert`), o que gera
  um deploy novo.
- **Dados:** não há dado persistido para restaurar. Código, definições e
  manual estão no Git.
- **RTO e RPO:** não definidos formalmente. Proposta: RTO de 1 hora (tempo de
  um rollback) e RPO zero, porque não há dado.

### Interrupção do repasse e do site

Pelo painel da Vercel, sem deploy (documentação da Vercel consultada em
13/12/2026):

| Situação | Ação |
|---|---|
| Abuso ou falha do repasse | Regra personalizada do Firewall com a ação Deny para o caminho `/api/proxy`; vale em segundos, sem deploy, e o resto do site continua no ar. O plano Hobby permite 3 regras personalizadas |
| Ataque ao site | Attack Challenge Mode no Firewall: o visitante passa por um desafio antes de chegar ao site |
| Tirar tudo do ar | Pause Project nas configurações do projeto: o domínio passa a responder 503 até o Resume |
| Versão com defeito | Instant Rollback para o deploy anterior |

Depois da interrupção, registre o motivo no `CHANGELOG.md` e, se envolver dado
pessoal ou credencial, comunique Segurança da Informação (Dados, seção 8).

## Guia de operação

| Sinal | Onde ver | O que fazer |
|---|---|---|
| Saúde da função | `GET /api/saude` responde 200 com a versão | Se falhar, conferir o deploy e os logs da função |
| Consultas ao Nacional | Log da função: uma linha JSON por consulta (`evento: "repasse-nacional"`) | Muitos 502 com `ETIMEDOUT`: instabilidade do Nacional; muitos 403: alguém tentando usar o repasse para outros destinos; muitos 400 com `recusa: "sem-certificado"` ou 405: chamadas feitas fora da tela |
| Abuso do repasse | Log da função (campo `recusa`) e regra de rate limit no Firewall da Vercel (a criar, abaixo) | Ajustar o limite da regra; se não bastar, bloquear o repasse (Interrupção) |
| Erros de tela | Painel de logs da sessão (botão Logs) e exportação em TXT | Anexar o log exportado ao chamado |

Os logs de função ficam 1 hora no plano Hobby, que não envia logs para fora
(Log Drains só nos planos pagos): um incidente precisa ser investigado na hora,
e a integração ao monitoramento centralizado depende da hospedagem corporativa.

### Regra de rate limit do repasse (a criar)

No Firewall da Vercel, que no plano Hobby permite 1 regra de rate limit, com
janela fixa de 10 s a 10 min, chave por IP ou JA4 e ações Log, Deny, Challenge
ou 429:

1. condição: caminho igual a `/api/proxy`; chave: IP;
2. começar com a ação Log por uma semana, para medir o pico por IP nos lotes da
   equipe (os consultores podem sair pelo mesmo IP da empresa);
3. trocar para 429 com limite folgado acima do pico medido;
4. registrar a janela, o limite e a ação na seção 9 do `CLAUDE.md`.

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
  extensão do VS Code e na CLI, na máquina do responsável técnico. Houve
  também sessões na nuvem (Claude Code na web) com escrita no repositório pelo
  aplicativo do GitHub: 6 commits de autoria "Claude" em 28/09/2026 e o branch
  `claude/serene-noether-a9475t`, já incorporado ao `main`.
- **Conta:** pessoal, não corporativa, e a homologação da ferramenta não foi
  confirmada. Fica em exceção (E4, `excecoes.md`) até a conta corporativa.
- **Declaração no código:** os commits feitos com o agente levam o trailer
  `Co-Authored-By: Claude ...` (85 dos 96 commits em 13/12/2026, com os da
  adequação de segurança).
- **Origem e licença:** o código gerado é escrito para o projeto e passa pelas
  suítes de teste. Dependência nova só entra com aprovação, versão fixa e
  licença no repositório (`CLAUDE.md`, seção 6).

### Permissões e limites do agente

Ficam em `.claude/settings.json`, versionado, e valem para quem usar o Claude
Code neste repositório. `testes/teste-seguranca.mjs` cobra cada regra, inclusive
com comandos de exemplo.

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
  - nas sessões na nuvem: remover o acesso do aplicativo Claude ao repositório
    nas configurações do GitHub (Installed GitHub Apps);
  - na conta: `/logout` no Claude Code.
- **Revisão periódica:** a cada trimestre, conferir quem tem acesso ao
  repositório e à Vercel, os aplicativos do GitHub instalados (inclusive o do
  Claude) e os tokens de deploy, e se `.claude/settings.json` continua com
  essas regras.
