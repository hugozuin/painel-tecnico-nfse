# Exceções em aberto

Registro exigido pela Política de Governança (seção 10): justificativa, risco,
controles compensatórios, responsável pelo aceite e prazo. As exceções abaixo
são propostas; valem depois do aceite do dono do risco (Gerente ou Diretor, com
Segurança da Informação).

## E1: repositório, hospedagem e acesso fora dos recursos corporativos

| Campo | Conteúdo |
|---|---|
| Requisitos | Código no GitLab corporativo (Padrão, seção 2); hospedagem em recurso autorizado, com responsável pelo custo (Dados, seção 5; Padrão, seção 12); identidade corporativa com SSO (Padrão, seção 7) |
| Situação | Repositório privado no GitHub pessoal do responsável técnico; site e funções na Vercel em conta pessoal (plano Hobby); site sem login, assim como as prévias de branch (conferido em 23/12/2026; pendência na seção 9 do `CLAUDE.md`) |
| Justificativa | A ferramenta nasceu como apoio individual e passou a ser usada pela equipe antes das políticas; a migração depende de repositório, hospedagem e SSO fornecidos por Tecnologia |
| Risco | Código proprietário e dados de consulta em conta pessoal; site e repasse acessíveis a qualquer pessoa, e a versão de cada branch a quem tiver o endereço da prévia, antes da revisão; os Termos da Vercel (atualizados em 19/10/2026, lidos em 14/12/2026) restringem o Hobby a uso pessoal ou não comercial e permitem à Vercel desativar ou remover projeto Hobby, e uma ferramenta usada no trabalho dificilmente é uso pessoal (avaliar com Segurança da Informação e o Jurídico; os Termos não definem uso comercial); logs da função por 1 hora e sem envio a monitoramento externo no Hobby; perfis de API Key gravados no navegador de cada consultor, cifrados com uma chave que o próprio navegador guarda (E5); nomes de arquivo e números de linha da lib e do script do PlugNotas citados no de-para e no validador, propostos como Interna (dados-e-lgpd.md), acessíveis sem login |
| Controles compensatórios | Repositório privado; nenhum segredo da aplicação no código; a API Key não passa pelo servidor, e no navegador só os perfis salvos pelo consultor ficam gravados, cifrados com uma chave não exportável que o navegador guarda separada deles (a chave digitada sem perfil fica só na aba); o repasse aceita só domínios do gov.br, sem guardar corpo nem certificado; CSP estrita; site não indexável; log estruturado sem dados sensíveis; varredura de dados sensíveis no código e em todo o histórico do Git a cada teste; gancho `pre-push`, ligado pelo `npm install`, que roda o `npm test` antes de publicar; pipeline no GitHub Actions a cada push; repasse restrito às consultas do catálogo, a pedidos POST em JSON e a consultas com um par PEM de certificado e chave; pedido de navegador vindo de outro site é recusado, mas cliente fora do navegador (curl, script) passa, e a cadeia ICP-Brasil só é conferida pelo Nacional |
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
| Controles compensatórios | Cerca de 1.700 verificações automatizadas em 19 suítes, incluindo segurança, desempenho e a varredura do histórico, repetidas no GitHub Actions a cada push; gancho `pre-push` com o `npm test`; push no `main` e push forçado negados ao agente de IA por regras que comparam o texto do comando, o que reduz o risco mas pode ser contornado (operacao.md, "Permissões e limites do agente"); integração no `main` só pelo responsável técnico; Deployment Checks da Vercel, quando ligadas, seguram a produção até o pipeline passar; commits pequenos, com mensagem descritiva |
| Plano de saída | Indicar revisor e passar a integrar por Merge Request no GitLab |
| Responsável pelo aceite | A definir |
| Prazo proposto | Até a migração para o GitLab (E1) |

## E4: assistente de IA com conta pessoal

