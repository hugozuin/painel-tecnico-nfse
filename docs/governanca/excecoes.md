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
| Risco | Código proprietário e dados de consulta em conta pessoal; site e repasse acessíveis a qualquer pessoa; plano Hobby não é para uso comercial; perfis de API Key gravados no navegador de cada consultor |
| Controles compensatórios | Repositório privado; nenhum segredo da aplicação no código; a API Key não passa pelo servidor, e no navegador só os perfis salvos pelo consultor ficam gravados (a chave digitada sem perfil fica só na aba); o repasse aceita só domínios do gov.br, sem guardar corpo nem certificado; CSP estrita; site não indexável; log estruturado sem dados sensíveis; varredura de dados sensíveis a cada teste; gancho `pre-push` que roda o `npm test` antes de publicar |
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
| Requisito | Na aplicação crítica, quem altera não aprova (Padrão, seção 4) |
| Situação | Um único mantenedor; revisão por testes automatizados e apoio de IA |
| Controles compensatórios | Mais de 600 verificações automatizadas, incluindo segurança e desempenho; commits pequenos, com mensagem descritiva |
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
| Plano de saída | Tecnologia confirma a homologação e fornece conta corporativa; revogar o aplicativo do GitHub ligado à conta pessoal |
| Responsável pelo aceite | A definir (Gerente ou Diretor, com Segurança da Informação) |
| Prazo proposto | Até a conta corporativa, no máximo 90 dias a partir do aceite |
