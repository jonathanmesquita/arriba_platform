# 📋 Backlog

Trabalho futuro já entendido. Formato em [README.md](README.md).

## Qualidade do site

- [ ] Conferir a CSP aplicada no site publicado 📅 2026-12-09 🔼 média #area/site #esforco/p 🤖
  - Contexto: a política passou de `Report-Only` para **aplicada** (`Content-Security-Policy`) no `vercel.json`, em cinco regras exclusivas (geral, SQL, carta, Base64→PDF, Editor Web). Local, tudo provado: `npm run csp` (0 violações), `csp:aplicada` (telas e estados com a política bloqueando) e `csp:controle` (sem as exceções as telas falham). Detalhes em `CLAUDE.md` (Cabeçalhos de segurança)
  - Falta, **no site publicado** (o ambiente do Claude Code não alcança o domínio): (1) colar `scripts/conferir-cabecalhos-navegador.js` no console (F12) do preview do PR e depois da produção e ver `Todas as 5 páginas entregam a política certa`; (2) abrir à mão o **Base64→PDF** com um PDF e confirmar que a prévia aparece (o visualizador de PDF não existe no Chromium dos testes) e o **SQL Playground** rodando uma consulta; (3) olhar o console do navegador em duas ou três telas por mensagem `Refused to…`
  - Se algo quebrar: voltar a chave das cinco regras para `Content-Security-Policy-Report-Only` desfaz o bloqueio sem perder a política
- [ ] Rever a cadeia `effect` → `@prisma/config` → `prisma` (3 avisos altos, aceitos de propósito) 📅 2026-12-15 🔽 baixa #area/chat-ia #area/comunicados #esforco/p 🤖
  - Contexto: ReDoS em `Schema.TemplateLiteral` do `effect` (corrigido a partir da 3.22.1). O Prisma 7.10.1 fixa `effect` em 3.20.0 e é a última versão estável do 7; a "correção" do `npm audit fix --force` é **rebaixar o Prisma para 6.12**, o que não serve. Só roda no CLI do Prisma (carregar config, migrar), não recebe dado de usuário
  - Rever quando o Prisma publicar uma versão com `effect` novo (o Dependabot avisa) e rodar `npm audit` nos dois apps
- [ ] README do comunicados: avisar que `#` no valor do `.env` corta a senha 🔽 baixa #area/comunicados #esforco/p 🤖
  - Contexto: com `SEED_ADMIN_PASSWORD=SenhaDeTeste#2026x`, o carregador trata o `#` como comentário e a senha do admin vira `SenhaDeTeste`, sem aviso (achado ao testar). A correção é escrever o valor entre aspas ou evitar `#` — e o seed poderia recusar senha que o `.env` cortou

- [ ] Conferir o rodapé e as colunas extras do `.xlsx` do Layout de arquivo com a planilha do dono 📅 2026-12-22 🔼 média #area/ferramentas #esforco/p 🤖
  - Contexto: em 16/12/2026 o cabeçalho (linha 1), as posições (fórmulas), a linha de exemplo colada e a REGRAS em uma coluna foram alinhados a planilhas de referência (ver `CLAUDE.md`, item "Exportação"). **Nenhuma** delas traz o rodapé "Sistema | Nome do sistema | Cliente" / "Arquivo | Nome | Código…" nem as colunas "Exemplo formato", "Complemento" e "Campo chave" — esses seguem a descrição do dono; abrir o `.xlsx` gerado ao lado da planilha dele e ajustar `montarPlanilhas` (`layout-logica.js`) no que divergir
  - Uma das referências tem **Obrigatório/Opcional por campo** e uma aba "Problemas" (Campo | Qtde registros | Problema | Severidade); o módulo só tem "Campo chave". Decisão em `tasks/decisoes-pendentes.md`
  - Também testar com o `sp_help` **real** de uma tabela de carga (o exemplo é fictício) e com um arquivo de cliente de verdade, **sem commitar** nenhum dos dois