| Campo | Conteúdo |
|---|---|
| Requisitos | Conta, workspace ou identidade corporativa autorizada; vedado inserir em plataforma de IA não homologada código proprietário, credenciais, segredos, dados pessoais ou informação confidencial ou restrita (IA, seção 4; Padrão, seção 13) |
| Situação | O desenvolvimento usa o Claude Code com conta pessoal, sem confirmação de homologação. Houve sessões na nuvem com escrita no repositório pelo aplicativo do GitHub (6 commits em 28/09/2026 e a adequação à NT 009, em dezembro de 2026) |
| Justificativa | A ferramenta foi adotada antes das políticas e não há conta corporativa disponível |
| Risco | Código do Painel, de classificação Interna, processado por serviço externo sob os termos de uma conta pessoal; possibilidade de o agente ler dado de cliente, credencial ou insumo interno do PlugNotas; acesso de escrita de sessões na nuvem ao repositório |
| Controles compensatórios | `.claude/settings.json` versionado e testado, com regras que comparam o caminho lido pelas ferramentas de arquivo ou o texto do comando e por isso reduzem o risco sem ser barreira, já que um comando escrito de outro jeito ou um script escapa delas (operacao.md, "Permissões e limites do agente"): leitura negada de certificados, chaves, `.env` e insumos internos; sem publicação externa (artifacts e conectores do claude.ai negados); push no `main`, push forçado e deploy pela CLI negados; todo push, as CLIs da Vercel e do GitHub e mudanças nos próprios limites com confirmação humana. A barreira efetiva para publicar é a confirmação de cada push pelo responsável, o gancho `pre-push` e o pipeline. Varredura de dados sensíveis no código e em todo o histórico a cada teste; testes e exemplos só com dados fictícios |
| A confirmar | Se sessões anteriores leram insumos internos do PlugNotas ou notas reais (o gerador do de-para recebe esses insumos por parâmetro). O repositório não guarda as transcrições; quem confirma é o responsável técnico. A adequação à NT 009 não abriu insumo interno nem nota real; em 23/12/2026, um zip com notas reais foi anexado à sessão na nuvem, sem ser aberto pelo agente (operacao.md, "Uso de IA"), e falta decidir se o caso vai a Segurança da Informação |
| Plano de saída | Tecnologia confirma a homologação e fornece conta corporativa; desinstalar e revogar o aplicativo do GitHub ligado à conta pessoal e, se o `/web-setup` foi usado, a credencial do `gh` enviada à conta do Claude (operacao.md, "Rastreabilidade, supervisão e interrupção") |
| Responsável pelo aceite | A definir (Gerente ou Diretor, com Segurança da Informação) |
| Prazo proposto | Até a conta corporativa, no máximo 90 dias a partir do aceite |

## E5: perfis de API Key cifrados no navegador, com a chave no mesmo navegador

