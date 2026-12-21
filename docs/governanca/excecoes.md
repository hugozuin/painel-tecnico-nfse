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
| Risco | Código proprietário e dados de consulta em conta pessoal; site e repasse acessíveis a qualquer pessoa; os Termos da Vercel (atualizados em 19/10/2026, lidos em 14/12/2026) restringem o Hobby a uso pessoal ou não comercial e permitem à Vercel desativar ou remover projeto Hobby, e uma ferramenta usada no trabalho dificilmente é uso pessoal (avaliar com Segurança da Informação e o Jurídico; os Termos não definem uso comercial); logs da função por 1 hora e sem envio a monitoramento externo no Hobby; perfis de API Key gravados no navegador de cada consultor, cifrados com a senha do cofre (E5); nomes de arquivo e números de linha da lib e do script do PlugNotas citados no de-para e no validador, propostos como Interna (dados-e-lgpd.md), acessíveis sem login |
| Controles compensatórios | Repositório privado; nenhum segredo da aplicação no código; a API Key não passa pelo servidor, e no navegador só os perfis salvos pelo consultor ficam gravados, cifrados com a senha do cofre (a chave digitada sem perfil fica só na aba); o repasse aceita só domínios do gov.br, sem guardar corpo nem certificado; CSP estrita; site não indexável; log estruturado sem dados sensíveis; varredura de dados sensíveis no código e em todo o histórico do Git a cada teste; gancho `pre-push`, ligado pelo `npm install`, que roda o `npm test` antes de publicar; pipeline no GitHub Actions a cada push; repasse restrito às consultas do catálogo, a pedidos POST em JSON e a consultas com um par PEM de certificado e chave; pedido de navegador vindo de outro site é recusado, mas cliente fora do navegador (curl, script) passa, e a cadeia ICP-Brasil só é conferida pelo Nacional |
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
| Controles compensatórios | Cerca de 1.000 verificações automatizadas em 15 suítes, incluindo segurança, desempenho e a varredura do histórico, repetidas no GitHub Actions a cada push; gancho `pre-push` com o `npm test`; push no `main` e push forçado negados ao agente de IA por regras que comparam o texto do comando, o que reduz o risco mas pode ser contornado (operacao.md, "Permissões e limites do agente"); integração no `main` só pelo responsável técnico; Deployment Checks da Vercel, quando ligadas, seguram a produção até o pipeline passar; commits pequenos, com mensagem descritiva |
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
| Controles compensatórios | `.claude/settings.json` versionado e testado, com regras que comparam o caminho lido pelas ferramentas de arquivo ou o texto do comando e por isso reduzem o risco sem ser barreira, já que um comando escrito de outro jeito ou um script escapa delas (operacao.md, "Permissões e limites do agente"): leitura negada de certificados, chaves, `.env` e insumos internos; sem publicação externa (artifacts e conectores do claude.ai negados); push no `main`, push forçado e deploy pela CLI negados; todo push, as CLIs da Vercel e do GitHub e mudanças nos próprios limites com confirmação humana. A barreira efetiva para publicar é a confirmação de cada push pelo responsável, o gancho `pre-push` e o pipeline. Varredura de dados sensíveis no código e em todo o histórico a cada teste; testes e exemplos só com dados fictícios |
| A confirmar | Se sessões anteriores leram insumos internos do PlugNotas ou notas reais (o gerador do de-para recebe esses insumos por parâmetro). O repositório não guarda as transcrições; quem confirma é o responsável técnico |
| Plano de saída | Tecnologia confirma a homologação e fornece conta corporativa; desinstalar e revogar o aplicativo do GitHub ligado à conta pessoal e, se o `/web-setup` foi usado, a credencial do `gh` enviada à conta do Claude (operacao.md, "Rastreabilidade, supervisão e interrupção") |
| Responsável pelo aceite | A definir (Gerente ou Diretor, com Segurança da Informação) |
| Prazo proposto | Até a conta corporativa, no máximo 90 dias a partir do aceite |

## E5: perfis de API Key cifrados no navegador, a validar

