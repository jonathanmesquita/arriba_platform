# CLAUDE.md

Contexto e convenções do projeto para agentes de IA (Claude Code). Mantenha este
arquivo atualizado quando decisões de arquitetura mudarem.

## O que é

**Arriba Platform** — **protótipo de estudos** em fullstack: validadores de arquivo
(posicional e CSV), geradores, simulador SQL, editor web com preview ao vivo e um app de
chat com IA. Tudo que é ferramenta roda **no navegador**; o único backend é o do app de
chat, em `apps/`. **Exceções:** a tela "Validar e consultar pela API"
(`tools/dados/api-privada/`) e a página de administração do chat (`pages/admin/`) chamam
a Arriba API, que mora em **outro repositório** (`arriba-api`, privado, no Render) — as
duas pelo mesmo módulo, `assets/js/arriba-api.js`.

**Não há conteúdo de empresa aqui.** Em out/2026 o projeto foi descaracterizado: saíram os
87 manuais de operação (alguns com nome de cliente no caminho do arquivo), a base de erros,
as respostas prontas, o copiloto de suporte e os layouts de negativação gerados a partir de
planilhas de cliente. Ficou a engenharia — parsers, motores, sandbox e UI — com nomes
neutros. Ao acrescentar algo, **não reintroduza nome de empresa, produto, cliente ou
bureau**; dado de exemplo é fictício, sempre.

## Stack e hospedagem

- **Site:** HTML/CSS/JavaScript puro + Bootstrap 5 (via CDN). **Sem framework, sem build
  step** — decisão intencional (ferramentas pequenas, carregam instantâneo, deploy
  estático). Não introduza React/Vue/Tailwind/bundler no site sem pedido explícito.
