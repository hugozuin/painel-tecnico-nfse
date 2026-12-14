# Exceções em aberto

Registro exigido pela Política de Governança (seção 10): justificativa, risco,
controles compensatórios, responsável pelo aceite e prazo. As exceções abaixo
são propostas; valem depois do aceite do dono do risco (Gerente ou Diretor, com
Segurança da Informação).

## E1: repositório, hospedagem e acesso fora dos recursos corporativos

| Campo | Conteúdo |
|---|---|
| Requisitos | Código no GitLab corporativo (Padrão, seção 2); hospedagem em recurso autorizado, com responsável pelo custo (Dados, seção 5; Padrão, seção 12); identidade corporativa com SSO (Padrão, seção 7) |
| Situação | Repositório privado no GitHub pessoal do responsável técnico; site e funções na Vercel em conta pessoal (plano Hobby); site sem login |
| Justificativa | A ferramenta nasceu como apoio individual e passou a ser usada pela equipe antes das políticas; a migração depende de repositório, hospedagem e SSO fornecidos por Tecnologia |
| Risco | Código proprietário e dados de consulta em conta pessoal; site e repasse acessíveis a qualquer pessoa; os Termos da Vercel (atualizados em 19/10/2026, lidos em 14/12/2026) restringem o Hobby a uso pessoal ou não comercial e permitem à Vercel desativar ou remover projeto Hobby, e uma ferramenta usada no trabalho dificilmente é uso pessoal (avaliar com Segurança da Informação e o Jurídico; os Termos não definem uso comercial); logs da função por 1 hora e sem envio a monitoramento externo no Hobby; perfis de API Key gravados no navegador de cada consultor (E5); conteúdo proposto como Interna (lado PlugNotas do de-para, dados-e-lgpd.md) acessível sem login |
| Controles compensatórios | Repositório privado; nenhum segredo da aplicação no código; a API Key não passa pelo servidor, e no navegador só os perfis salvos pelo consultor ficam gravados (a chave digitada sem perfil fica só na aba); o repasse aceita só domínios do gov.br, sem guardar corpo nem certificado; CSP estrita; site não indexável; log estruturado sem dados sensíveis; varredura de dados sensíveis no código e em todo o histórico do Git a cada teste; gancho `pre-push`, ligado pelo `npm install`, que roda o `npm test` antes de publicar; pipeline no GitHub Actions a cada push; repasse restrito às consultas do catálogo, a pedidos POST da própria origem e a consultas com certificado |
| Plano de saída | Onda 3 do plano de conformidade: GitLab corporativo com pipeline, hospedagem corporativa com SSO e WAF (OCI São Paulo, preferência da política, ou conta corporativa da Vercel) |
| Responsável pelo aceite | A definir |
| Prazo proposto | 90 dias a partir do aceite |

## E2: stack do front-end sem React ou Vue

| Campo | Conteúdo |
|---|---|
| Requisito | Tecnologias homologadas ou justificativa aprovada por Arquitetura (Padrão, seção 1) |
| Justificativa | operacao.md, "Justificativa da stack" |
| Risco | Baixo: menos padronização com outras aplicações |
| Responsável pelo aceite | Arquitetura |
| Prazo proposto | Permanente, se aprovada |

## E3: revisão independente

| Campo | Conteúdo |
|---|---|
| Requisitos | Na aplicação crítica, quem altera não aprova (Padrão, seção 4); `main` protegido, com integração por Merge Request (Padrão, seção 3) |
| Situação | Um único mantenedor; revisão por testes automatizados e apoio de IA. No GitHub Free, o repositório privado não tem proteção de branch: nada no servidor impede push direto ou forçado no `main`, que vai ao ar a cada commit (operacao.md, "Proteção do `main`") |
| Controles compensatórios | Cerca de 900 verificações automatizadas em 14 suítes, incluindo segurança, desempenho e a varredura do histórico, repetidas no GitHub Actions a cada push; gancho `pre-push` com o `npm test`; push no `main` e push forçado negados ao agente de IA; integração no `main` só pelo responsável técnico; Deployment Checks da Vercel, quando ligadas, seguram a produção até o pipeline passar; commits pequenos, com mensagem descritiva |
| Plano de saída | Indicar revisor e passar a integrar por Merge Request no GitLab |
| Responsável pelo aceite | A definir |
| Prazo proposto | Até a migração para o GitLab (E1) |