- [ ] Decidir o que fazer com `assets/icons/favicon_old.ico` 📅 2026-11-16 🔽 baixa #area/site #esforco/p 🤖
  - Contexto: é o ícone cinza anterior, renomeado pelo dono ao subir o novo; nenhuma página o referencia (conferido com grep)
  - Ação: apagar, se a cópia não for mais necessária — o git guarda o arquivo de qualquer forma
- [ ] Decidir se apaga três funções públicas sem nenhum uso: `desbloquearBadge` e `resetProgress` (`gamification.js`) e `resetStore` (`sql-query-store.js`) 📅 2026-11-30 🔽 baixa #area/ferramentas #esforco/p 🤖
  - Contexto: a limpeza de nov/2026 apagou só o que era específico de uma tela e estava morto; essas três são API pública de módulos genéricos feitos para reuso ("trilha nova reusa o motor") e ficaram. Hoje nenhuma tela as chama, e `resetProgress`/`resetStore` seriam a base de um botão "limpar meu progresso"
  - Ação: ou ligar esse botão (o certo para quem usa o site: dá para zerar o progresso), ou apagar as três

## Ferramentas

- [ ] CNAB Inter 400: confirmar a numeração "ocorrência 01–04" do trailer do retorno e montar tipos 2 e 3 na tela 📅 2026-11-18 🔽 baixa #area/ferramentas #esforco/m 🤖
  - Contexto: o manual do Inter não liga os códigos do detalhe (02 aberto, 03 erro, 06 pago, 07 cancelado) à numeração do trailer; hoje o gerador grava o trailer do retorno zerado. Os registros tipo 2 (mensagens, descontos 2 e 3) e tipo 3 (e-mail e beneficiário final) são lidos e validados, mas a tela só monta o tipo 1
  - Local: `tools/cobranca/cnab400/banks/inter.js` (`RETORNO_TRAILER_FIELDS`, comentário do cabeçalho)
  - Ação: perguntar ao banco ou achar um arquivo de retorno real; depois ligar `trailerConferencia` e o gerador
- [ ] CNAB 240 Inter pagamentos: segmento C, retorno e regras que cruzam registros 📅 2026-11-18 🔽 baixa #area/ferramentas #esforco/m 🤖
  - Contexto: o manual cita o segmento C (opcional na TED) mas não traz o layout; o código de remessa do header só é definido como "1", então o retorno não é conferido nesse campo; a forma de iniciação 05 do Pix (no B) exige os dados bancários do favorecido no A, e só o lado B é conferido; formas 80/81 (ISS) sem segmento próprio no manual; DV do código de barras fora do manual
  - Local: `tools/cobranca/cnab240/layouts/inter-pagamentos.js` (cabeçalho do arquivo lista cada limite)
  - Ação: perguntar ao banco/obter arquivo de retorno real; depois ligar o que faltar
- [ ] CNAB 240 Santander: montar os segmentos R, S e Y na tela de geração e conferir os totais do trailer de lote do retorno 📅 2026-11-18 🔽 baixa #area/ferramentas #esforco/m 🤖
  - Contexto: R, S1, S2, Y03 e Y53 (remessa) e Y03/Y04 (retorno) são lidos e validados, mas o formulário só monta P/Q e T/U; o manual não diz como os totais por tipo de cobrança do trailer de lote do retorno se ligam aos movimentos, então saem zerados
  - Local: `tools/cobranca/cnab240/layouts/santander.js` (`formulario`), `gerar240.js`
- [ ] CNAB: dígito verificador do nosso número, tabelas de espécie/instrução por banco e validador de CNAB 240 📅 2026-11-17 🔺 alta #area/ferramentas #esforco/g 🤖
  - Contexto: precisa do manual de cada banco; a sessão não abriu os PDFs (rede) e não preencheu de memória
  - Ação: ver `tasks/decisoes-pendentes.md` ("Manuais de CNAB") — destravar o acesso e então implementar item a item, marcando `naoConfirmado` o que não achar na fonte

- [ ] Mais bancos no validador CNAB 400 📅 2026-10-01 🔽 baixa #area/ferramentas #esforco/g
  - Contexto: a arquitetura já suporta (criar `banks/<banco>.js` e registrar no registry).
  - Local: `tools/cobranca/cnab400/banks/`
  - Ação: só com manual **e** amostra real — não estimar posição "provável" (ADR-006).