| Campo | Conteúdo |
|---|---|
| Requisito | Credencial guardada com criptografia em repouso, em nível de campo e com chave separada (Padrão, seção 9.3); a API Key é informação Restrita (dados-e-lgpd.md) |
| Situação | Desde 14/12/2026 (decisão delegada pelo Hugo, `CLAUDE.md`, seção 8), os perfis de API Key ficam no localStorage do navegador do consultor cifrados com a senha do cofre (`js/cofre.js`): AES-GCM 256 em cada campo (apelido e chave), IV aleatório de 12 bytes por campo e dados adicionais que ligam cada cifra ao perfil e ao campo; chave derivada da senha por PBKDF2-HMAC-SHA-256 com 600.000 iterações (OWASP) e sal aleatório de 16 bytes. A senha não é gravada; a chave derivada não é extraível e fica só na memória da aba, que bloqueia ao recarregar ou fechar. Senha de 15 a 256 caracteres, sem regra de composição (NIST SP 800-63B-4), recusando repetição, sequência de teclas e só números com o nome do produto. O cofre fica numa chave própria do localStorage; perfis sem cifra gravados por versão anterior na chave antiga ficam indisponíveis até o consultor criar a senha (ou desbloquear o cofre, se ele já existir), e então entram no cofre e a lista sem cifra é apagada; na criação da senha, a decifração é conferida antes de apagar, e ao desbloquear é conferido o formato do cofre montado. Desde 21/12/2026 (aprovado pelo Hugo), a lista da chave antiga só troca a API Key de um perfil que já está no cofre com a confirmação do consultor, pedida depois da senha; recusada, a chave do cofre continua e a outra é apagada. A chave de um perfil carregado fica só na memória da aba e sai do campo ao bloquear. Limites de 500 perfis, apelido com até 200 caracteres e API Key com até 512, conferidos antes de cifrar. Até 14/12/2026 os perfis ficavam sem criptografia (decisão do Hugo de 29/09/2026) |
| Justificativa | Atende no navegador à criptografia em nível de campo com chave separada: a chave vem da senha, que fica fora do navegador. Foi a primeira opção do plano de saída registrado aqui e é a que mantém os perfis entre aberturas sem servidor nem segredo da aplicação. A exceção continua aberta até Segurança da Informação validar os parâmetros e aceitar os riscos residuais |
| Riscos residuais | Script que rode na origem do painel com o cofre aberto (XSS, extensão com acesso ao site) lê as chaves decifradas, como já lê o campo da API Key; programa malicioso no computador captura a senha ao ser digitada; quem copiar o localStorage pode testar senhas fora do navegador, sem limite de tentativas, e a proteção depende da senha escolhida (600.000 iterações por tentativa); quem tiver acesso ao navegador pode apagar o cofre, sem ler as chaves, e cofre alterado é recusado pela verificação da senha e pelos dados adicionais de cada cifra; quem gravar no localStorage da origem (acesso ao navegador, extensão ou XSS) pode, pela chave antiga e sem a senha, incluir um perfil novo, até com apelido parecido com o de outro, porque só a troca da API Key de um perfil do cofre pede confirmação; pode também apagar o cofre e deixar uma lista na chave antiga, e então o painel pede para criar uma senha, em vez da senha do cofre, o que indica ao consultor que o cofre sumiu; senha esquecida perde os perfis, por desenho; uma aba ainda aberta com a versão anterior ao cofre grava perfis sem cifra na chave antiga até ser recarregada, e eles ficam assim até o próximo desbloqueio do cofre; a chave digitada sem perfil fica no sessionStorage da aba (decisão de 29/09/2026), que o navegador pode gravar em disco para restaurar a sessão |
| Controles compensatórios | CSP estrita, sem script inline nem de terceiros, e nenhum `innerHTML` com dado dinâmico (contra XSS); a chave só vai para a origem fixa da API PlugNotas; respostas do repasse com CSP `sandbox`; popup "Como a API Key fica guardada", que explica o cofre e orienta a não salvar perfis em computador compartilhado; botões Bloquear e "Apagar todos os perfis", que funciona com o cofre bloqueado; confirmação, depois da senha, antes de a lista da versão anterior trocar a API Key de um perfil do cofre; a chave de um perfil carregado fica só na memória da aba, e a chave digitada sem perfil, o perfil ativo e a lista do Resolve ficam só na aba; `teste-cofre.mjs` e `teste-seguranca.mjs` cobram a cifra, a integridade e a ausência da senha em armazenamentos, logs, DOM e campos, e `verificar-csp.mjs` abre o cofre num Chrome real |
| Plano de saída | Segurança da Informação valida algoritmo, iterações e política da senha; com a hospedagem corporativa e o SSO, avaliar cofre corporativo no lugar da senha local. Retirar a leitura da chave antiga quando os consultores já tiverem migrado os perfis, com o prazo definido no aceite desta exceção. Mudança de parâmetro exige teste e registro aqui |
| Responsável pelo aceite | A definir (Gerente ou Diretor, com Segurança da Informação) |
| Prazo proposto | Até a validação de Segurança da Informação, no máximo 90 dias a partir do aceite |
