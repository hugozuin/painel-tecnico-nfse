import json

from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib import colors
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import (BaseDocTemplate, PageTemplate, Frame, Paragraph, Spacer, Table,
                                TableStyle, KeepTogether, NextPageTemplate, PageBreak)
from reportlab.graphics import renderPDF
from svglib.svglib import svg2rlg
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
VERSAO = json.loads((RAIZ / "package.json").read_text(encoding="utf-8"))["version"].rsplit(".", 1)[0]

INDIGO_ESCURO = colors.HexColor("#2D2A8C")
INDIGO_MEDIO = colors.HexColor("#4A44C4")
INDIGO_CLARO = colors.HexColor("#6C63E0")
TEXTO_FORTE = colors.HexColor("#25234F")
TEXTO_BASE = colors.HexColor("#3C3A66")
TEXTO_SUAVE = colors.HexColor("#7B7A9B")
BORDA = colors.HexColor("#E3E4F0")
FUNDO_SUAVE = colors.HexColor("#F7F8FC")

titulo_capa = ParagraphStyle("tituloCapa", fontName="Helvetica-Bold", fontSize=28, leading=34, textColor=colors.white)
subtitulo_capa = ParagraphStyle("subtituloCapa", fontName="Helvetica", fontSize=12.5, leading=18, textColor=colors.HexColor("#DCDAF7"))
secao = ParagraphStyle("secao", fontName="Helvetica-Bold", fontSize=15.5, leading=20, textColor=INDIGO_ESCURO, spaceBefore=16, spaceAfter=8, keepWithNext=1)
subsecao = ParagraphStyle("subsecao", fontName="Helvetica-Bold", fontSize=11.5, leading=15, textColor=INDIGO_MEDIO, spaceBefore=10, spaceAfter=5, keepWithNext=1)
corpo = ParagraphStyle("corpo", fontName="Helvetica", fontSize=9.8, leading=14.5, textColor=TEXTO_BASE, spaceAfter=7)
lista = ParagraphStyle("lista", parent=corpo, leftIndent=12, bulletIndent=2, spaceAfter=4)
nota = ParagraphStyle("nota", fontName="Helvetica-Oblique", fontSize=9, leading=13, textColor=TEXTO_SUAVE, spaceAfter=7)
celula = ParagraphStyle("celula", fontName="Helvetica", fontSize=8.6, leading=12, textColor=TEXTO_BASE)
celula_forte = ParagraphStyle("celulaForte", parent=celula, fontName="Helvetica-Bold", textColor=TEXTO_FORTE)
celula_cabecalho = ParagraphStyle("celulaCabecalho", parent=celula, fontName="Helvetica-Bold", textColor=colors.white)

LOGO = svg2rlg(str(RAIZ / "assets" / "logo.svg"))


def desenhar_logo(canvas, x, y, altura):
    escala = altura / LOGO.height
    canvas.saveState()
    canvas.translate(x, y)
    canvas.scale(escala, escala)
    renderPDF.draw(LOGO, canvas, 0, 0)
    canvas.restoreState()


def desenhar_capa(canvas, doc):
    largura, altura = A4
    canvas.saveState()
    canvas.setFillColor(INDIGO_ESCURO)
    canvas.rect(0, 0, largura, altura, fill=1, stroke=0)
    canvas.setFillColor(INDIGO_MEDIO)
    canvas.rect(0, altura - 480, largura, 480, fill=1, stroke=0)
    canvas.setFillColor(INDIGO_CLARO)
    canvas.rect(0, altura - 486, largura, 6, fill=1, stroke=0)
    canvas.restoreState()
    desenhar_logo(canvas, 20 * mm, altura - 42 * mm, 9 * mm)


def desenhar_pagina(canvas, doc):
    largura, altura = A4
    canvas.saveState()
    canvas.setFillColor(INDIGO_ESCURO)
    canvas.rect(0, altura - 16 * mm, largura, 16 * mm, fill=1, stroke=0)
    canvas.restoreState()
    desenhar_logo(canvas, 20 * mm, altura - 11.2 * mm, 4.2 * mm)
    canvas.saveState()
    canvas.setFillColor(colors.HexColor("#CFCCF5"))
    canvas.setFont("Helvetica", 8)
    canvas.drawRightString(largura - 20 * mm, altura - 10.2 * mm, "Painel Técnico NFS-e · Consultoria Técnica NFS-e")
    canvas.setStrokeColor(BORDA)
    canvas.setLineWidth(0.6)
    canvas.line(20 * mm, 15 * mm, largura - 20 * mm, 15 * mm)
    canvas.setFillColor(TEXTO_SUAVE)
    canvas.drawString(20 * mm, 10 * mm, "Documento interno · Desenvolvido por Hugo Zuin")
    canvas.drawRightString(largura - 20 * mm, 10 * mm, f"Página {doc.page - 1}")
    canvas.restoreState()