## Site

- [ ] Laboratório: decidir entre dar conteúdo às quatro páginas ou apagá-las 📅 2026-11-20 🔽 baixa #area/site #esforco/m 🤖
  - Contexto: `pages/lab/**` (4 páginas) dizem "área futura" e "ideia inicial"; para quem avalia o portfólio parece projeto parado. Em 20/11 saíram do menu, da busca e da barra da home; os arquivos ficaram
  - Ação: ou cada lab ganha um experimento de verdade (o "Portfólio em pixel art" tem a ideia mais concreta), ou os arquivos são apagados (conferir com `grep` antes) e o histórico do git guarda
- [ ] Decidir o que fazer com o SheetJS 0.18.5 (construtor de consultas **e Layout de arquivo**) 📅 2026-12-04 🔽 baixa #area/infra #esforco/p 🤖
  - Contexto: é a última versão publicada no npm; as seguintes saem só do CDN do próprio SheetJS. Os avisos públicos de falha dessa série são do **leitor** de planilha (`XLSX.read`), e a tela só **escreve** (`json_to_sheet`, `writeFile`) — não lê arquivo de ninguém, então não está exposta. Bootstrap, Font Awesome e AlaSQL já estão em dia (4/12); o Font Awesome 7.x é troca de versão maior e não entra de passagem
  - Ação: ou manter assim (e trocar a biblioteca antes de qualquer leitura de `.xlsx` enviado), ou servir o SheetJS do CDN dele com hash SRI, ou tirar a exportação para `.xlsx` e ficar com o CSV, que a tela já gera
- [ ] Páginas de trecho (`pages/**`) sem prévia de compartilhamento própria 📅 2026-11-20 🔽 baixa #area/site #esforco/m 🤖
  - Contexto: o link `/#/pages/...` mostra a prévia da home, porque o rastreador não executa o roteador. Resolver exigiria página completa por trecho ou pré-renderização
- [ ] i18n PT/EN e paleta de comandos `Ctrl/Cmd+K` 📅 2026-10-01 🔽 baixa #area/site #esforco/g

## App de chat