## E4: assistente de IA com conta pessoal

| Campo | Conteúdo |
|---|---|
| Requisitos | Conta, workspace ou identidade corporativa autorizada; vedado inserir em plataforma de IA não homologada código proprietário, credenciais, segredos, dados pessoais ou informação confidencial ou restrita (IA, seção 4; Padrão, seção 13) |
| Situação | O desenvolvimento usa o Claude Code com conta pessoal, sem confirmação de homologação. Houve sessões na nuvem com escrita no repositório pelo aplicativo do GitHub (6 commits em 28/09/2026) |
| Justificativa | A ferramenta foi adotada antes das políticas e não há conta corporativa disponível |
| Risco | Código do Painel, de classificação Interna, processado por serviço externo sob os termos de uma conta pessoal; possibilidade de o agente ler dado de cliente, credencial ou insumo interno do PlugNotas; acesso de escrita de sessões na nuvem ao repositório |
| Controles compensatórios | `.claude/settings.json` versionado e testado: leitura negada de certificados, chaves, `.env` e insumos internos; sem publicação externa (artifacts e conectores do claude.ai negados); push no `main`, push forçado e deploy pela CLI negados; todo push, as CLIs da Vercel e do GitHub e mudanças nos próprios limites com confirmação humana. Varredura de dados sensíveis no código e em todo o histórico a cada teste; testes e exemplos só com dados fictícios |
| A confirmar | Se sessões anteriores leram insumos internos do PlugNotas ou notas reais (o gerador do de-para recebe esses insumos por parâmetro). O repositório não guarda as transcrições; quem confirma é o responsável técnico |
| Plano de saída | Tecnologia confirma a homologação e fornece conta corporativa; desinstalar e revogar o aplicativo do GitHub ligado à conta pessoal e, se o `/web-setup` foi usado, a credencial do `gh` enviada à conta do Claude (operacao.md, "Rastreabilidade, supervisão e interrupção") |
| Responsável pelo aceite | A definir (Gerente ou Diretor, com Segurança da Informação) |
| Prazo proposto | Até a conta corporativa, no máximo 90 dias a partir do aceite |

## E5: perfis de API Key sem criptografia em repouso

| Campo | Conteúdo |
|---|---|
| Requisito | Credencial guardada com criptografia em repouso, em nível de campo e com chave separada (Padrão, seção 9.3); a API Key é informação Restrita (dados-e-lgpd.md) |
| Situação | Os perfis de API Key (apelido e chave) ficam no localStorage do navegador do consultor, sem criptografia, até serem apagados na tela ou até a limpeza dos dados do navegador. Decisão do Hugo em 29/09/2026 (`CLAUDE.md`, seção 8) |
| Justificativa | Os perfis precisam durar entre aberturas do site. Cifrar no navegador com a chave guardada no mesmo navegador não protege contra quem consegue ler os dados dele; a proteção real exige uma senha digitada a cada abertura, o que muda o uso da tela |
| Risco | Quem tiver acesso ao perfil do navegador (computador compartilhado, malware, extensão maliciosa) ou conseguir executar script na origem do site lê as API Keys salvas, que dão acesso às contas dos clientes no PlugNotas, inclusive a cancelamento de nota |
| Controles compensatórios | CSP estrita, sem script inline nem de terceiros, e nenhum `innerHTML` com dado dinâmico (contra XSS); a chave só vai para a origem fixa da API PlugNotas; respostas do repasse com CSP `sandbox`; popup "Como a API Key fica guardada", que orienta a não salvar perfis em computador compartilhado; botão "Apagar todos os perfis"; a chave digitada sem perfil, o perfil ativo e a lista do Resolve ficam só na aba |
| Plano de saída | Segurança da Informação escolhe entre: senha pedida a cada abertura, com os perfis cifrados no navegador (Web Crypto, AES-GCM com chave derivada da senha por PBKDF2); guardar só o apelido e pedir a chave a cada sessão; ou cofre corporativo com o SSO da hospedagem corporativa. Qualquer opção muda a tela e precisa da aprovação do Hugo (`CLAUDE.md`, seção 8) |
| Responsável pelo aceite | A definir (Gerente ou Diretor, com Segurança da Informação) |
| Prazo proposto | Até a decisão de Segurança da Informação, no máximo 90 dias a partir do aceite |
