/* =====================================================================
   Base de conhecimento do protótipo

   O chat responde a partir daqui, no próprio navegador, sem rede e sem
   chave de API. O conteúdo é sobre **as ferramentas deste repositório** —
   é o que um protótipo tem para explicar.

   Antes havia aqui uma base de operação de um produto específico, com
   procedimento interno e nome de cliente; saiu junto com o resto do
   material de empresa quando o projeto virou protótipo de estudos.

   Formato de cada entrada (o chat lê estes campos):
     id · titulo · produto · categoria · palavrasChave[] · perguntaExemplo
     caminhoTela · resumo · passos[] · checklist[] · linkManual
   ===================================================================== */

export const KNOWLEDGE_BASE = [
  {
    id: "cnab-400-validar",
    titulo: "Validar um arquivo CNAB 400",
    produto: "Ferramentas",
    categoria: "Arquivo bancário",
    palavrasChave: ["cnab", "400", "remessa", "retorno", "banco", "boleto", "validar", "rem", "ret"],
    perguntaExemplo: "Como eu confiro se o arquivo de retorno do banco está correto?",
    caminhoTela: "Ferramentas › Validar arquivos › Arquivo bancário (CNAB 400)",
    resumo:
      "Lê arquivos de 400 posições (remessa e retorno) de vários bancos, campo a campo, " +
      "e aponta posição inválida, ocorrência desconhecida e trailer que não fecha. " +
      "O processamento é 100% no navegador — o arquivo não sai da máquina.",
    passos: [
      "Escolha o banco (o layout muda de um para outro).",
      "Solte o arquivo .REM ou .RET na área de leitura.",
      "Confira o resumo: header, quantidade de títulos e total do trailer.",
      "Abra um título para ver cada campo com a posição que o manual define.",
      "Para corrigir e regerar, use 'Editar e gerar novo arquivo'."
    ],
    checklist: [
      "Arquivo truncado é detectado pela conferência do trailer",
      "Posição do manual é 1-indexada e inclusiva",
      "Campo sem confirmação em fonte real aparece marcado"
    ],
    linkManual: "/tools/cobranca/cnab400/cnab400.html"
  },
  {
    id: "cnab-240-estrutura",
    titulo: "Validar e gerar um arquivo CNAB 240",
    produto: "Ferramentas",
    categoria: "Arquivo bancário",
    palavrasChave: ["cnab", "240", "febraban", "lote", "segmento", "trailer", "header", "remessa", "retorno"],
    perguntaExemplo: "Como eu confiro se um arquivo CNAB 240 está bem formado?",
    caminhoTela: "Ferramentas › Validar arquivos › Arquivo bancário (CNAB 240)",
    resumo:
      "Confere a estrutura de um arquivo de 240 posições (tamanho das linhas, lotes, detalhes e totais dos " +
      "trailers) em qualquer banco e, com o layout do Santander (cobrança) ou do Inter (pagamentos), os campos de cada segmento. " +
      "Também gera um arquivo de teste. O processamento é 100% no navegador.",
    passos: [
      "Escolha o layout (ou deixe 'Qualquer banco') e a direção.",
      "Cole o conteúdo ou envie o arquivo .REM/.RET/.TXT e clique em 'Conferir estrutura'.",
      "Leia os erros (certos) e os avisos (prováveis), cada um com a linha.",
      "Para entender o que cada tipo de registro significa, abra a página de referência dos padrões CNAB."
    ],
    checklist: [
      "Toda linha tem 240 caracteres",
      "Primeira linha é o Header de arquivo e a última é o Trailer de arquivo",
      "Cada lote tem Header, detalhes e Trailer, com o mesmo número de lote",
      "Os totais do Trailer de arquivo (lotes e registros) fecham"
    ],
    linkManual: "/tools/cobranca/cnab240/cnab240.html"
  },
  {
    id: "csv-validar",
    titulo: "Conferir um arquivo CSV antes de importar",
    produto: "Ferramentas",
    categoria: "Dados",
    palavrasChave: ["csv", "validar", "delimitador", "cabecalho", "coluna", "importacao", "planilha"],
    perguntaExemplo: "Por que a importação do meu CSV falha?",
    caminhoTela: "Ferramentas › Validar arquivos › Validador de CSV",
    resumo:
      "Separa dois assuntos que costumam ser confundidos: se o arquivo está bem formado " +
      "(RFC 4180 — aspas, delimitador e quebra de linha dentro do campo) e se o conteúdo " +
      "está certo (tipo por coluna, obrigatório, único, tamanho, lista de valores).",
    passos: [
      "Solte o .csv na área de leitura.",
      "Veja primeiro os erros de estrutura — linha com número de colunas diferente do cabeçalho é o mais comum.",
      "Depois ajuste as regras de conteúdo por coluna e rode de novo.",
      "A grade mostra as primeiras linhas; a validação roda em todas."
    ],
    checklist: [
      "Campo vazio não é testado pelo tipo — quem cobra vazio é a regra de obrigatório",
      "Endereço com ponto e vírgula dentro de aspas é válido e não quebra o arquivo"
    ],
    linkManual: "/tools/dados/csv-validator/csv-validator.html"
  },
  {
    id: "layout-arquivo",
    titulo: "Documentar o layout de um arquivo e validar o arquivo do cliente",
    produto: "Ferramentas",
    categoria: "Dados",
    palavrasChave: ["layout", "posicional", "csv", "campos", "posicao", "sp_help", "excel", "planilha", "carga", "arquivo"],
    perguntaExemplo: "Como documento o layout de um arquivo posicional e confiro o arquivo que o cliente mandou?",
    caminhoTela: "Ferramentas › Validar arquivos › Layout de arquivo (posicional e CSV)",
    resumo:
      "Monta o layout como na planilha de documentação — regras, tabela de campos e rodapé — e confere o arquivo " +
      "do cliente linha a linha. As posições se calculam sozinhas (você digita só o tamanho), os campos podem vir " +
      "de um sp_help do SQL Server e o resultado sai em Excel. Tudo roda no navegador: o arquivo não é enviado.",
    passos: [
      "Em Projeto e regras, descreva o arquivo (tipo, nome, ordem de processamento, relacionamentos).",
      "Em Layouts e campos, adicione os campos ou importe de um sp_help; cole uma linha de exemplo para ver o valor de cada campo.",
      "Em Validar arquivo, escolha o layout, solte o arquivo (ISO-8859-1 ou UTF-8) e veja o resumo e o detalhe dos problemas.",
      "Em Exportar, baixe o Excel do projeto, o arquivo-modelo ou o relatório de erros."
    ],
    checklist: [
      "A soma dos tamanhos tem de fechar o Tamanho do registro (layout fixo)",
      "Notação científica (2,87E+13) e CPF/CEP sem zero à esquerda indicam que o arquivo passou pelo Excel",
      "Campo chave vazio é erro; filler não é conferido"
    ],
    linkManual: "/tools/dados/layout-arquivos/layout-arquivos.html"
  },
  {
    id: "base64-pdf",
    titulo: "Transformar Base64 em PDF",
    produto: "Ferramentas",
    categoria: "Dados",
    palavrasChave: ["base64", "pdf", "boleto", "decodificar", "json", "data uri"],
    perguntaExemplo: "Recebi um Base64 na resposta da API; como vejo o PDF?",
    caminhoTela: "Ferramentas › Converter e decodificar › Base64 para PDF",
    resumo:
      "Cola-se o Base64 (puro ou dentro de um JSON) e o PDF é montado e aberto no navegador. " +
      "O conteúdo é reconhecido pelos bytes mágicos %PDF, então não importa onde ele esteja no JSON.",
    passos: [
      "Cole o texto completo, inclusive o JSON inteiro se for o caso.",
      "O conteúdo é detectado e decodificado automaticamente.",
      "Visualize ou baixe o arquivo."
    ],
    checklist: ["Nada é enviado para servidor — a decodificação é local"],
    linkManual: "/tools/dados/base64-pdf/base64-pdf.html"
  },
  {
    id: "editor-web",
    titulo: "Testar HTML, CSS e JavaScript com preview ao vivo",
    produto: "Aprender",
    categoria: "Front-end",
    palavrasChave: ["editor", "html", "css", "javascript", "preview", "sandbox", "try it yourself"],
    perguntaExemplo: "Tem onde eu testar um trecho de HTML rapidinho?",
    caminhoTela: "Ferramentas › Código e SQL › Editor HTML, CSS e JS",
    resumo:
      "Três abas (HTML, CSS, JS) viram um documento só, renderizado ao vivo. O código roda " +
      "isolado em origem opaca: executa de verdade, mas não alcança o armazenamento nem a página do site.",
    passos: [
      "Escreva nas três abas ou comece por um exemplo pronto.",
      "O preview atualiza enquanto você digita.",
      "O console do seu código aparece abaixo do preview.",
      "Baixe o .html quando quiser levar embora."
    ],
    checklist: ["O rascunho fica salvo no navegador", "O arquivo baixado sai sem o código de instrumentação"],
    linkManual: "/tools/dados/editor-web/editor-web.html"
  },
  {
    id: "soap",
    titulo: "Estudar SOAP: montar a requisição, enviar a um serviço simulado e ler a resposta",
    produto: "Ferramentas",
    categoria: "Integração",
    palavrasChave: ["soap", "wsdl", "asmx", "envelope", "fault", "soapaction", "xml", "web service", "namespace"],
    perguntaExemplo: "Como monto uma chamada SOAP e entendo o Fault que o serviço devolveu?",
    caminhoTela: "Ferramentas › Código e SQL › Mensagens SOAP (montar, enviar e ler)",
    resumo:
      "Monta o envelope e a requisição HTTP de uma chamada SOAP (1.1 e 1.2), envia a um serviço simulado dentro da " +
      "página e lê a resposta, inclusive o Fault, com a explicação do código. O serviço é fictício e nenhuma rede é " +
      "usada: nada sai do navegador.",
    passos: [
      "Preencha operação, namespace e parâmetros (ou carregue o exemplo) e escolha a versão do SOAP.",
      "Confira a requisição HTTP e o envelope gerados; marque \"Editar o XML à mão\" para provocar erros.",
      "Clique em Enviar ao serviço simulado: a resposta aparece na seção Ler uma resposta.",
      "Para estudar outro envelope, cole o XML na seção Ler e veja versão, Fault, tabela de registros e XML organizado."
    ],
    checklist: [
      "Decimal do XSD usa ponto (150.00), e data é AAAA-MM-DD",
      "No SOAP 1.1 a operação vai no cabeçalho SOAPAction; no 1.2, no parâmetro action do Content-Type",
      "HTTP 500 com Fault não é falha de rede: o motivo está no XML"
    ],
    linkManual: "/tools/dados/soap/soap.html"
  },
  {
    id: "api-privada",
    titulo: "Validar e consultar dados pela API do projeto",
    produto: "Ferramentas",
    categoria: "API",
    palavrasChave: ["api", "backend", "validar", "consultar", "cep", "cnpj", "cpf", "celular", "postman", "curl"],
    perguntaExemplo: "O site tem API? Dá para consultar um CEP?",
    caminhoTela: "Ferramentas › Código e SQL › Validar e consultar pela API",
    resumo:
      "A única tela que conversa com um servidor: a Arriba API valida CPF, CNPJ (inclusive o " +
      "alfanumérico), e-mail, celular, CSV e JSON, e consulta CEP, CNPJ e bancos em APIs públicas. " +
      "É área restrita — a API é privada e a chave não fica no código do site.",
    passos: [
      "Entre com usuário e senha, ou com a chave de API (fica só na memória da aba).",
      "Escolha o que validar ou consultar e preencha — ou use o exemplo fictício.",
      "Veja a resposta explicada, o JSON completo e o comando curl equivalente."
    ],
    checklist: ["Sem acesso, a tela só mostra como funciona", "Documento validado vai no corpo, não na URL"],
    linkManual: "/tools/dados/api-privada/api-privada.html"
  },
  {
    id: "sql-praticar",
    titulo: "Praticar SQL sem banco de dados",
    produto: "Aprender",
    categoria: "SQL",
    palavrasChave: ["sql", "treinamento", "playground", "select", "join", "simulador", "consulta"],
    perguntaExemplo: "Onde eu treino consulta SQL?",
    caminhoTela: "Aprender › Trilhas › Curso de SQL / SQL Playground",
    resumo:
      "A trilha traz lições com teoria, exemplo e exercício corrigido na hora; o playground é " +
      "livre, com navegador de schema, histórico e consultas salvas. Tudo roda no navegador, " +
      "sobre um conjunto de dados inventado.",
    passos: [
      "Comece pela trilha se quiser sequência; vá ao playground se quiser explorar.",
      "Use o navegador de schema para ver tabelas, chaves e relacionamentos.",
      "Salve as consultas que quiser reaproveitar.",
      "Exporte o resultado em CSV quando precisar."
    ],
    checklist: ["Nenhuma conexão com banco real", "Os dados são fictícios"],
    linkManual: "/tools/cobranca/sql-playground/sql-playground.html"
  },
  {
    id: "massa-dados",
    titulo: "Gerar massa de dados fictícia",
    produto: "Ferramentas",
    categoria: "Dados",
    palavrasChave: ["massa", "dados", "ficticio", "cpf", "rg", "cnpj", "teste", "gerador", "fake"],
    perguntaExemplo: "Preciso de CPFs válidos para testar uma importação.",
    caminhoTela: "Ferramentas › Gerar dados de teste › Gerador de dados fictícios",
    resumo:
      "Gera nome, CPF, RG e CNPJ com dígito válido, telefone, CEP, endereço e e-mail brasileiros " +
      "inventados, prontos para exportar em CSV — para testar sem usar dado de pessoa real.",
    passos: [
      "Escolha o que gerar (nome, CPF, RG, CNPJ, endereço, pessoa completa...) e a quantidade.",
      "O resultado aparece na hora; \"Copiar\" leva só os dados, sem a linha de título.",
      "Para muitos registros, baixe o CSV e use no validador para fechar o ciclo."
    ],
    checklist: ["Os documentos passam na validação de dígito, mas não pertencem a ninguém"],
    linkManual: "/tools/cobranca/massa-dados/massa-dados.html"
  },
  {
    id: "meu-dispositivo",
    titulo: "Descobrir meu IP, navegador e sistema",
    produto: "Ferramentas",
    categoria: "Rede",
    palavrasChave: ["ip", "navegador", "sistema", "versao", "dispositivo", "suporte", "chamado"],
    perguntaExemplo: "O suporte pediu meu IP e a versão do navegador. Onde vejo isso?",
    caminhoTela: "Ferramentas › Rede e diagnóstico › Meu IP, navegador e sistema",
    resumo:
      "Mostra o endereço IP público, o navegador, o sistema operacional, a tela e o fuso horário, " +
      "e junta tudo num texto para colar no chamado.",
    passos: [
      "Abra a tela: ela já preenche tudo sozinha.",
      "Clique em \"Copiar tudo para o suporte\" e cole no chamado."
    ],
    checklist: [
      "O IP vem de um serviço público, porque uma página não enxerga o próprio IP",
      "Windows 10 e 11 se apresentam igual em muitos navegadores: quando não dá para saber, a tela diz isso"
    ],
    linkManual: "/tools/rede/meu-dispositivo/meu-dispositivo.html"
  },
  {
    id: "dns-dominio",
    titulo: "Conferir DNS e e-mail de um domínio",
    produto: "Ferramentas",
    categoria: "Rede",
    palavrasChave: ["dns", "dominio", "cname", "spf", "dkim", "dmarc", "propagacao", "email"],
    perguntaExemplo: "Cadastrei os registros que o provedor pediu. Já estão no ar?",
    caminhoTela: "Ferramentas › Rede e diagnóstico › Conferir DNS e e-mail de um domínio",
    resumo:
      "Consulta o DNS pelo navegador e diz se cada registro esperado está publicado, diferente ou " +
      "faltando; analisa SPF, DKIM e DMARC e explica o que cada um faz.",
    passos: [
      "Cole os registros que o provedor mandou cadastrar e clique em Conferir.",
      "Para o e-mail, use a aba do domínio: ela lê SPF, DKIM e DMARC e aponta o que está errado.",
      "Registro recém-criado pode levar horas para aparecer — a tela diz isso quando não acha."
    ],
    checklist: [
      "A consulta sai do navegador para um resolvedor público; o projeto não tem servidor no meio",
      "Dois erros comuns de cadastro são detectados: domínio repetido no nome e CNAME criado como TXT"
    ],
    linkManual: "/tools/rede/dns/dns.html"
  }
];

/** Atalhos mostrados quando a conversa começa. */
export const QUICK_TOPICS = [
  { id: "cnab-400-validar", rotulo: "Validar arquivo CNAB", resumo: "Remessa e retorno, campo a campo" },
  { id: "csv-validar", rotulo: "Conferir um CSV", resumo: "Estrutura e conteúdo, separados" },
  { id: "sql-praticar", rotulo: "Praticar SQL", resumo: "Trilha e playground no navegador" },
  { id: "editor-web", rotulo: "Testar HTML/CSS/JS", resumo: "Preview ao vivo, isolado" }
];