- [ ] Subir o TypeScript 7 no app de chat (PR #24 do Dependabot, aberto) 📅 2026-11-30 🔽 baixa #area/chat-ia #esforco/p 🤖
  - Contexto: o CI dos apps agora roda `build` e `typecheck`, então o PR #24 aparece **vermelho** até este ajuste sair (era verde por engano). O `tsc` 7 recusa `import "./styles.css"` em `web/src/main.tsx` (TS2882: sem declaração de tipo para o import de efeito colateral); o 5.9 aceitava. Os demais erros, se houver, só aparecem depois deste
  - Ação: adicionar `web/src/vite-env.d.ts` com `/// <reference types="vite/client" />` (ou uma declaração de `*.css`), rodar `build` e `typecheck` na branch do Dependabot e só então mesclar. O `comunicados` tem o mesmo `import` e vai precisar do mesmo ajuste quando for para o TypeScript 7
- [ ] Conversa de teste em cada provedor de IA do app de chat 📅 2026-11-30 🔼 média #area/chat-ia #esforco/p
  - Contexto: em 30/11 entraram o `@anthropic-ai/sdk` 1.x e o `@google/genai` 3.x. Passaram em tipos e testes, mas os provedores nunca rodaram contra a API real (os testes cobrem só os erros e o catálogo)
  - Ação (dono, junto da implantação do app): uma pergunta e uma resposta em streaming por provedor, nos cinco, e ver o erro de chave inválida

- [ ] Implantar o `apps/arriba-chat-ia` 📅 2026-10-01 🔼 média #area/chat-ia #esforco/m
  - Contexto: só rodou local; precisa de Postgres gerenciado, variáveis de ambiente e
    `ENCRYPTION_KEY` fora do repositório.
- [ ] Busca no histórico de conversas 📅 2026-10-01 🔽 baixa #area/chat-ia #esforco/m

## Área de testes (QA)

- [ ] Validador de login por ambiente (Playwright) 📅 2026-10-02 🔼 média #area/qa #esforco/g
  - Contexto: proposta de estrutura entregue e aprovada pela metade — o dono pediu a
    estrutura antes de codar, viu a proposta e mudou de assunto antes de confirmar.
  - Ação: confirmar o caminho (`apps/validador-login/`) e começar por um ambiente de
    exemplo público funcionando ponta a ponta (login certo, login errado, URL fora do ar).
  - Decisões já tomadas: `playwright` puro (não o runner), sem IA, segredo mascarado no
    relatório, CAPTCHA vira status e não obstáculo, `ambientes.json` real fora do git.

## Comunicados (envio de e-mail)

- [ ] Agendamento automático de disparo 📅 2026-10-02 🔼 média #area/comunicados #esforco/m
  - Contexto: o campo `agendadoPara` existe e a tela aceita data, mas nada acorda sozinho
    para disparar na hora marcada — hoje o disparo é manual.
  - Ação: um verificador periódico no próprio servidor, sem fila externa.
- [ ] Retomada de envio interrompido 📅 2026-10-02 🔼 média #area/comunicados #esforco/m 🤖
  - Contexto: se o processo cair no meio, o envio fica em ENVIANDO e os pendentes não
    seguem sozinhos. O estado está no banco, então dá para continuar de onde parou.
- [ ] Tratamento de retorno (bounce) 📅 2026-10-02 🔽 baixa #area/comunicados #esforco/g
  - Contexto: hoje "ENVIADO" significa que o servidor aceitou, não que chegou.

## Identidade visual

- [ ] Esfriar menos a arte do hero 📅 2026-10-02 🔽 baixa #area/site #esforco/p 🤖
  - Contexto: a ilustração do hero (selo "AI" e o gráfico) tem turquesa e rosa pastel, que
    sobraram da paleta antiga. O véu já é terroso, mas a arte em si continua fria.
  - Ação: regerar ou recolorir `assets/img/capas-wallpaper-menus/` na paleta nova.
- [ ] Paleta dos apps em fonte única 📅 2026-10-02 🔽 baixa #area/site #esforco/m 🤖
  - Contexto: `apps/arriba-chat-ia` e `apps/comunicados` repetem os valores da paleta no
    próprio `styles.css` porque rodam fora do site e não carregam `tokens.css`. Hoje são
    três cópias para manter em sincronia.
  - Ação: gerar o `:root` dos apps a partir do `tokens.css` no build, ou publicar os tokens
    como um arquivo compartilhado.
- [ ] Tema escuro nos dois apps 📅 2026-10-02 🔽 baixa #area/site #esforco/m 🤖
  - Contexto: `apps/arriba-chat-ia` e `apps/comunicados` não têm tema escuro — por isso as
    cores semânticas fixas deles (`#8c2430`, `#14603c`, `#7a5a00`) ainda passam. No dia em
    que o tema entrar, elas precisam virar o par cheia/`-ink` como no site.
  - Local: `apps/*/web/src/styles.css`

## API privada (`arriba-api`)

Pedido de 05/11: API só para o dono testar, depois uma plataforma de controle de API com
APIs públicas e gratuitas, depois integração com IA. A primeira fase está no ar desde 05/11 (PR #1 do
`arriba-api`), com a tela "Validar e consultar pela API" no site.

- [ ] Conferir as consultas reais (CEP, CNPJ, bancos) 📅 2026-11-05 🔼 média #area/infra #esforco/p
  - Contexto: a API está no ar e privada, e a validação foi conferida ao vivo (CNPJ
    alfanumérico, 200 com chave). As consultas não: ViaCEP e BrasilAPI ficam fora da rede da
    sessão que escreveu o código, e os testes simulam as respostas.
  - Ação: na tela "Validar e consultar pela API" (ou no Postman), consultar um CEP duas vezes
    (a segunda deve vir `cache: true`), um CNPJ real e um banco. Se o formato vier diferente,
    o ajuste é em `modules/consulta/publicas.js` do `arriba-api`.
- [ ] Ligar um Postgres no painel da API 📅 2026-11-09 🔼 média #area/infra #esforco/p
  - Contexto: o painel funciona sem banco, mas guarda o histórico em memória — no plano
    grátis do Render ele zera toda vez que o serviço dorme. Com `DATABASE_URL`, a tabela é
    criada sozinha e o histórico dura 30 dias (testado contra Postgres 16).
  - Ação (dono): criar um banco grátis (Neon ou Supabase), colar a connection string em
    `DATABASE_URL` no Render e conferir no log de subida e no topo do painel que aparece
    "Postgres". Se o banco não conectar, a API não cai: avisa e segue em memória.
- [ ] Ligar o chat com IA para visitantes 📅 2026-11-10 🔼 média #area/chat-ia #esforco/p
  - Contexto: está pronto e **desligado**. A API guarda a chave do provedor e atende o chat
    do site em `/publico/chat`, com teto por minuto e por dia. Não foi conferido contra
    provedor de verdade (os testes simulam OpenAI, Gemini e Claude).
  - Ação (dono), nesta ordem: (1) configurar **limite de gasto** no painel do provedor — o
    teto da API fica em memória e zera quando o serviço reinicia; (2) testar
    `POST /v1/ia/conversar` com a chave, pelo Postman; (3) `IA_CHAT_PUBLICO=true` no Render;
    (4) `CHAT_PUBLICO_LIGADO = true` em `assets/js/arriba-api.js`. O quadro "IA do servidor"
    em `pages/admin/configurar-chat.html` mostra o que falta.
## Do status de nov/2026

Itens do documento de status do dono que viram trabalho. Os que contradizem decisões já
tomadas estão em `decisoes-pendentes.md`, não aqui.

- [ ] Ligar o login com Microsoft de ponta a ponta 📅 2026-11-04 🔺 alta #area/infra #esforco/p
  - Contexto: o backend está pronto no `arriba-api`, branch `claude/gerador-arquivos-web-n2oi6p`
    (`3817965`, 21 testes): confere assinatura, emissor, audiência, validade e escopo, e recusa
    tenant genérico e token do Graph. Falta o que não é código desta API.
  - Ação: (1) no registro do app, *Expor uma API* com o escopo `access_as_user`; (2) em
    `auth/callback/`, trocar o escopo padrão `User.Read` (token do Graph, que a API recusa)
    por `api://<client-id>/access_as_user`; (3) definir `AZURE_TENANT_ID`, `AZURE_API_AUDIENCE`
    e **`ARRIBA_JWT_SECRET`** no Render; (4) abrir o PR do branch.
  - Nota: nenhuma rota confere papel (`role`) — quem entra pelo Microsoft acessa o mesmo que o
    admin. Se for para ter diferença, é a próxima peça.
- [ ] Teste de carga dos 3 endpoints de um sistema externo — ⏸️ em espera (decisão do dono, 05/11) 📅 2026-11-04 🔽 baixa #area/qa #esforco/m
  - Contexto: collection e environments do Postman foram entregues e validados (freio
    automático 10/10, login 6/6), mas só existem como download: o ambiente foi reciclado e o
    repositório privado não chegou a ser criado. Decidido: k6 contra o mock para volume,
    Newman para o cenário de registros, `dados-cadastrais` fora do escopo.
  - Ação: criar o repositório PRIVADO primeiro; depois mock, k6 e `COMO_RODAR.md`.
- [ ] Ranking e personagens na gamificação 📅 2026-11-04 🔽 baixa #area/site #esforco/m
  - Contexto: o status lista "plataforma gamificada estilo W3Schools" como ideia, mas o
    Centro de Aprendizado e o `gamification.js` (pontos, badges, progresso) já existem.
    Falta só o que é novo: ranking e personagens.
  - Local: `assets/js/gamification.js`
- [ ] Publicar os prompts de code review e auditoria de segurança como páginas 📅 2026-11-04 🔽 baixa #area/site #esforco/p
  - Contexto: estão prontos como texto, fora do site.
- [ ] Tirar o descriptografador do ar (Vercel e GitHub) 📅 2026-11-04 🔼 média #area/infra #esforco/p
  - Contexto: o link já saiu do menu e da busca. Falta a parte que só o dono faz: remover o
    projeto da Vercel e arquivar ou apagar o repositório — apagar não tem volta.