| Campo | Conteúdo |
|---|---|
| Requisito | Credencial guardada com criptografia em repouso, em nível de campo e com chave separada (Padrão, seção 9.3); a API Key é informação Restrita (dados-e-lgpd.md) |
| Situação | Pela decisão do Hugo de 21/12/2026 (`CLAUDE.md`, seção 8), os perfis de API Key ficam no localStorage do navegador do consultor cifrados automaticamente, sem senha (`js/perfis.js`): AES-GCM 256 em cada campo (apelido e chave), IV aleatório de 12 bytes por campo e dados adicionais que ligam cada cifra ao perfil e ao campo. A chave é criada pelo próprio navegador, não pode ser exportada e fica no IndexedDB, separada dos perfis (`js/chave-dos-perfis.js`), gravada com durabilidade `strict` antes de a lista sem cifra ser apagada. Perfis sem cifra gravados por versão anterior são cifrados ao abrir a tela ou na próxima operação, sem pergunta; só a troca da API Key de um perfil já cifrado pede confirmação. A chave de um perfil carregado fica só na memória da aba. Num perfil novo, apelido com até 200 caracteres e API Key com até 512. Substitui o cofre com senha de 14/12/2026, que não chegou ao `main`: a senha pedida a cada abertura era complexa demais para o dia a dia. Até esta versão entrar no `main`, o site publicado grava os perfis sem criptografia (decisão de 29/09/2026) |
| Justificativa | A API Key deixa de ficar em texto aberto no localStorage, e a chave fica num armazenamento separado dos dados, como recomenda a OWASP ("Where possible, encryption keys should be stored in a separate location from encrypted data", Cryptographic Storage Cheat Sheet). Atende só em parte ao Padrão Técnico (seção 9.3): chave e perfis ficam no mesmo navegador, e o próprio navegador abre os perfis, sem nada que só o consultor saiba. A opção que atende por inteiro sem servidor é a senha, que o uso diário recusou |
| Riscos residuais | Quem usa o mesmo navegador, com a mesma conta do computador, consegue usar os perfis e ver a API Key pelo botão do campo; script que rode na origem do painel (XSS, extensão com acesso ao site) consegue usar a chave para decifrar os perfis, mesmo sem poder exportá-la, como já lê o campo da API Key; quem copiar a pasta inteira do navegador pode recuperar a chave e decifrar os perfis, porque a especificação não garante que o material da chave fique fora do disco ou cifrado ("Any application or user that has access to the device storage may be able to recover the key material", W3C Web Cryptography API, seção de segurança para desenvolvedores); copiar só o localStorage não basta; programa malicioso no computador lê o que o navegador lê; o navegador pode descartar o IndexedDB quando falta espaço em disco (MDN, Storage quotas and eviction criteria), e então os perfis aparecem como ilegíveis e o consultor salva de novo; quem gravar no localStorage da origem pode, pela chave antiga, incluir um perfil novo, até com apelido parecido com o de outro, porque só a troca da API Key de um perfil já cifrado pede confirmação; uma aba ainda aberta com a versão anterior grava perfis sem cifra na chave antiga até ser recarregada, e eles ficam assim até a próxima abertura do painel novo; a chave digitada sem perfil fica no sessionStorage da aba (decisão de 29/09/2026), que o navegador pode gravar em disco para restaurar a sessão |
| Controles compensatórios | CSP estrita, sem script inline nem de terceiros, e nenhum `innerHTML` com dado dinâmico (contra XSS); a chave que cifra não pode ser exportada; a API Key só vai para a origem fixa da API PlugNotas; respostas do repasse com CSP `sandbox`; popup "Como a API Key fica guardada", que diz que quem usa o navegador consegue usar os perfis e orienta a não salvar perfis em computador compartilhado; botão "Apagar todos os perfis", que também apaga a chave que cifra; confirmação antes de a lista da versão anterior trocar a API Key de um perfil já cifrado; a chave de um perfil carregado fica só na memória da aba, e a chave digitada sem perfil, o perfil ativo e a lista do Resolve ficam só na aba; `teste-perfis.mjs` e `teste-seguranca.mjs` cobram a cifra, a integridade, a chave não exportável e nenhuma API Key legível nos armazenamentos, e `verificar-csp.mjs` confere a cifra num Chrome real |
| Plano de saída | Segurança da Informação avalia se a cifra automática basta para a classificação Restrita. Se não bastar, a volta é a senha (o cofre de 14/12/2026 fica no histórico do Git) ou um cofre corporativo, com a hospedagem corporativa e o SSO. Retirar a leitura da chave antiga quando os consultores já tiverem aberto a versão nova, com o prazo definido no aceite desta exceção. Mudança de algoritmo, do lugar da chave ou dos limites exige teste e registro aqui |
| Responsável pelo aceite | A definir (Gerente ou Diretor, com Segurança da Informação) |
| Prazo proposto | Até a validação de Segurança da Informação, no máximo 90 dias a partir do aceite |