- **`apps/` é exceção à regra acima, e só ela.** A pasta guarda aplicações que **não fazem
  parte do site**: têm build próprio, backend e banco. Hoje há `apps/arriba-chat-ia/`
  (React + Vite + Express + Prisma/Postgres) e `apps/comunicados/` (React + Vite + Express +
  Prisma/**SQLite**). `.vercelignore` exclui `apps/` do deploy,
  senão o código-fonte iria para o ar como arquivo estático. Cada app tem o próprio README
  e `package.json` — **não** misture dependência de app com o site, e não importe nada de
  `apps/` a partir de `assets/` ou `tools/`.
- **Deploy:** Vercel (push → deploy automático). O app de chat ainda não foi implantado.
  **Ao trocar de repositório, a ligação da Vercel não vai junto:** renomear um repositório
  no GitHub mantém a integração apontando para ele (ela é pelo número, não pelo nome). Em
  nov/2026 isso deixou o site publicando a versão de três dias antes, sem erro em lugar
  nenhum. O sinal de que está certo é o commit em "Source" do deploy de produção ser um da
  `main` deste repositório.

## Estrutura de trabalho do repositório

| Onde | O que guarda |
|---|---|
| `CLAUDE.md` | este arquivo: contexto, convenções e armadilhas por ferramenta |
| `.claude/memory/` | [arquitetura](.claude/memory/architecture.md) (mapa), [decisões](.claude/memory/decisions.md) (ADRs) e [padrões](.claude/memory/patterns.md) (snippets) |
| `.claude/rules/` | regras de comportamento por caminho (idioma, fila de trabalho) |
| `tasks/` | a fila: `backlog`, `bugs`, `ideas`, `decisoes-pendentes`, `concluidas` |
| `scripts/` | `changelog.sh`, o hook de commit e `conferir-contraste.mjs` |

**Pendência identificada e não executada agora vira item em `tasks/`** — não comentário
`// TODO`, não só na conversa. O que depende de decisão do dono vai para
`tasks/decisoes-pendentes.md` e o trabalho continua pelo que não depende dela.

Commits em **Conventional Commits** (`tipo(escopo): descrição`), validados pelo hook:

```bash
bash scripts/hooks/install-hooks.sh   # depois de clonar
bash scripts/changelog.sh             # regenera o CHANGELOG a partir do git log

# Testes da lógica das ferramentas (parser CSV, regras, CNAB 400, dados fictícios).
cd scripts && npm test

# Conferência de contraste de todo o site, nos dois temas (sai 1 se reprovar).
python3 -m http.server 8899 &         # na raiz
cd scripts && npm install && npm run contraste
```

O `scripts/package.json` existe **só** para essas conferências — o site continua sem build e
sem dependência. Não mova nada dele para a raiz. **As duas rodam sozinhas em todo PR**
(`.github/workflows/conferencias.yml`), junto com a conferência de sintaxe (`node --input-type=module --check < arquivo`) em todo `.js` fora de
`apps/` e, em cada app de `apps/` (um job por app, com o lockfile dele; nenhum precisa de banco nem de
segredo), **`build`, `typecheck` e os testes de servidor, nessa ordem**: o `build` roda o `prisma generate`
e o `typecheck` depende do client gerado. Os testes rodam via `tsx` e não compilam — sem `build` e
`typecheck`, o TypeScript 7 (PR do Dependabot) passou verde com o build quebrado (TS2882 no
`import "./styles.css"`); o
`arriba-api` tem o próprio workflow com os testes dele.

## Regra de ouro: fonte única

Estes recursos são definidos em **um lugar só**. Ao mudar, edite apenas a fonte:

- **Menu + busca:** `assets/js/navigation-v2.js`. O mega-menu é **gerado por JS**, não é
  HTML fixo. Adicionar item ao menu = adicionar em `links` do grupo; adicionar à busca =
  adicionar em `searchItems` (exportado). `assets/js/search.js` (busca da home) **importa**
  esse mesmo `searchItems` — não duplicar dados de ferramentas lá. Confira a sintaxe
  após editar (`node --input-type=module --check < arquivo.js`): não há build para acusar erro. **Não use `node --check arquivo.js`
  sozinho:** em arquivo com `import`/`export` e sem `"type": "module"` ele sai com 0 mesmo com erro de sintaxe (foi o caso de 60 dos 75 `.js` do site, e
  o passo do CI era cego a eles até dez/2026).
  - **Regra de nome (nov/2026): o rótulo diz o que a ferramenta FAZ**, em português, para
    quem não conhece o domínio — o teste é um recrutador entender sem perguntar. Sigla de
    nicho vai com explicação ("Arquivo bancário (CNAB 400)"); código interno nunca aparece
    na tela ("Track 7" virou "Curso de SQL"; "Erro DX001" virou "Falha de conexão com uma
    API"). O menu agrupa por **ação** (validar, gerar, converter, código e SQL), não pelo
    domínio. Nome novo muda em quatro lugares: menu/busca aqui, `<title>`/kicker/`<h1>` da
    página, `caminhoTela` em `assets/data/base-conhecimento.js` e o README. **O caminho do
    arquivo não muda** — renomear pasta quebra link e import relativo.
- **Páginas de `pages/` dentro da home** (`assets/js/router.js`): about, estudos de caso, guias,
  downloads e labs são **trechos** (só o `<main>`, sem CSS) que a home busca e injeta em
  `#appContent`. O endereço é `/#/pages/...` — **não** o do arquivo —, então F5, link copiado e
  voltar funcionam; antes era `pushState` para o arquivo, e recarregar abria o HTML cru, sem estilo.
  O endereço antigo de um trecho redireciona por `<meta http-equiv="refresh">` no `<head>` (trecho
  novo precisa dela). Href dentro de trecho é **absoluto** (`/pages/...`): o roteador resolve na raiz,
  mas o link aberto fora da home não. Página **completa** em `pages/` (com folha de estilo própria)
  não é trecho: o roteador navega para ela normalmente. `npm run rotas` confere o fluxo e roda no CI;
  a conferência de contraste mede os trechos **pela rota** (aberto direto, o trecho redireciona) —
  foi assim que apareceram o azul do Bootstrap nos atalhos dos estudos de caso (`.rw-pill-nav`, que
  não tinha regra) e o kicker em terracota pura sobre a areia, que ninguém media.
- **Laboratório fora do menu** (nov/2026): as quatro páginas de `pages/lab/` dizem "área futura" e
  não têm conteúdo; saíram do menu, da busca e da barra da home até haver o que mostrar. Os
  arquivos ficam (ver `tasks/backlog.md`).
- **Cores / design tokens:** `assets/css/tokens.css`. Paleta **boho tech / Deep Autumn**
  (out/2026): terracota, oliva, mostarda e areia. Define os tokens canônicos `--rw-*`, os
  aliases curtos (`--bg`, `--red`, ...) e os nomes `--cor-*`. Ferramentas devem **linkar
  tokens.css e remover o `:root{}` inline** — trocar a paleta inteira é trocar valor nesse
  arquivo, e foi o que permitiu a mudança sem tocar nas ferramentas.
  - **Cada cor tem um uso, medido em contraste** (os números estão no cabeçalho do
    arquivo): `--rw-red` é preenchimento de botão e texto sobre cartão; **texto sobre a
    areia é `--rw-red-ink`** (a terracota pura dá 4,27 ali, abaixo de 4,5); `--rw-red-soft`
    é realce, nunca fundo de botão com texto branco (3,13); `--rw-gold` é **fundo** de selo
    com texto escuro, nunca texto (2,33); `--rw-accent` (mostarda) só sobre faixa escura.
    `--rw-line` é divisória decorativa e `--rw-line-strong` é borda de **controle** (campo,
    select), que precisa de 3:1 para a pessoa achar o campo.
  - **Todo acento tem um par: a cor cheia e a tinta (`-ink`).** A cheia é preenchimento e
    borda; a `-ink` é a de **texto** e **vira com o tema**. Vale para terracota
    (`--rw-red` / `--rw-red-ink`), oliva, sucesso, aviso e erro — `--rw-ok`, `--rw-warn` e
    `--rw-danger` nunca entram como `color:`, só `--rw-ok-ink`, `--rw-warn-ink`,
    `--rw-danger-ink`. O motivo é medido: no tema escuro `--rw-red` clareia para #E08A55 e
    **branco em cima dá 2,65** — por isso o que vai sobre a terracota é `--rw-on-primary`,
    nunca `#fff` fixo (eram 23 botões assim).
  - **`--dark` é cor de superfície, não de texto.** Usada como `color:`, ela some no tema
    escuro — eram 23 ocorrências. Para texto, `--ink`.
  - **E o inverso também:** `--ink` é cor de **texto**, não de superfície. Como `background`,
    ela vira creme no tema escuro e o que estiver escrito em cima some — foi assim com o
    mega-menu, o corpo do chat, as modais e a navbar, cada um com uma sobrescrita de tema
    escuro por cima escondendo o problema. Superfície escura fixa é `--rw-dark` /
    `--rw-dark-2` / `--rw-deep` / `--rw-deep-2`, e o texto em cima delas é **`--rw-on-dark`**
    (também fixo: essas faixas são escuras nos dois temas, logo o texto não pode virar).
  - **Sobrescrita `body.dark-mode` é sinal de cheiro.** Se a regra clara usa token, a
    sobrescrita é desnecessária — e na prática era o lugar onde o cinza-azulado da paleta
    antiga sobrevivia. Antes de escrever uma, verificar se o token já não resolve.
  - **ARMADILHA DO ALIAS:** `--bg: var(--rw-bg)` é substituído **no elemento onde a
    declaração está**. Declarado só em `:root`, o alias congela o valor claro, e o
    `body.dark-mode` troca o canônico sem trocar o alias — foi assim que o tema escuro
    nunca funcionou para quase todo o site, sem ninguém notar. Por isso o bloco de aliases
    é declarado **nos três escopos** (`:root`, `body.dark-mode`, `[data-theme="dark"]`).
    Alias novo entra nesse bloco, não no `:root`.
  - **A conferência de contraste é por medição, não por leitura da paleta.** O que vale é o
    que está pintado na tela: o fundo precisa ser **composto** camada a camada (um chip de
    mostarda a 14% sobre o creme não é o creme), texto com alfa também, e `rgb(from …)` sai
    do navegador como `color(srgb 0.95 0.9 0.86 / .72)` — componentes de 0 a 1, não de 0 a
    255. Duas armadilhas de quem escreve o conferidor: ler esses componentes como 0–255
    inventa reprovação, e pular elemento com filho **descarta todo botão com ícone** (medir
    o texto próprio do nó).
  - **O Bootstrap traz duas cores de texto por conta própria**, e as duas reprovam sobre a
    paleta: o rosa do `<code>` (#d63384) e o cinza fixo do `.text-muted`. `tokens.css`
    aponta `--bs-code-color` e `--bs-secondary-color` para as tintas daqui — **em `body`,
    não em `:root`**, porque o Bootstrap define as dele em `:root` e metade das páginas o
    carrega depois do `tokens.css`. Classe de botão do Bootstrap com cor fixa (`.btn-dark`,
    `.btn-outline-dark`) some no tema escuro: botão é pelos tokens.
  - **Campo de formulário também vem do `tokens.css`** (`.form-control`, `.form-select`, nov/2026): o Bootstrap
    pinta o campo de branco fixo e a borda de #dee2e6 (1,3:1). Eram 11 telas com caixa branca no tema escuro e,
    nos dois temas, borda abaixo dos 3:1 de um controle. Uma regra só, no fim do arquivo, usa superfície, tinta e
    `--rw-line-strong`, com a seta do `<select>` trocada no escuro (imagem não lê token). Tela nova **não repete
    cor de campo**: só altura e raio. Não escreva `border-color: #cfc8c1` à mão — era isso que mantinha a borda
    fraca. Para conferir, medir o `background-color` computado dos campos no tema escuro, não olhar o CSS.
- **Dark mode:** ativado por `body.dark-mode` (ver `assets/js/theme.js`), salvo em
  localStorage.
- **Busca do topo (home):** o campo é o `<input id="topbarSearchInput">` da topbar em
  `index.html`; o painel de resultados (`setupSearchPanel()` em `navigation-v2.js`) **não
  tem campo próprio** e é ancorado por JS embaixo do campo, com a mesma largura. Em
  `<input type="search">` o Esc limpa o campo e isso dispara `input` — o handler cancela o
  comportamento nativo, senão o painel reabre sozinho ao fechar.
- **Layouts de CSV:** `tools/cobranca/arriba-csv-generator/layouts-csv.js` — mesma fonte
  para o gerador e para o validador, então CSV gerado pelo site passa no validador do site
  por construção.
- **Base do chat do site:** `assets/data/base-conhecimento.js`.
- **Acesso à Arriba API:** `assets/js/arriba-api.js` — endereço da API (`?api=` só
  localhost), `chamarApi()`, login/sessão e o atalho de administrador. A tela da API e as
  páginas de administração importam daqui; não reescrever `fetch` para a API em outra tela.
  O bloco "Acesso" das páginas de `pages/admin/` (estado, login, sair, aviso) é
  `assets/js/acesso-admin.js`: a página chama `iniciarAcessoAdmin({ aoLiberar, aoFechar })`
  e só reage — página de administração nova reusa, não copia o login.

## Como adicionar uma ferramenta

1. Criar `tools/<categoria>/<nome>/<nome>.html` + `script.js` (padrão: topbar → hero →
   sidebar/main, `.btn-arriba`, `.panel`, `.card-section`). Copiar de uma existente.
2. Linkar `tokens.css` **antes** dos outros CSS; não duplicar `:root`.
3. Registrar no menu e na busca em `navigation-v2.js` (fonte única acima).
4. Processamento de arquivo deve ser **client-side** — privacidade, custo zero e nenhum
   servidor para manter.

## Gotchas específicos

- **Validador CNAB 400** (`tools/cobranca/cnab400/`): motor genérico multi-banco
  (`engine.js` + `banks/<banco>.js`, hoje Bradesco, Itaú, BMP, Inter e Paulista/FIDC com 444 posições), com leitor (`parseArquivo`)
  e gerador (`gerarArquivo`); a UI tem modo "Validar" e modo "Gerar", baixando `.REM`/`.RET`.
  Posições do manual são **1-indexadas e inclusivas**; `slice()` é 0-indexado exclusivo →
  usar `slice(ini-1, fim)`. O motor **não assume 400 posições** (`config.tamanhoRegistro`) e
  aceita motivo escopado por ocorrência (`config.motivos[ocorrencia][cod]`) além do mapa
  plano — checa aninhado primeiro, cai para o plano. Campo sem confirmação em fonte
  confiável fica marcado como `naoConfirmado`, nunca estimado.
- **Conferência do Trailer** (`engine.js`, `conferirTrailer`): compara o que o Trailer
  declara (quantidade e valor total) com o que foi lido e avisa quando não fecha ou quando
  não existe — é o que pega arquivo truncado ou editado à mão. Opt-in por banco via
  `config.trailerConferencia`. O valor esperado sai da mesma regra da geração
  (`trailerTotalFn`/`trailerTotalKey`), para validação e geração não divergirem.
- **Validação de conteúdo do CNAB** (`validacao.js`, nov/2026): até então o motor **lia** e
  **gerava**, mas não dizia quando o conteúdo estava errado — 33 de 48 defeitos plantados
  (letra no valor, data 99/99/99, sequencial repetido…) passavam sem nenhum aviso, e o gerador
  gravava dado errado em silêncio (`padField` tira a letra, perde os dígitos da esquerda e
  corta o texto). Agora há dois lados, sem DOM e com testes (`scripts/tests/cnab400-validacao.test.mjs`):
  - **Leitura:** `lerEValidar(texto, config, { direcao })` = `parseArquivo` + `problemas`
    estruturados (`nivel`, `linha`, `campo`, posições, `mensagem`). `avisos` (strings do motor)
    continua como estava. **Erro** é o que é certo: letra em campo numérico, data impossível,
    campo `fixo` diferente no detalhe/trailer, caractere de controle. **Aviso** é o provável:
    sequencial fora de ordem, ocorrência fora da tabela, tipo de registro não descrito, acento,
    nosso número repetido (**só na remessa** — no retorno o mesmo título repete de verdade).
  - **Geração:** `validarValor`/`validarDados` olham o **texto digitado**, antes do `padField`
    (que já esconde o problema). A tela marca o campo, escreve o motivo embaixo dele, **bloqueia
    o download com erro** e, depois de gerar, passa o arquivo pelas mesmas regras da leitura
    (autoverificação: erro ali é defeito do layout, não de quem digitou). Pontuação de CPF/CEP
    é tolerada; ano fora de 1971–2070 em DDMMAA é erro (leria outro século).
  - **CPF/CNPJ do pagador** (`avisoDeDocumento` em `validacao.js`, nov/2026): em todo layout que declare
    `codInscPagador` + `numInscPagador` no detalhe, o **dígito verificador** é conferido (módulo 11, o de
    `assets/js/validar-documentos.js`) na leitura, no `validarDados` e na tela do gerador, como **aviso**. Não é
    erro porque o manual de cada banco 400 não diz que ele rejeita (o 240 do Santander diz, e lá é erro). O que
    não se sabe fica **sem mensagem**: tipo que não é 01 nem 02 (PIS, "não tem", "outros"), tipo em branco
    (o campo é opcional em vários layouts — sem ele não dá para saber se o número é CPF ou CNPJ) e número em
    branco ou zerado. Na tela, mudar o tipo reconfere o número da mesma linha.
  - **Campo numérico em branco não é reportado** de propósito: não há fonte confirmando se cada
    layout quer zeros ou brancos. A regra do projeto continua — o que não se confirma em fonte
    não vira erro. **Não estão implementados** (dependem do manual do banco, que a sessão não
    conseguiu abrir): dígito verificador do nosso número, tabelas de espécie e instrução, e
    qualquer regra de CNAB 240. Estão em `tasks/backlog.md` e `tasks/decisoes-pendentes.md`.
- **UX de validação dos geradores CNAB (nov/2026):** `tools/cobranca/validacao-ux.js` + `validacao-ux.css`
  são a fonte única de **como** o erro aparece, nos geradores 400 e 240 (só DOM; **o que** é erro continua
  sendo de `validarValor`). A mensagem vai logo abaixo do campo (`aria-describedby`, ícone ✕/⚠ por CSS, não
  só cor); o resumo lista cada problema como botão "ir ao campo →" (abre o bloco recolhido, rola e foca);
  corrigido o campo (evento `change`), mensagem e item do resumo somem; o contador mostra "X de Y obrigatórios".
  Texto digitado entra por `textContent`. Gerador novo reusa o módulo — não escrever `.erro-campo` à mão.
  "Como preencher" do 400 é um `<dialog>` (`showModal`, Esc e clique fora fecham) com um **cartão por campo**:
  a versão anterior era uma tabela de 6 colunas num painel lateral e obrigava a rolar de lado.
- **Teste de tela dos geradores de CNAB** (`scripts/conferir-telas-cnab.mjs`, `npm run telas`, roda no
  CI): a lógica tem teste; isto prova que a **tela** a usa. Para cada banco do 400, cada direção e cada
  layout/direção/tipo de lote do 240: "Preencher com exemplo" + "Gerar" tem de dar arquivo sem erro, do
  tamanho certo, e o download tem de ser igual à prévia. Banco ou layout novo entra sozinho (a lista
  sai dos `<select>`), mas **o `exemplo` dos campos obrigatórios tem de gerar arquivo válido** — foi
  assim que o teste achou um bug real: o gerador do 240 deixava ouvinte de `change` preso no elemento
  de destino, e trocar de layout ou de tipo de lote reconstruía a tela com os ouvintes velhos vivos
  (definição de layout antiga, erro de JavaScript). Gerador que se reconstrói **cria a própria área**
  e põe os ouvintes nela. O download do 400 termina com CRLF + 0x1A, de propósito (fim de arquivo
  que os bancos esperam); o do 240 não.
- **Modo Gerar do CNAB (nov/2026):** a tela **abre pronta** — primeiro banco, remessa e modo
  Gerar já escolhidos (Validar é um clique). O formulário mostra só os campos **obrigatórios**
  (`obrigatorio: true` na declaração do campo); os opcionais ficam em "Campos opcionais" e o bloco
  **abre sozinho** se um deles tiver erro. "Preencher com exemplo" completa **só o que falta**,
  com dado **fictício** (nome e CPF de `assets/js/fake-data-br.js`, datas relativas a hoje, um
  nosso número por título) e nunca sobrescreve o que foi digitado. O `exemplo` de cada campo
  nos layouts também é fictício: um nome de empresa e um CNPJ que vieram de um manual foram
  trocados. A validação achou um conflito real nos dados (Bradesco retorno, "Carteira": 1
  posição declarada, exemplo de 2 dígitos); as planilhas do Bradesco enviadas depois confirmaram a
  posição única e o exemplo real "9" — o exemplo foi corrigido para isso.
- **CNAB 240** (`tools/cobranca/cnab240/`, nov/2026): duas camadas. **Estrutura**
  (`validacao240.js`, vale para qualquer banco): tamanho da linha, banco (1–3), lote (4–7), tipo de
  registro (8: 0, 1, 3, 5, 9), sequencial no lote (9–13), segmento (14) e totais dos trailers. **Layout de
  banco** (`layouts/<banco>.js`, hoje **Santander — cobrança**, do manual H7815 v8.1 de jun/2024, enviado
  pelo dono): cada registro (header de arquivo/lote, segmentos P, Q, R, S1, S2, Y03, Y53 na remessa;
  T, U, Y03, Y04 no retorno; trailers) é uma lista de campos no formato do CNAB 400, e o **segmento
  escolhe a lista** (letra da posição 14; discriminador na 18 para S e 18–19 para Y).
  - **Prova do layout, sem arquivo real:** um teste confere que cada registro cobre as posições 1–240
    **sem buraco nem sobreposição** (pegaria transcrição errada), os dois exemplos de DV do manual
    (nota 15, módulo 11) e a ida e volta gerar → ler.
  - A conferência de campo é a **mesma função do CNAB 400** (`conferirCampos`, exportada de
    `cnab400/validacao.js`); as regras entre campos, com a nota do manual na mensagem, ficam em
    `layouts/santander-regras.js`. **Quem manda é o manual:** o que ele só *recomenda* (DV do nosso número)
    é aviso; o que ele diz que o banco rejeita (CPF/CNPJ do pagador inválido, vencimento 11111111/99999999,
    quantidade de registros do lote — nota 37) é erro. Datas do 240 são **DDMMAAAA** (`fmt: "dataDMA"`).
  - **Gerador** (`gerar240.js` + `gerador-ui.js`): P+Q (remessa) ou T+U (retorno) por título; calcula
    número do lote, sequencial, qtd de registros do lote e totais do arquivo; confere o arquivo gerado
    com o mesmo validador. Segmentos R, S e Y são lidos e validados, mas a tela não os monta. O trailer
    de lote do retorno (totais por tipo de cobrança) sai zerado: o manual não diz como se ligam aos movimentos.
  - `assets/js/validar-documentos.js` (CPF/CNPJ numéricos) é módulo do site, com teste.
  - **Banco novo no 240:** um arquivo em `layouts/` + uma linha em `LAYOUTS` (`script.js`).
  - **Inter — pagamentos** (`layouts/inter-pagamentos.js`, manual v1.10 de 23/08/2024): o arquivo tem
    **lotes de tipos diferentes** e o conteúdo de um segmento depende do tipo do lote (o A da TED e o
    do Pix têm campos diferentes). O tipo vem da **forma de lançamento** do header de lote (posições
    12–13: 01/03 TED, 45 Pix, 30/31 boletos, 47 QR Code Pix, 11/80/81 tributos) — `L.lotes` +
    `L.loteDaForma`; o validador escolhe a lista de segmentos por lote. O gerador trabalha com **um
    tipo de lote por vez**: `variantePagamento()` devolve um layout só daquele tipo, e a tela mostra o
    seletor "Tipo de lote". J-52 e J-52 Pix têm a mesma identificação (52); o Pix é reconhecido por
    ter a URL/chave a partir da posição 132 (no J-52 comum 132–187 é branco). Campos de ocorrência
    (231–240) guardam até 5 códigos de 2 caracteres, conferidos como **lista** (`listaDeCodigos`).
    **Limites declarados:** o retorno usa os mesmos segmentos (o manual só define código de remessa 1,
    então ele não é conferido no retorno); o segmento C (opcional na TED) é citado mas não descrito,
    então é lido como "segmento não descrito"; as formas 80/81 (ISS) foram ligadas ao lote de
    tributos sem segmento próprio no manual; o DV do código de barras não está no manual e não é
    conferido; a regra "forma de iniciação 05 exige os dados bancários do favorecido" cruza dois
    registros (A e B) e só o lado do B é conferido. Sem arquivo real: prova = cobertura das 240
    posições de cada registro, ida e volta por tipo de lote e um arquivo com dois tipos de lote.
  - `pages/docs/padroes-cnab.html` é a referência: o que 240 e 400 definem, com as fontes. **Premissa:** só o
    240 é padrão FEBRABAN com estrutura comum; o 400 é descrito banco a banco.
- **CNAB 444 — Paulista/FIDC** (`banks/paulista.js`, nov/2026): manual de junho/2019 do Banco
  Paulista (611) para FIDC, **só remessa** (entrada de títulos e instruções), registro de **444
  posições** (`tamanhoRegistro: 444`; sequencial em 439–444, chave da nota fiscal em 395–438). Banco
  com uma direção só **não declara `retorno`** — a tela desabilita a direção que falta
  (`ajustarDirecao()` em `ui.js`). Itens do manual que dizem "Branco" mas têm tipo 9(n) foram tratados
  como branco; nota fiscal e chave são obrigatórias só na espécie 01 (duplicata), por `regrasDetalhe`. Não
  há arquivo real: prova = cobertura das 444 posições sem buraco nem sobreposição + ida e volta.
- **Bradesco 400 conferido contra as planilhas validadoras** (nov/2026): as duas planilhas (remessa e
  retorno, 3 abas cada) bateram **campo a campo, por posição**, com `banks/bradesco.js` — 6 de 6
  abas, nenhuma divergência. As amostras embutidas nas planilhas têm nome e documento de empresa
  real e **não entram no repositório** (nem como exemplo).
- **Ícone do banco na UI** (`ui.js`, `bankIconHtml`): um ícone **neutro** de banco, igual
  para todos. **Não há logo de banco no repositório** (nov/2026): os 3 que apareciam na tela
  e a biblioteca de 205 SVGs saíram, por serem marca registrada de terceiro. O que identifica
  o layout é o nome e o código de compensação, em texto — uso descritivo de uma
  especificação pública. Banco novo não precisa de imagem; não reintroduzir logo.
- **Validador de CSV** (`tools/dados/csv-validator/`): separa **dois assuntos que não se
  misturam** — `parser.js` responde "o arquivo está bem formado?" (RFC 4180 de verdade:
  aspas, `""` escapado, delimitador e quebra de linha dentro do campo; BOM, EOL, cabeçalho
  duplicado) e `rules.js` responde "o conteúdo está certo?" (tipo, obrigatório, único,
  tamanho, lista de valores, regex). **Não trocar o parser por `split(";")`:** endereço com
  ponto e vírgula dentro de aspas é comum e o `split` transforma arquivo bom em arquivo
  "corrompido". Campo vazio nunca é testado pelo tipo — quem cobra vazio é a regra
  `obrigatorio`. O **tipo** de cada coluna em `schemas.js` é inferido da convenção de nome
  (`Dt_*` = data, `Vl_*`/`Tx_*` = decimal, `Cpf_Cnpj`, `UF`, `Email`, `CEP`) — é
  inferência, não dicionário oficial, por isso a tela deixa ajustar e desligar cada regra.
- **Layout de arquivo (posicional e CSV)** (`tools/dados/layout-arquivos/`, dez/2026): documenta o layout de um arquivo de
  carga **como na planilha** (REGRAS em texto livre; um layout por tipo de registro, com a tabela Index/Campo/Tipo/Posição
  inicial/Posição final/Tamanho/Decimal/Descrição/Exemplo formato/Valor (exemplo)/Complemento/destino/Campo chave e o
  rodapé), valida o arquivo do cliente linha a linha e exporta. Três arquivos de JavaScript, como o CNAB:
  `layout-logica.js` (**sem DOM**, com `scripts/tests/layout-arquivos.test.mjs`), `layout-exemplos.js` (projeto de
  exemplo **fictício** e os arquivos de teste com defeito plantado) e `layout-arquivos.js` (só desenha). Tudo no
  navegador, o arquivo **nunca** é enviado; os projetos ficam em `localStorage` (`arribaLayoutArquivos:projetos`, só
  conveniência) e saem/entram por `.json`, que `normalizarProjeto` limpa (aceita só o que conhece).
  - **O usuário digita só o Tamanho:** `calcularPosicoes` dá a inicial (final do anterior + 1) e a final (inicial +
    tamanho − 1); tamanho 0 não ocupa posição; no CSV não há posição. **Valor (exemplo)** é o `MID` da linha colada
    (fixo) ou o campo de mesmo Index (CSV, pelo parser RFC 4180 do Validador de CSV, que respeita aspas).
  - **Regras de validação** (`validarValor`): campo vazio só reclama se for **chave**; filler nunca é conferido;
    no CSV, valor maior que o Tamanho é erro (no posicional não se aplica); N aceita `,` ou `.` como decimal, exige as
    casas do campo **quando há separador** (sem separador vale casa implícita) e recusa ponto de milhar; D confere o
    calendário contra o *Exemplo formato* (`MM` depois de `HH` é minuto) ou, sem formato, contra os mais comuns;
    CPF/CNPJ por contagem de dígitos **(erro)** e dígito verificador/pontuação **(aviso)**, CPF com `000` na frente
    num campo de 14 é aceito; CEP 8 dígitos, UF e e-mail. **Deduzidas pelo nome** (`regraDoCampo`: CPF, CNPJ, CEP,
    UF, e-mail) e trocáveis por campo na coluna *Conferência* — extra que **não** vai para o `.xlsx`.
  - **Corrupção do Excel** é o que mais aparece em arquivo de cliente: **notação científica** (`2,87E+13`; exige o sinal
    do expoente, para `12E5` continuar sendo um código) e **zeros à esquerda perdidos** (CPF/CNPJ/CEP com 1–2 dígitos a
    menos, e código com *Exemplo formato* só de zeros) têm mensagem própria apontando o Excel.
  - **Linha com tamanho/colunas errados gera UM erro e pula os campos dela** (os campos estariam deslocados e
    inundariam o relatório de erro falso). Cabeçalho do CSV diferente dos nomes do layout é só aviso. O processamento é
    em lotes que devolvem a vez ao navegador (`validarArquivo` é assíncrona): 20 mil linhas validam sem congelar; o
    detalhe desenha 500 linhas e o relatório `.csv` leva todas.
  - **Importar `sp_help`** (`importarSpHelp`): acha o bloco `Column_name`; lê **TAB** (grade do SSMS) ou **modo texto**
    pelas posições do cabeçalho (separar por espaços perderia as células vazias de Prec/Scale). `Length` do `sp_help` é
    em **bytes** (nvarchar ÷ 2) e `Prec` é o número de dígitos; decimal vira `N` de tamanho `Prec + 1` (a vírgula),
    como `000000000000,00`. Colunas de controle (`RowId`, `Id*`, `Processar`, `Nome_Arquivo`) e calculadas saem
    **desmarcadas**.
  - **Exportação:** `montarPlanilhas` devolve as abas como matrizes (testáveis) e a tela só passa ao SheetJS (o mesmo
    do construtor de consultas, com SRI, **só escreve**). O formato segue o de planilhas de referência (só a
    **estrutura** foi usada; nada delas entra aqui): **REGRAS** tudo na coluna B (a A é margem estreita); por layout,
    **cabeçalho na linha 1**, posição inicial/final como **fórmulas** (`=E2+1`, `=D3+F3-1`, só quando todo campo tem
    tamanho), a **linha de exemplo colada na célula do título** da coluna de valor (`J1`) e `=MID($J$1,D2,F2)` abaixo;
    no delimitado, `TRIM(MID(SUBSTITUTE($J$1,";",REPT(" ",300)),(A2-1)*300+1,300))` (tabulação vira `CHAR(9)`).
    **Armadilha do SheetJS:** célula `{f,v}` sem `t` sai como `t="str"` (resultado como texto) — dar `t` explícito
    (`n`/`s`). A prova de que as fórmulas valem num motor de verdade foi gravar **sem o valor guardado**, recalcular no
    LibreOffice e comparar (63 células, 0 divergências). O Excel recalcula ao abrir; o `SUBSTITUTE` do delimitado não
    respeita aspas (o valor guardado usa o parser RFC 4180). O **rodapé** e as colunas "Exemplo formato", "Complemento"
    e "Campo chave" seguem a descrição do dono — nenhuma referência as traz — e estão em `tasks/backlog.md`. O título
    da coluna de destino é **dado do projeto** (`rotuloDestino`), não constante: assim o repositório continua sem nome
    de produto e quem usa escreve o nome do seu sistema.
  - **Tela:** `npm run layout-arquivos` (`scripts/conferir-layout-arquivos.mjs`, roda no CI) percorre os dois casos —
    posicional (editar, reordenar, validar o exemplo com defeitos, 5 mil linhas, relatório) e CSV por `sp_help`
    (importar, validar em ISO-8859-1, `.xlsx`, `.json`, recarregar) — **sob a CSP aplicada**, com checagem de que um
    valor `<img onerror>` do arquivo aparece como texto. Tudo da tela entra por `textContent`/`value`.
- **Mensagens SOAP: montar, enviar e ler** (`tools/dados/soap/`, dez/2026): ferramenta de **estudo**, no molde do Layout de
  arquivo — `soap-logica.js` (**sem DOM**, com `scripts/tests/soap.test.mjs`), `soap-exemplos.js` e `soap.js` (só desenha). Três
  assuntos que não se misturam: **XML** (`lerXml`), **SOAP** (envelope, requisição HTTP, `lerEnvelope`, Fault) e o **serviço simulado**
  (`responder`). **Nada chama serviço real** e isso é o desenho, não uma limitação provisória: o navegador só lê resposta de outro
  domínio com CORS liberado, e consulta real traz dado de pessoa. O "Enviar" é uma chamada de função dentro da página; o serviço é
  fictício (`ConsultarParcelas`, contratos `CT-1001`/`CT-2002`, domínio `.invalid`, que nunca resolve) e o teste de tela prova que
  nenhuma requisição sai para ele. Um serviço real de cliente deu origem ao pedido, mas **nome, host e operação dele não entram aqui**.
  - **Leitor de XML próprio**, e não `DOMParser`: o teste roda em Node, e ele **recusa `DOCTYPE`/`ENTITY`** (XXE e expansão de entidades;
    SOAP não usa DTD), limita tamanho/profundidade/elementos e diz **linha e coluna** do erro. Namespace é resolvido de verdade.
  - **O que a especificação diz e a ferramenta segue:** 1.1 usa `Content-Type: text/xml` + cabeçalho `SOAPAction: "…"` (entre aspas);
    1.2 usa `application/soap+xml` com `action="…"` no Content-Type e **não tem** cabeçalho SOAPAction; os filhos do `Fault` 1.1 **não têm
    namespace** (`faultcode`, `faultstring`, `detail`) e os do 1.2 têm; `Content-Length` conta **bytes** UTF-8. O serviço simulado imita o ASMX
    do .NET: SOAPAction padrão = namespace + "/" + operação, e **todo Fault sai com HTTP 500** (a especificação manda 400 para Sender).
  - **Valor tipado** (`erroDoValor`): decimal com vírgula e data `DD/MM/AAAA` são recusados com a dica do formato XSD — é o engano mais comum de quem
    vem do pt-BR. Valor digitado entra no XML **sempre escapado** (`escaparXml`), inclusive quando volta numa mensagem de Fault; a tela usa só `textContent`.
  - **Lista × registro:** `acharTabela` só reconhece lista com **2 ou mais** itens (uma lista de um item é indistinguível de um registro); nesse caso a
    tela mostra os campos achatados. Não é falha, é a ambiguidade do ASMX.
  - **Tela:** `npm run soap` (`scripts/conferir-soap.mjs`, roda no CI) percorre montar 1.1/1.2, validação, envio, Fault 1.1/1.2, cabeçalho, XML editado à mão e
    leitura, **sob a CSP aplicada**, com XML colado contendo `<img onerror>` aparecendo como texto.
- **Base64** (`tools/dados/base64-pdf/` e `decodificador/`): decode 100% no browser.
  `base64-pdf` extrai Base64 embutido em JSON automaticamente (detecta por magic bytes
  `%PDF`). `decodificador/` é o conversor universal (Base64, URL, HTML entities, hex,
  binário, ROT13, JWT, Unicode escape) com detecção automática de formato.
- **Geradores de dados fictícios BR** (nome/CPF válido/RG/celular/CEP/endereço/e-mail) ficam
  em `assets/js/fake-data-br.js` (módulo sem dependência de DOM). Reusar em vez de
  reescrever gerador. O **RG** segue o padrão de São Paulo (8 dígitos + verificador, que
  pode ser "X") — não há regra nacional, e a tela diz isso; o dígito foi conferido contra um
  RG de gerador de referência, e esse caso está nos testes. A tela
  `tools/cobranca/massa-dados/` importa CPF, CNPJ (numérico e alfanumérico), RG e CEP do
  módulo (por isso o `script.js` dela é `type="module"`) e guarda só a formatação e as opções da tela.
  O CNPJ alfanumérico (regra de 2026) usa o mesmo módulo 11, com cada caractere valendo o código ASCII
  menos 48, e o cálculo é conferido contra o exemplo público da Receita (12ABC34501DE → DV 35). O CEP já
  saiu **com zero na frente** em ~9% dos casos (sufixo sem preenchimento + `padStart` no fim): o teste
  agora exige 8 dígitos sem zero inicial e sufixos como "007". A tela **gera sozinha**: ao abrir,
  ao trocar de gerador e a cada opção mexida — nunca fica vazia nem com dado velho — e
  **"Copiar" fica junto do resultado e leva só os registros**, sem a linha de título (que
  aparece apagada na tela e vai no arquivo). Três cuidados que custaram um teste cada: sair
  do campo de quantidade dispara `change` sem o número mudar, então só regenera se a
  assinatura das opções mudou (senão o dado trocava debaixo do clique em Copiar); as linhas
  que estão na tela vão para o arquivo baixado como estão; e a linha de estado reserva o
  espaço mesmo vazia, para não empurrar o botão na hora do toque. No celular o menu lateral
  vira um `<select>` montado da mesma lista (`generatorMeta`). As opções escolhidas ficam em
  `localStorage` (`arribaMassaDados:opcoes`) só como conveniência de quem usa.
- **Rede e diagnóstico** (`tools/rede/`, nov/2026): duas telas de suporte que **não usam
  servidor do projeto**. A lógica mora fora do `script.js` para ter teste
  (`scripts/tests/rede.test.mjs`, resolvedor simulado): `dns/dns-logica.js` e
  `meu-dispositivo/detectar.js`.
  - **DNS** sai do navegador por DNS sobre HTTPS (Google Public DNS; Cloudflare de reserva),
    os dois em JSON e com CORS aberto. Três modos: conferir os registros que o provedor
    mandou cadastrar, analisar o e-mail do domínio (SPF, DKIM, DMARC, MX) e consulta avulsa.
    Resposta de DNS é **conteúdo de terceiro**: entra por `textContent`, nunca `innerHTML`
    (TXT aceita qualquer texto, inclusive `<script>`).
  - **O DKIM não é listável:** o seletor é escolhido pelo provedor e o DNS não permite listar
    os nomes de uma zona. A tela tenta os seletores conhecidos e **diz que não achar não é
    prova de que não existe** — senão a ferramenta mente.
  - Dois enganos de cadastro são detectados por **tentativa**, não por adivinhação: domínio
    repetido no nome (consulta `nome.zona.zona`) e CNAME criado como TXT. `zonaProvavel()` é
    palpite (não lê a lista pública de sufixos) e serve só para isso.
  - **Versão de sistema congelada não é repetida como verdade:** o Chrome no Android diz
    sempre "Android 10" e o macOS diz sempre "10.15.7"; Windows 10 e 11 se apresentam igual
    sem Client Hints. Nesses casos `detectarSistema()` devolve a versão vazia e uma
    `observacao` explicando — era isso ou mostrar um número errado com cara de certo.
  - **Uma página não enxerga o próprio IP público** (quem enxerga é o servidor do outro
    lado), daí o serviço externo (ipify). Falha dele não pode derrubar a tela: o resto é
    local e continua.
- **Gamificação de trilhas** (pontos/badges/progresso) é genérica em
  `assets/js/gamification.js`, 100% `localStorage`, sem backend — recebe `trackId`. A
  trilha de SQL é a primeira consumidora; trilha nova reusa o mesmo motor.
- **Sandbox SQL** roda via AlaSQL 100% no navegador, contra `assets/data/sandbox-schema.js`
  (modelo de cobrança com dados **100% inventados**). O simulador tem limites que o T-SQL não tem, então
  `scripts/tests/sql-sandbox.test.mjs` roda **todas** as consultas (as do playground, o "try it" e os 46
  exercícios das lições) contra o AlaSQL de verdade e exige que rodem sem erro e **voltem linhas**; consulta ou
  lição nova entra sozinha. O mesmo teste **trava a versão**: o AlaSQL do `scripts/package.json` tem de ser o
  que as duas telas carregam do CDN, senão ele prova uma coisa e o site roda outra. **Para subir o AlaSQL:**
  versão no `package.json` + `npm install`, nas duas tags do HTML, hash SRI do pacote npm, e rodar `npm test`
  (o Dependabot vai abrir PR do `alasql` em `scripts/`; ele fica vermelho até as tags acompanharem, e é de
  propósito). Em 4/12/2026 o 4.19.1 passou para o 4.23.5 com as 69 consultas devolvendo o mesmo resultado, em
  Node e no navegador.
- **Semeadura do AlaSQL é fonte única em `assets/js/sql-sandbox.js`** (`semearTabelas()` +
  `executarQuery()`). **Não use `SELECT * INTO tabela FROM ?`**: não funciona no AlaSQL 4
  (estoura em `'xcolumns'`) e era o bug que deixava o sandbox quebrado, escondido num
  `try/catch` que só logava aviso. O que funciona é `DROP TABLE IF EXISTS` → `CREATE TABLE`
  → `INSERT INTO ... SELECT * FROM ?` (idempotente). Cuidado com alias: `AS Total` quebra o
  parser (palavra reservada) — usar `Qtd_Linhas` e afins.
- **Histórico/consultas salvas de SQL** ficam em `assets/js/sql-query-store.js` — módulo
  genérico por `toolId`, 100% `localStorage`. Usado pelo playground e pela trilha.
- **Centro de Aprendizado** (`pages/aprender/`): card por tópico com exemplo de código real
  + "Try it Yourself". Adicionar tópico = adicionar um objeto em `TOPICOS`
  (`pages/aprender/script.js`); nenhum card é escrito à mão no HTML. O painel de progresso
  **não tem dados próprios**: soma o que `gamification.js` e `sql-query-store.js` gravam.
- **Editor Web** (`tools/dados/editor-web/`): três abas viram um documento só, renderizado
  num `<iframe srcdoc>`. **O `sandbox` é de propósito `allow-scripts allow-forms
  allow-modals allow-popups` SEM `allow-same-origin`**: o JS do usuário executa de verdade
  mas fica em origem opaca, sem alcançar `localStorage` nem o DOM da página. **Não adicione
  `allow-same-origin`** — junto com `allow-scripts` isso anula o sandbox. Como o iframe está
  em outra origem, o console dele não é legível daqui: `PONTE_CONSOLE` é injetada no
  documento gerado e manda tudo via `postMessage`; o pai valida por
  `evento.source === preview.contentWindow` (o `origin` vem `"null"`). O `.html` baixado sai
  **sem** a ponte.
- **Validar e consultar pela API** (`tools/dados/api-privada/`, nov/2026): a única tela que
  chama servidor — `https://api.arriba.jm.dev.br`, repositório `arriba-api`. **A API é
  privada e nenhum segredo entra neste repositório**: site estático é público por definição.
  Dois jeitos de entrar, nenhum grava nada no navegador: (1) **usuário e senha** →
  `POST /auth/login` devolve cookie `HttpOnly` que o JS não lê, mandado sozinho com
  `credentials: "include"`. Funciona porque `arriba.jm.dev.br` e `api.arriba.jm.dev.br` são o
  mesmo *site* (`dev.br` é sufixo público, então o cookie `SameSite=Lax` vai junto) e a API
  libera CORS só para esta origem; (2) **chave de API** digitada na hora, guardada numa
  variável do módulo — some ao recarregar, **nunca** em `localStorage`/`sessionStorage`.
  `?api=` só aceita `http://localhost`: aceitar qualquer endereço deixaria um link
  `?api=site-dele` receber a senha digitada. Resposta da API é escrita com `textContent`,
  nunca `innerHTML` (o endereço da ViaCEP é dado de terceiro). O exemplo de consulta de CNPJ
  **não existe de propósito**: consulta precisa de CNPJ real, e exemplo aqui é fictício.
  Preview da Vercel (`*.vercel.app`) **não** entra: não é o mesmo site nem está no CORS.
- **Painel da API** (`pages/admin/painel-api.html`, nov/2026): lê `/v1/painel/resumo` e
  `/v1/painel/chamadas` da Arriba API — só administrador, fora do menu e da busca,
  `noindex`. Mostra quatro números, o volume no período em colunas e tabelas por rota, por
  API pública e das últimas chamadas. A API registra só o **molde da rota**
  (`/v1/consultar/cep/:cep`), nunca o dado que passou. O gráfico é uma série só, então não
  tem legenda (o título diz o que é); cada coluna responde a mouse **e** foco de teclado, e
  há a mesma informação em tabela. Acima de 48 h as colunas viram por dia. A cor da marca é
  `--rw-grafico`, **não** `--rw-red`: no tema escuro a terracota (#E08A55) passa da faixa de
  luminosidade de marca de dado — o token foi validado nos dois temas. A tela diz onde o
  histórico está guardado (memória ou Postgres), para "sem chamadas" não se confundir com
  "a memória zerou".
- **Chatbot e provedores de IA** (`assets/js/chatbot.js` + `assets/js/llm-providers.js`): o
  padrão é `local` — responde pela base `assets/data/base-conhecimento.js` no próprio
  navegador, sem rede, sem chave, sem custo. IA de verdade é **opt-in** e **só o
  administrador configura**, em `pages/admin/configurar-chat.html`: `ollama` (modelo na
  máquina de quem usa), `openai`, `anthropic` e `gemini` (BYOK). `llm-providers.js` é a
  fonte única de provedor. Ordem: base local primeiro; quando ela não cobre, o provedor que
  o administrador configurou naquele navegador; sem ele, a **IA do servidor** (abaixo), se
  ligada; falha de qualquer um **sempre** cai na local.
  No provedor do administrador, **a chave fica no localStorage de quem digitou** e a chamada
  sai do navegador dela. Nunca commitar chave nem colocá-la em variável de build — tudo que
  vai para um site estático é público. O histórico da conversa é só em memória.
  - **IA do servidor para visitantes (nov/2026, desligada por padrão).** A Arriba API guarda a
    chave do provedor e expõe `POST /publico/chat`; `perguntarAoChatPublico()` em
    `arriba-api.js` é quem chama. Liga-se em **dois lugares**: `IA_CHAT_PUBLICO=true` no
    Render **e** `CHAT_PUBLICO_LIGADO = true` em `arriba-api.js`. Com o do site desligado o
    chat nem tenta — não acorda o servidor à toa nem deixa o visitante esperando. Ligado, o
    chat **avisa na abertura** que a pergunta pode ser enviada a um serviço de IA e o
    subtítulo muda; o que a pessoa escreve passa a sair do navegador, então esse aviso não é
    opcional. Se o servidor responde `IA_DESLIGADA`, o chat para de tentar naquela visita e
    responde pela base, sem mensagem de erro. O estado dos dois lados aparece no quadro "IA
    do servidor" de `pages/admin/configurar-chat.html` (só leitura; nunca mostra chave).
  - **Busca na base por palavra, não por pedaço de texto.** Palavra-chave casa por palavra
    inteira e palavra solta casa pelo começo de uma palavra (com tolerância a plural). Por
    pedaço, a palavra-chave "api" casava dentro de "c**api**tal" e "qual a capital da
    França" voltava a sugerir ferramenta — regressão que entrou junto com a entrada da API
    na base e só apareceu no teste de tela. Palavra-chave nova e curta: testar com uma
    pergunta fora do assunto.
  - **Configuração só para administrador (nov/2026).** O painel que a engrenagem abria
    dentro do chat, à vista de qualquer visitante, virou a página
    `pages/admin/configurar-chat.html` (fora do menu, da busca e com `noindex`). Ela só mostra
    o formulário depois que a **Arriba API** confirma, pelo cookie, uma sessão com
    `role: "admin"`. No chat, a engrenagem virou um **link** para essa página e só aparece no
    navegador em que o administrador já entrou — uma marca em `localStorage`
    (`arribaAdmin:atalho`, de `arriba-api.js`) que **só decide se o atalho aparece**, sem
    dar acesso a nada. Assim o chat não chama a API a cada página (acordaria o Render à
    toa). Honestidade sobre o que isso protege: esconder formulário em site estático não é
    segurança; é aceitável porque **não há segredo do site** nesse formulário — a chave do
    provedor é de quem digita e fica no navegador dele. A configuração vale **para aquele
    navegador**: IA para todos os visitantes exige guardar a chave no servidor (fase 3 da
    API, no backlog).
  - **Escrita do chat (nov/2026):** o primeiro balão diz que é um **assistente automático**
    e o que ele faz; quando não sabe, diz "não sei" e oferece caminho — "achei algo
    parecido" e "não tenho nada" são respostas **diferentes** (misturar as duas era o que
    fazia "qual a capital da França" virar uma lista de ferramentas). O subtítulo mostra
    **de onde vem a resposta** (base do site ou provedor), não um humor do mascote. Fala com
    quem visita o site: nada de "encaminhar para DEV" ou "resposta para cliente".
  - **Estilo em `assets/css/chatbot.css`, fonte única** — antes eram ~550 linhas em
    `style.css` que se sobrescreviam. O widget **não usa as classes `.card` do Bootstrap**:
    as regras globais de `.card-header` (com `!important` no tema escuro) brigavam com o
    cabeçalho. O lançador **não anima sozinho** (movimento automático sem pausa fere a WCAG
    2.2.2); movimento só no hover, e some com `prefers-reduced-motion`.
  - **Camada 1070, acima do topo fixo (1060).** Em 1050 o cabeçalho do chat — com o botão de
    fechar — ficava atrás do topo em qualquer tela abaixo de ~800 px de altura, inclusive
    no celular, e isso foi para o ar porque o teste rodava só numa janela de 900 px. Mudou
    tamanho ou posição do chat, confira em várias telas (baixa, notebook, celular, celular
    deitado) se o fechar e o campo continuam visíveis **e por cima** (`elementFromPoint`).
- **Base de conhecimento do app de chat** (`apps/arriba-chat-ia/server/src/knowledge/`): o
  chat do app consulta a **documentação do próprio repositório** antes de chamar o modelo.
  É cópia importada, não leitura ao vivo (`npm run kb:import` ou o botão na aba "Base de
  conhecimento" do admin). Fontes: `assets/data/base-conhecimento.js` e os arquivos de
  `README.md`, `CLAUDE.md`, `.claude/memory/`, `tasks/` e `pages/docs/`. A busca é a textual
  do Postgres com dicionário português, sem embeddings — decisão medida: nessa escala a
  busca nativa responde e é uma dependência a menos. O importador corta frase que se repete
  em muitos documentos (era 48% do texto quando a base eram páginas de template), e isso
  depende de `textoDeHtml()` **preservar a quebra de bloco**. A resposta cita `[1]`, `[2]` e
  as fontes ficam gravadas em `Message.knowledgeUsed`.
- **Limite de tentativas de login** (`server/src/auth/limiteTentativas.ts`, nov/2026; o arquivo é **igual nos
  dois apps** porque cada app é independente e não importa do outro): depois de 5 falhas na mesma conta
  (chave **IP + e-mail**) ou 20 de um mesmo IP em 15 minutos, `/auth/login` responde **429** com
  `Retry-After`, **antes** de consultar o banco e de pagar o scrypt. Conta só **falha** (acerto zera a conta).
  A chave leva o IP **de propósito**: só com o e-mail, qualquer pessoa derrubaria o login de outra errando a
  senha dela. O bloqueio não depende de o e-mail existir (a chave é o texto digitado), para não virar jeito
  de enumerar contas. A auditoria ganha **uma** linha quando a porta fecha (`auth.login_bloqueado` no chat,
  `login.bloqueado` no comunicados), não uma por tentativa recusada — senão o atacante enche a tabela de log.
  O estado é **memória**: reiniciar zera, mais de uma instância conta separado e ataque por muitos IPs passa.
  Atrás de proxy o IP só é o do visitante com `trust proxy` ligado (o chat liga em produção; o comunicados
  roda direto na máquina de quem opera). Testes em `tests/limiteTentativas.test.ts`, com relógio injetado.
- **Comunicados** (`apps/comunicados/`, out/2026): portal de cartas modelo e disparo de
  e-mail. **SQLite**, e não Postgres: roda na máquina de quem opera, e um arquivo em
  `dados/` elimina servidor de banco, porta e usuário para administrar. Quatro regras
  moram no código e não podem ser afrouxadas sem pensar: a senha do SMTP é cifrada
  (AES-256-GCM) e **nunca volta por HTTP** — campo vazio na tela significa "mantém",
  não "apaga"; todo erro de envio passa por `envios/mascarar.ts` antes de ser guardado,
  porque o diálogo SMTP traz o `AUTH LOGIN` com a credencial; os destinatários vão em
  **CCO** com o remetente no "Para", senão um cliente vê a lista dos outros; e o
  descadastro é consultado em **todo** disparo, inclusive em lista colada à mão. As
  variáveis da carta (`{{nome}}`, `{{cliente}}`…) são declaradas em
  `cartas/variaveis.ts` — fonte única da tela, do preenchimento e da conferência — e o
  valor é **escapado** no corpo HTML (nome com `<` quebraria o layout; com `<script>`,
  executaria no cliente de e-mail de quem recebe). **Personalização só funciona com lote
  de 1**: o lote vira uma mensagem só, então `{{nome}}` fica vazio quando há mais de um
  destinatário. `SMTP_MODO_TESTE=1` grava `.eml` em `dados/saida/` em vez de mandar pela
  rede — é como o fluxo é testado sem servidor.
  **O corpo da carta é HTML de qualquer usuário autenticado, não só do admin** (`OPERADOR` também cria e edita
  carta; só `ADMIN` cria usuário e mexe no SMTP). Por isso a prévia **nunca** entra na página do portal: mora num
  `<iframe sandbox="" srcDoc=…>` (`CartaEditor.tsx`). Era `dangerouslySetInnerHTML`, e um operador conseguia gravar
  `<img onerror=…>` que rodava na sessão do admin ao abrir a carta e criava uma conta ADMIN (reproduzido com o app
  no ar, antes e depois). Tela nova que mostre HTML de carta, de e-mail enviado ou de qualquer campo digitado por
  outro usuário usa o mesmo iframe — não `dangerouslySetInnerHTML`.
- **Cabeçalhos de segurança** (`vercel.json`, nov/2026): `nosniff`, `Referrer-Policy`,
  `Permissions-Policy` (câmera, microfone, localização desligados), HSTS, `X-Frame-Options:
  SAMEORIGIN` e a **CSP completa, aplicada** (`Content-Security-Policy`, cinco regras por caminho — ver o fim
  deste item), que barra `<script>`, `<style>` e `style="…"` injetados. Ferramenta nova já nasce
  sem script/estilo dentro do HTML, para não aumentar a conta — e agora **a conta é conferida**:
  `npm run csp` (`scripts/conferir-csp.mjs`, roda no CI) serve o site com a política-alvo em `Report-Only`,
  abre cada página no Chromium e junta as violações; a `scripts/csp-baseline.json` guarda quantas cada página
  tem e a conferência **falha se alguma passar do seu número** (catraca: ninguém piora, cada página migrada
  baixa a linha, e `--atualizar` regrava). Em 4/12/2026 eram **102 violações em 24 páginas** (22 `<style>`, 28
  `<script>`, 46 `style="…"`, 6 de `eval`) e, depois do primeiro lote de migração, **78**: 24 das 28 eram o
  mesmo `initThemeToggle()` copiado em cada página, que virou `assets/js/tema-init.js` (página nova usa
  `<script type="module" src="…/assets/js/tema-init.js">`, nunca o trecho em linha). O segundo lote moveu os 24 `<style>` para um `<nome-da-página>.css` ao lado do HTML
  (**56** violações pela medição de então, **58** depois de corrigir a catraca, que pulava as quatro páginas de qualquer
  pasta `docs`; `style-src-elem` zerou) — página nova linka um `.css`, nunca escreve `<style>`; a prova de que nada
  mudou foi o **estilo computado de 10.199 elementos, em 26 páginas nos dois temas, idêntico antes e depois**
  (comparar pixel é mais fraco: páginas com dado aleatório ou hora variam sozinhas). O terceiro lote moveu os 5
  `<script>` com lógica própria (a home, os dois do gerador de CSV, o conversor CSV→JSON e o gerador de hash) para
  `<página>.js`, no mesmo ponto da página e com **o mesmo código, conferido linha a linha**: **53** violações,
  `script-src-elem` zerou, e só restam os `style="…"` e o `eval` do AlaSQL. O quarto lote converteu 43 dos `style="…"`
  em classes (**10** violações): os estáticos do HTML por `assets/css/utilitarios.css` (`.u-mt-8`, `.u-w-0`… com
  `!important`, para valer o mesmo que o atributo valia) e classes por página; os que o JavaScript escrevia por
  `innerHTML` (`cnab400/ui.js`, `auth/callback`, query-builder, SQL playground e trilha de SQL) também. Cuidado: classe
  de elemento cujo `style` o JS reescreve depois (largura, `display`) **não** leva `!important`. Prova: estilo
  computado de 10.199 elementos em 26 páginas × 2 temas, 0 diferenças (a margem da home oscila sozinha, com ou sem a
  mudança), e os pontos que só aparecem após uma ação foram conferidos por fluxo real (SQL playground) ou por injeção
  do markup antigo × novo. **Os 10 que sobraram não eram descuido** — os dois modelos de carta geram **conteúdo de e-mail**
  (estilo em linha) e as duas telas de SQL têm o `eval` do AlaSQL —, e viraram **exceção declarada no `vercel.json`**.
  - **A política mora no `vercel.json`**, em cinco regras de `Content-Security-Policy` com `source`
    **mutuamente exclusivas** (a geral, que exclui por lookahead os caminhos das outras quatro; SQL +
    `'unsafe-eval'`; carta + `style-src 'unsafe-inline'` e `img-src https:`; Base64→PDF + `object-src 'self' blob:`,
    porque o visualizador de PDF do navegador dentro do `<iframe>` de `blob:` é barrado por `object-src 'none'` e o
    Chromium sem tela dos testes não tem visualizador para provar; Editor Web, que roda código de quem usa, +
    `'unsafe-inline'`/`'unsafe-eval'`/`https:`). Exclusivas porque o Vercel combina as regras que casam e não dá
    para provar daqui qual vence quando duas dizem a mesma coisa — e a regra geral **não** repete o cabeçalho da
    antiga CSP mínima: `base-uri` e `frame-ancestors 'self'` agora vão dentro das cinco políticas. **Mudou a política
    base? Mude nas cinco regras** (as strings são cópias; o JSON não tem como importar).
  - **`npm run csp` mede contra o `vercel.json`**, não contra uma cópia no script (`scripts/lib-csp.mjs`), e **sai com
    erro se uma página casar com zero ou duas regras**. A linha de base está em **zero**: a catraca agora é "nenhuma
    violação". Página nova que precise de exceção ganha regra própria no `vercel.json` **e** entra na exclusão da
    regra geral.
  - **`npm run csp:aplicada`** serve com a política **bloqueando de verdade** e usa o que depende das exceções
    (consulta SQL, prévia da carta, Editor Web com script, eval, estilo e console, a lógica do Base64→PDF) e os estados dinâmicos (chat
    respondendo, mega-menu, busca, tema). A prévia da carta e o Editor Web são **comparados com a mesma execução sem
    política** (estilo calculado e texto idênticos) e `npm run csp:controle` aplica a política **sem as exceções** e
    exige que as telas excepcionais falhem — é o que mostra que o teste não passa no vazio. Os dois rodam no CI.
  - **A `source` do Vercel é path-to-regexp, e não expressão regular pura:** o primeiro envio falhou o deploy com
    `invalid source pattern` por um grupo `(?:a|b)` no início de um grupo da `source` — aceita-se `(a|b)` e o
    lookahead aninhado `((?!x).*)`, não `(?:…)` solto. O script local não pega isso (usa `RegExp`); **quem pega é o
    status da Vercel no PR**, então mexeu na `source`, espere esse status antes de mesclar.
  - **Também não é possível provar daqui** que o Vercel casa as regras como o script casa (a `source` é path-to-regexp, o
    script usa expressão regular pura): o ambiente de desenvolvimento do Claude Code tem o proxy bloqueando
    `arriba.jm.dev.br` e os previews. Quem fecha essa lacuna roda **no site publicado**, de duas formas: **sem
    Node**, colando `scripts/conferir-cabecalhos-navegador.js` no console do navegador (F12) — confere as cinco
    páginas, uma de cada regra —, ou **com Node**, `node scripts/conferir-cabecalhos.mjs <url>` (`npm run
    csp:cabecalhos -- <url>`; compara o texto inteiro da política das 37 páginas, e `--amostra` só uma de cada
    regra). Os dois acusam cabeçalho ausente, **duplicado** (duas regras casaram) ou de outra regra, e foram
    testados contra servidor que entrega o certo (passa) e servidores errados (falham). **Mexeu na `source` ou nas
    políticas? Rode um deles no preview do PR antes de mesclar** — e olhe a página de PDF e a de SQL à mão: é o
    que um servidor local não prova.
  - **O exemplo do decodificador de carta era uma carta real, escondida em hexadecimal + GZIP** (`exampleHex` em
    `script.js`): logo, produto e site de uma empresa. Passou pela limpeza porque nenhuma busca por texto o
    enxerga, e foi achado pela rede (o navegador tentou baixar o logo). Foi trocado por uma carta fictícia. **Conteúdo
    comprimido ou codificado precisa ser decodificado para ser conferido** — vale para qualquer outro exemplo
    embutido. O `--detalhe` diz arquivo e linha. Dois achados que mudam o plano:
  o **AlaSQL usa `eval`** (as duas telas de SQL precisam de `'unsafe-eval'`, então a política global não pode
  tê-lo e essas duas páginas levam cabeçalho próprio no `vercel.json`), e `style="…"` também vem do **JavaScript**
  (`innerHTML` com atributo de estilo, ex. `cnab400/ui.js`), não só do HTML — atribuir por `elemento.style.x = …`
  é permitido. `SECURITY.md` diz o que está no escopo e
  como relatar; `.github/dependabot.yml` acompanha `scripts/`, os dois apps e as ações do CI — **não** a
  CDN (Bootstrap, Font Awesome, AlaSQL, Quill, pinadas com SRI, mais o SheetJS no construtor de consultas): essas se trocam à mão — o AlaSQL tem espelho em `scripts/` (ver "Sandbox SQL"), então o Dependabot avisa dele —, e o Bootstrap é **uma versão só em todas as páginas** (hoje 5.3.9; a home já ficou uma temporada numa versão diferente das outras).
- **Integridade de CDN (SRI)**: toda tag de `cdn.jsdelivr`/`cdnjs` tem `integrity` +
  `crossorigin`. Ao adicionar biblioteca de CDN, **gerar o hash junto** — sem ele,
  comprometimento do CDN executa JS arbitrário em todas as páginas. O hash sai do pacote npm
  (`npm pack <pkg>@<versão>` → `openssl dgst -sha384 -binary <arquivo> | openssl base64 -A`).
  **Sempre pinar versão exata**: tag flutuante muda sozinha e impede fixar hash.
- **Ícone do site** (`assets/icons/`, nov/2026): o **mascote do projeto** (o sapo verde de
  `assets/img/frames_arriba/`, o mesmo do chat), em arte de pixel. `favicon.ico` traz 16,
  32, 48 e 64 — **desenho feito pelo dono**, não reamostrado por script. `apple-touch-icon.png`
  (180) é gerado a partir do 64 do `.ico`, com dois cuidados: **vizinho mais próximo**, senão
  a reamostragem suave borra o quadriculado da arte, e **fundo opaco** (`--rw-bg`, areia) sem
  canto arredondado nosso, porque o iOS ignora transparência e aplica a máscara dele.
  As páginas linkam os dois, com `sizes` no `.ico` para o navegador escolher o tamanho certo.
  - Ao trocar a arte, refazer o `apple-touch-icon.png` a partir do novo `.ico` e conferir que
    ele **decodifica** no navegador (`new Image().decode()`), não só que o arquivo é servido.
  - `favicon_old.ico` é o ícone cinza anterior, guardado pelo dono; nenhuma página o usa.
- **Imagens: só o que é do projeto.** `assets/img/` guarda o fundo e o cartão do topo da
  home, as bandeiras de idioma e o mascote (o sapo laranja em uso e o desenho antigo, de
  backup). Em nov/2026 saíram 233 arquivos que não eram: logos de bancos, logo de empresa e
  de produto, telas reais de produto, um mascote com o símbolo da empresa e fotos de banco
  de imagens de um site corporativo — nenhum era usado por página alguma. Imagem nova entra
  só se for feita para o projeto ou tiver licença que permita, e com a origem anotada.
  **O histórico do git recomeçou em 13/11/2026**, num repositório novo com o mesmo nome: o
  primeiro commit é o estado daquele dia. O repositório anterior foi renomeado, ficou
  privado e **foi apagado pelo dono em 20/11/2026** — com ele saíram as versões antigas, os
  25 PRs e os arquivos removidos que ainda viviam lá. Não há outra cópia desse histórico
  no GitHub. Forçar o envio por cima da `main` não bastava: o GitHub mantém os commits
  antigos presos a cada PR já aberto — por isso foi preciso um repositório novo.

## Estado atual

Entregue e funcionando:

- Validador CNAB 400 (Bradesco, Itaú, BMP, Inter e o CNAB 444 do Paulista/FIDC), validar e gerar, com conferência de trailer e validação de conteúdo (campo a campo, na leitura e antes de gerar).
- CNAB 240: conferência de estrutura (qualquer banco), layouts do Santander (cobrança) e do Inter (pagamentos) com validação de campos e geração, e página de referência dos padrões 240 e 400.
- Validador de CSV e gerador de CSV compartilhando a mesma fonte de layouts.
- Utilitários de dados: JSON, hash, CSV↔JSON, Base64→PDF, decodificador universal.
- Layout de arquivo (posicional e CSV): documentar o layout como na planilha, importar campos de um `sp_help`, validar o arquivo do cliente linha a linha (inclusive notação científica e zeros perdidos pelo Excel) e exportar para `.xlsx`, modelo e `.json`.
- Mensagens SOAP (montar, enviar e ler): estudo de SOAP 1.1/1.2 com serviço simulado local, leitura de resposta e Fault; nenhuma chamada a serviço real.
- Rede e diagnóstico: "Meu IP, navegador e sistema" e "Conferir DNS e e-mail de um domínio"
  (registros esperados, SPF, DKIM, DMARC), tudo pelo navegador.
- Massa de dados fictícios e decodificador/criador de modelo de carta.
- Centro de Aprendizado, trilha de SQL com gamificação e SQL Playground (AlaSQL).
- Editor Web com preview ao vivo e sandbox endurecido.
- Tela "Validar e consultar pela API", ligada à Arriba API privada (login por cookie
  `HttpOnly` ou chave só em memória).
- Configuração do chat e Painel da API em páginas de administração, abertas só com sessão
  de administrador na Arriba API.
- Chat do site (base local + provedores BYOK) e `apps/arriba-chat-ia` (multi-provedor,
  streaming SSE, administração, auditoria e base de conhecimento).
- `apps/comunicados`: portal de cartas modelo e disparo de e-mail em lotes, com
  descadastro, histórico por destinatário e configuração de servidor SMTP.

O que falta está em `tasks/` — e as decisões que dependem do dono, em
`tasks/decisoes-pendentes.md`.

## Convenções de trabalho

- Antes de apagar qualquer arquivo, **verificar referências com `grep`** — nunca remover às
  cegas. Depois de renomear caminho, conferir também **import relativo** (`../../`), que não
  aparece numa busca pelo caminho a partir da raiz.
- Commits pequenos e por parte, em `tipo(escopo): descrição`.
- Respostas e comentários em **português (Brasil)**.
- Preservar o visual/tom retro-criativo e a paleta boho tech (terracota, oliva, mostarda,
  areia). **Cor nova entra em `tokens.css`, nunca escrita à mão no HTML da ferramenta** — e
  antes de adotar, medir o contraste do par (texto × fundo) em que ela vai ser usada.
- Depois de mexer em cor, rodar `scripts/conferir-contraste.mjs` nos **dois** temas: ela
  pega cor fixa esquecida que a paleta no papel não mostra. Mede cada página no
  carregamento **e** os estados abertos da lista `ESTADOS` (chat aberto e respondendo, chat
  do administrador, mega-menu, busca) — interface nova que só aparece depois de um clique
  entra nessa lista. O tema escuro é ligado **sem transição**: medir no meio da animação de
  cor reprovava texto bom numa rodada e passava na outra.
- **Conferência de contraste sem o CDN não vale.** Se o Bootstrap não carrega, a página é
  pintada sem ele e a medição dá "0" para uma tela que não existe — foi assim que 74
  reprovações passaram numa máquina com o CDN bloqueado e só apareceram no GitHub. Agora
  folha de estilo que falha derruba a conferência (saída 2, "MEDIÇÃO INVÁLIDA"). Em máquina
  sem acesso ao CDN, baixar os pacotes com `npm pack` e apontar `CDN_LOCAL` (o passo a
  passo está no cabeçalho de `scripts/conferir-contraste.mjs`).
- Dado de exemplo é sempre fictício: nome, CPF/CNPJ, telefone, e-mail, endereço e número de
  contrato em fixture, exemplo de campo ou schema de sandbox são inventados.