def tabela(dados, larguras):
    linhas = [[Paragraph(texto, celula_cabecalho) for texto in dados[0]]]
    linhas += [[Paragraph(texto, celula_forte if indice == 0 else celula) for indice, texto in enumerate(linha)] for linha in dados[1:]]
    componente = Table(linhas, colWidths=larguras, repeatRows=1)
    componente.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), INDIGO_ESCURO),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, FUNDO_SUAVE]),
        ("GRID", (0, 0), (-1, -1), 0.5, BORDA),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 7), ("RIGHTPADDING", (0, 0), (-1, -1), 7),
        ("TOPPADDING", (0, 0), (-1, -1), 6), ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
    ]))
    return componente


def item(texto):
    return Paragraph(texto, lista, bulletText="•")


def construir():
    documento = BaseDocTemplate(str(RAIZ / "documentacao.pdf"), pagesize=A4, leftMargin=20 * mm, rightMargin=20 * mm,
                                topMargin=24 * mm, bottomMargin=20 * mm,
                                title="Manual do Painel Técnico NFS-e", author="Hugo Zuin")
    largura_util = A4[0] - 40 * mm
    documento.addPageTemplates([
        PageTemplate(id="capa", frames=[Frame(20 * mm, 20 * mm, largura_util, A4[1] - 40 * mm)], onPage=desenhar_capa),
        PageTemplate(id="conteudo", frames=[Frame(20 * mm, 20 * mm, largura_util, A4[1] - 44 * mm)], onPage=desenhar_pagina),
    ])
    h = []
    h += [Spacer(1, 190), Paragraph("Painel Técnico NFS-e", titulo_capa), Spacer(1, 16),
          Paragraph("Manual de uso da ferramenta interna da Consultoria Técnica NFS-e.<br/>"
                    "Operações da API PlugNotas e do Ambiente Nacional, de-para do XML,<br/>"
                    "relação IBS e CBS, validador de JSON e situação da NT 009.", subtitulo_capa),
          Spacer(1, 40), Paragraph(f"Versão {VERSAO}", subtitulo_capa), Paragraph("Dezembro de 2026", subtitulo_capa),
          Paragraph("Desenvolvido por Hugo Zuin · Uso interno TecnoSpeed", subtitulo_capa),
          NextPageTemplate("conteudo"), PageBreak()]

    h.append(Paragraph("1. O que é o painel", secao))
    h.append(Paragraph("O painel reúne as tarefas que a consultoria técnica repete durante o atendimento. Cada rota da "
                       "API tem a sua tela, escolhida no menu da esquerda, e cada tela abre com o título e uma legenda "
                       "do que ela faz. Tudo roda no navegador do consultor: as chamadas ao PlugNotas saem do seu "
                       "computador direto para a API, com a API Key informada na tela.", corpo))
    h.append(Paragraph("O menu agrupa as telas em Notas, Empresa, Nacional e Ferramentas. Telas que "
                       "alteram ou apagam dado aparecem marcadas como sensíveis e pedem confirmação antes de executar.", corpo))

    h.append(Paragraph("2. Credencial", secao))
    h.append(Paragraph("A API Key fica no topo das telas do PlugNotas. Os perfis guardam chaves por apelido e ficam "
                       "gravados no navegador, cifrados, mesmo depois de fechar o site, até serem "
                       "apagados na tela ou até a limpeza dos dados do navegador; isso ajuda a alternar entre contas sem "
                       "rodar um lote na conta errada. Não salve perfis em computador compartilhado. A chave digitada sem "
                       "perfil fica só na aba e some quando ela é fechada. Passar o mouse no ícone ? ao lado de Perfis "
                       "salvos mostra esse resumo. O botão Apagar todos os perfis limpa todos de uma vez, com "
                       "confirmação. A chave só segue para a API PlugNotas. As telas do Nacional não usam a API Key: "
                       "passam pelo repasse da aplicação e exigem certificado digital.", corpo))
    h.append(Paragraph("A cifra é automática e não pede senha: o próprio navegador cria a chave que cifra os perfis e a "
                       "guarda separada deles. A API Key do perfil não fica em texto aberto, mas quem usa o mesmo "
                       "navegador consegue usar os perfis. Perfis salvos por versões anteriores, sem cifra, são cifrados "
                       "na primeira abertura. Se uma versão anterior, ainda aberta em outra aba, gravar outra chave para "
                       "um perfil já salvo, o painel pergunta antes de trocar: confirme só se foi você que salvou essa "
                       "chave. A chave de um perfil carregado fica só na memória da aba e volta sozinha ao campo ao "
                       "recarregar a página. Digitar outra chave no campo troca o perfil ativo pela chave digitada. Se o "
                       "cartão mostrar Perfis ilegíveis, a chave que cifrava os perfis não está mais no navegador: use "
                       "Apagar todos os perfis e salve de novo.", corpo))

    h.append(Paragraph("3. Resolve em lote", secao))
    h.append(Paragraph("A rota de resolve confirma apenas que a solicitação foi recebida. Por isso o painel lê a "
                       "situação da nota antes do resolve, dispara o resolve e consulta de novo depois. No modo do "
                       "emissor Nacional, a consulta de eventos vem antes e a espera acontece uma única vez para o lote.", corpo))
    h.append(KeepTogether(tabela([
        ["Resultado", "O que significa", "O que fazer"],
        ["Resolvido", "A nota estava em outra situação e passou a concluída.", "Nada. O objetivo foi atingido."],
        ["Já estava concluída", "A situação já era concluída antes do resolve.", "Conferir se o problema relatado é outro."],
        ["Continua rejeitada", "O resolve foi aceito, mas a nota segue rejeitada.", "Ler a mensagem da prefeitura."],
        ["Cancelada na prefeitura", "A consulta retornou a nota como cancelada.", "Confirmar com o cliente."],
        ["Ainda em processamento", "A situação seguia em andamento no fim das verificações.", "Consultar de novo em alguns minutos."],
        ["Resolve recusado pela API", "A API recusou a solicitação.", "Ler a mensagem de retorno."],
        ["Cancelado", "O consultor cancelou antes de a nota terminar. A mensagem diz se o resolve chegou a ser aceito.",
         "Usar Reprocessar apenas as falhas, que inclui as canceladas."],
    ], [95, 200, 170])))
    h.append(Spacer(1, 6))

    h.append(Paragraph("4. Consultas, empresa, arquivos, ciclo de vida e Nacional", secao))
    h.append(Paragraph("A Consulta de notas reúne numa tela só as consultas por ID, por idIntegracao e por período. "
                       "Pelo ID, um toggle troca entre a consulta simplificada e a completa; as outras formas têm uma "
                       "versão só, e o toggle fica desabilitado.", corpo))
    h.append(Paragraph("O grupo Empresa reúne Cadastro da empresa, Webhook e Certificado. Todas são "
                       "telas de leitura; a única ação é o envio de teste do webhook, que dispara um exemplo de "
                       "notificação ao endpoint configurado e pede confirmação antes.", corpo))
    h.append(Paragraph("Download de XML e de PDF salvam um arquivo por linha da lista. Regerar PDF, e-mail, cancelamento, "
                       "status do cancelamento, eventos, sincronização e interrupção seguem o catálogo de rotas. As telas "
                       "do Nacional consultam convênio, alíquota e serviços do município, benefício, cadastro do contribuinte, "
                       "NFSe por chave e DPS, com escolha entre produção e produção restrita. O DANFSe sai pela Consulta "
                       "Pública, pelo Portal do Contribuinte ou pelo Painel Municipal, porque o Nacional desativou essa API "
                       "em 03/08/2026.", corpo))
    h.append(Paragraph("Serviços do município lista tudo o que o município parametrizou em uma data. O benefício é consultado "
                       "pelo número dele, de 14 dígitos (tag nBM da nota), junto do código IBGE do município, e não pelo CPF "
                       "ou CNPJ.", corpo))
    h.append(Paragraph("Desde 08/12/2026 a produção do Nacional tem dois ambientes. A nota do PlugNotas sem versaoEsquema ou "
                       "com RTC007 fica no ambiente 1, com o leiaute 1.01; a nota com RTC009 fica no ambiente 2, com o "
                       "leiaute 1.02. As consultas de NFSe por chave e de DPS começam pelo ambiente 1 e, se ele responder que a "
                       "nota não existe, seguem para o 2. Com letras na chave ou na DPS, vão direto ao 2, porque o ambiente 1 só "
                       "aceita números. O retorno mostra a resposta de cada ambiente consultado. Qualquer outra falha encerra "
                       "a consulta no ambiente em que aconteceu. Você pode colar o identificador como está no XML, com NFS ou "
                       "DPS no começo.", corpo))
    h.append(Paragraph("As consultas do Nacional passam por um repasse da própria aplicação, porque os servidores do "
                       "gov.br não aceitam chamadas direto do navegador. Rodando o painel localmente essas telas não funcionam.", nota))

    h.append(Paragraph("Cada consulta mostra o retorno completo num campo próprio, com o status HTTP, o tipo do conteúdo, "
                       "o tempo e a URL chamada no Nacional. Quando o repasse não consegue falar com o Nacional, o campo "
                       "traz o motivo e uma orientação.", corpo))
    h.append(Paragraph("As consultas do Nacional exigem certificado digital na conexão. Carregue um certificado A1 ICP-Brasil "
                       "(.pfx ou .p12) e a senha no cartão Certificado digital; pode ser de qualquer CNPJ, menos na consulta de "
                       "DPS, em que o Nacional só devolve a chave da nota ao prestador, ao tomador ou ao intermediário. O arquivo e a "
                       "senha são lidos no navegador, e só a chave e o certificado seguem para o repasse durante a "
                       "consulta, sem serem guardados. A senha é apagada do campo depois de cada leitura do arquivo, "
                       "com ou sem sucesso. Ao recarregar a página, carregue o certificado de novo.", corpo))

    h.append(Paragraph("5. De-para do Nacional", secao))
    h.append(Paragraph("O XML da NFS-e tem dois leiautes em uso, e o seletor no alto da tela escolhe qual consultar: o 1.02, da "
                       "NT 009, para a nota com versaoEsquema RTC009, e o 1.01, para a nota com RTC007 ou sem o campo. A tela "
                       "abre no 1.02 e lembra a última escolha. Cada tag aparece com o nome, a ordem, o tipo e a ocorrência "
                       "do XSD daquele leiaute e com as regras do Anexo I dele. Se as duas fontes discordam, o popup mostra "
                       "a diferença.", corpo))
    h.append(Paragraph("5.1 Busca", subsecao))
    h.append(Paragraph("A busca aceita o nome da tag, parte da descrição (com ou sem acento), o caminho no XML, o código "
                       "de rejeição e o campo do JSON. Digitar E0580 traz a tag que tem essa regra, o que ajuda quando o "
                       "cliente manda só o código da rejeição: ao abrir o ícone da tag, ela já aparece aberta e em primeiro. "
                       "Confira o leiaute antes de responder: o mesmo código pode ter "
                       "outro sentido no outro. Quando a busca também encontra tags no outro leiaute, a tela diz quantas e "
                       "oferece a troca. O seletor de filtros aceita mais de uma escolha: em Situação na NT 009, Em relação "
                       "ao outro leiaute e Grupo, as escolhas se somam; em No PlugNotas, as tags preenchidas pelo PlugNotas "
                       "e as que têm conversão de valores precisam valer juntas.", corpo))
    h.append(Paragraph("5.2 Ícone de informação", subsecao))
    h.append(Paragraph("Passar o mouse no ícone abre o popup da tag, com o que mais importa primeiro: a descrição, com os "
                       "códigos aceitos e as notas explicativas; os valores e a geração, que dizem como o PlugNotas "
                       "preenche a tag (ver 5.3); e as rejeições. Depois vêm a situação na NT 009, quando a tag veio da nota, "
                       "a posição no outro leiaute, quando muda, e as fontes.", corpo))
    h.append(Paragraph("Cada rejeição aparece fechada, com o código e um resumo. Clique no quadro ou na seta para ver a "
                       "mensagem, a regra, as observações, onde ela é executada e o efeito. Com o popup aberto, a tecla "
                       "Shift, um clique no ícone ou abrir uma rejeição o deixam fixo para rolar, selecionar e copiar. O botão "
                       "Copiar leva o conteúdo inteiro, inclusive o que está fechado. Copiar rejeição, na rejeição aberta, "
                       "leva só ela, com o código, o leiaute, a tag e a fonte, para colar no atendimento. Esc, clique fora ou "
                       "o botão de fechar soltam o popup.", corpo))
    h.append(Paragraph("5.3 Lado do PlugNotas", subsecao))
    h.append(Paragraph("Cada tag da DPS mostra o campo do JSON que a preenche e selos curtos: Convertido, quando a lib "
                       "muda o valor (tabela de códigos, arredondamento, data, concatenação ou soma); Condicional, quando "
                       "a tag só é gravada em certas condições; Muda no RTC007 e Muda no RTC009, quando o campo, o valor ou "
                       "a condição dependem do versaoEsquema; e Erro 400 com RTC009, quando a API ainda não aceita o campo. "
                       "Passar o mouse no selo mostra o que ele significa. As tags da NFS-e aparecem como geradas pelo "
                       "Nacional na autorização.", corpo))
    h.append(Paragraph("A ligação do campo com a tag vem, em ordem de força, da conferência de notas reais do Nacional (o valor "
                       "do XML bateu com o JSON ou com a saída da lib), da documentação pública da API e, por último, da "
                       "inferência pelos nomes do script e do mapeamento do componente, usados só como apoio. Quando a "
                       "ligação não vem da conferência, o popup diz de onde veio. Cada leiaute tem as próprias notas conferidas, e "
                       "o popup do 1.02 avisa quando a ligação foi lida no 1.01 e nenhuma nota com RTC009 a confirmou. O popup "
                       "também mostra a tabela de conversão, "
                       "as condições, o que a documentação da API diz do campo e as fontes, com arquivo, linha e data da leitura.", corpo))
    h.append(Paragraph("Quando as fontes discordam (por exemplo, a lib lê um campo que a documentação não traz), a tag "
                       "mostra o aviso discreto Inconsistências nas fontes. No popup, elas ficam recolhidas em Valores e "
                       "geração; para uma informação precisa, valide nos scripts.", corpo))

    h.append(Paragraph("6. Relação IBS e CBS", secao))
    h.append(Paragraph("Escolha pesquisar por item da LC 116, por código de operação (indOp) ou por CST e cClassTrib. Pelo item, a "
                       "tela lista os NBS do item com o indOp, a atividade no Simples Nacional, o local de incidência do IBS e "
                       "os cClassTrib. Pelo indOp, mostra as características da operação no anexo VII, a vigência da tabela, o "
                       "que mudou em relação à versão anterior do anexo e os itens e NBS que o usam no anexo VIII. Pelo CST, "
                       "mostra se o grupo gIBSCBS e o cIndOp se aplicam e os cClassTrib dele, com a marca da NFS-e, a redução "
                       "e a vigência da tabela oficial.", corpo))
    h.append(Paragraph("Todo código tem um ícone de informação com a descrição da fonte, e o nome de cada coluna tem um ícone "
                       "menor, que explica o que ela significa. No fim da tela ficam a tabela com todos os códigos de operação "
                       "e a que aplica o indOp às operações não onerosas e do exterior, do anexo VIII.", corpo))
    h.append(Paragraph("O Portal da NFS-e avisa que a tabela de correlação do anexo VIII é um trabalho inicial, sem regra de "
                       "negócio baseada nela. Use a tabela como orientação, não como motivo de rejeição. Esse aviso e a "
                       "situação de cada tabela na NT 009 ficam em Avisos sobre estas tabelas, uma linha abaixo da busca que "
                       "abre com um clique.", corpo))

    h.append(Paragraph("7. Validador de JSON", secao))
    h.append(Paragraph("Cole o corpo do POST /nfse e o painel analisa tudo no navegador. O versaoEsquema de cada nota decide o "
                       "leiaute: RTC009 é conferido pelo 1.02, e RTC007 ou nota sem o campo, pelo 1.01. Escolha também o "
                       "ambiente da empresa no PlugNotas, porque na homologação o Nacional só aceita nota com RTC009. Cada "
                       "achado informa a fonte e liga as tags afetadas ao popup de cada uma.", corpo))
    h.append(Paragraph("Achado que vem da NT 009 mostra a situação do item e o aviso Vale só para nota emitida pelo Nacional: "
                       "o JSON não diz se a nota sai pelo Nacional ou pelo padrão do município, e parte dos campos existe nos "
                       "dois.", corpo))
    h.append(KeepTogether(tabela([
        ["Conferência", "Fonte"],
        ["Campo que a API ainda não aceita, que a NT 009 substituiu ou que só vale com RTC009", "Documentação da API do PlugNotas"],
        ["Obrigatoriedade de campos e de grupos", "Anexo I, XSD e documentação da API"],
        ["Quantidade de dígitos, tamanho e tipo dos campos", "XSD, Anexo I e script do Nacional"],
        ["Alíquota do ISS, retenções, locação, condomínio, ajuste da base, evento, endereço, comércio exterior e "
         "tipo de operação", "Anexo I do leiaute da nota, com o código da regra"],
        ["Soma das contribuições em vRetCSLL e código de tpRetPisCofins", "Lib do PlugNotas, script do Nacional e Anexo I"],
        ["Grupo ibscbs ausente ou fora de servico[]", "Anexo I, Ato Conjunto RFB/CGIBS nº 4/2026 e alterações, Portal e documentação da API"],
        ["CST, cClassTrib e indOp", "Tabela oficial de CST e cClassTrib, anexos VII e VIII e Anexo I"],
        ["Valores e tamanhos aceitos pela documentação da API", "Documentação da API do PlugNotas"],
        ["Conversão de código pela lib, número enviado como texto e campo documentado que a lib não lê", "Lib do PlugNotas"],
        ["Mais de um serviço na mesma nota", "XSD, grupo serv"],
        ["Dígito verificador, retenções e deduções", "Cálculo sobre os valores do JSON"],
    ], [235, 230])))
    h.append(Spacer(1, 6))

    h.append(Paragraph("8. Situação da NT 009", secao))
    h.append(Paragraph("A tela Situação da NT 009, no grupo Ferramentas, lista cada item da nota técnica com o release, as datas na "
                       "produção restrita e na produção, a situação no Nacional e a situação no PlugNotas. O ícone de cada "
                       "item abre o detalhe e as fontes, com a data de cada uma, e o alto da tela mostra a data da última "
                       "conferência. A mesma situação aparece no de-para, no validador, na relação IBS e CBS e nas consultas de "
                       "NFSe por chave e de DPS.", corpo))
    h.append(KeepTogether(tabela([
        ["Situação", "O que significa"],
        ["Em produção", "O Nacional já aceita no ambiente 2 da produção, com o leiaute 1.02, e na produção restrita."],
        ["Só em produção restrita", "O Nacional aceita só na produção restrita. Em produção, a nota é rejeitada."],
        ["Ainda não disponível", "Está na nota técnica ou no Anexo VI, e nenhum ambiente do Nacional aceita ainda."],
        ["Não confirmado", "Nenhuma fonte consultada confirma a situação."],
    ], [130, 335])))
    h.append(Spacer(1, 6))

    h.append(Paragraph("9. Como o painel é publicado e atualizado", secao))
    h.append(Paragraph("O repositório é privado e o painel é aberto, sem login. Só vai para o site o que ele precisa "
                       "para funcionar; o gerador e os anexos ficam apenas no repositório.", corpo))
    h.append(Paragraph("Cada commit no branch principal gera um deploy automático, em geral em cerca de um minuto. Isso "
                       "vale para código, catálogos de rotas, regras do validador e definições regeneradas. Se um deploy "
                       "falhar, o anterior continua no ar.", corpo))
    h.append(Paragraph("O de-para e as tabelas do IBS e da CBS são gerados a partir dos arquivos do Portal da NFS-e, da "
                       "documentação da API e das fontes internas do PlugNotas por um gerador que acompanha o projeto. Nada "
                       "desse conteúdo é escrito à mão. A situação da NT 009 é um catálogo preenchido à mão, em que todo item "
                       "tem fonte e data.", corpo))

    h.append(Paragraph("10. Limitações", secao))
    h.append(item("O código que monta o XML a partir das chaves da lib não está entre as fontes. A ligação de cada "
                  "chave com a tag vem da conferência de notas, da documentação ou dos nomes do componente, e o popup "
                  "diz qual."))
    h.append(item("No leiaute 1.02, só 5 notas com RTC009 foram conferidas (dezembro de 2026), sem condomínio, evento, obra, "
                  "destinatário, ajuste da base com documento nem retenções. Nessas tags, o lado do PlugNotas vem da "
                  "documentação da API e do que valia no 1.01."))
    h.append(item("O validador confere CNPJ só com números. O Nacional aceita CNPJ com letras desde 10/08/2026, mas falta "
                  "confirmar se o PlugNotas aceita na NFS-e."))
    h.append(item("A API completa dados do prestador pelo cadastro e calcula valores antes da lib; nesses casos a "
                  "conferência de notas não compara o campo."))
    h.append(item("O validador não confere regras que dependem de parametrização municipal ou de cadastro no ADN; elas "
                  "ficam visíveis no popup de cada tag."))
    h.append(item("Com a conferência do resolve desligada, o resultado reflete só a resposta HTTP."))
    documento.build(h)
    print("manual gerado")


construir()
