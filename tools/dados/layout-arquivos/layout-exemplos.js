/* Projeto de exemplo do "Layout de arquivo" e os arquivos de teste dele.
 *
 * TUDO AQUI É FICTÍCIO (nome, CPF/CNPJ, e-mail, endereço, parceiro): são dados inventados, com CPF/CNPJ de dígito
 * correto só para os testes terem o que conferir. O exemplo traz dois layouts — um posicional e um CSV montado a
 * partir de um `sp_help` — e, para cada um, um arquivo com defeitos plantados (a lista está em DEFEITOS_*).
 */
import { calcularPosicoes, colunasParaCampos, importarSpHelp, novoCampo, novoFiller, novoLayout, novoProjeto, tamanhoEsperadoDoRegistro } from "./layout-logica.js";

/** Saída (fictícia) de `sp_help STG.TMP_LAYOUT_EXEMPLO`, separada por TAB como sai da grade do SSMS. */
export const SP_HELP_EXEMPLO = [
  "Name\tOwner\tType\tCreated_datetime",
  "TMP_LAYOUT_EXEMPLO\tSTG\tuser table\t2026-01-10 10:00:00.000",
  "",
  "Column_name\tType\tComputed\tLength\tPrec\tScale\tNullable\tTrimTrailingBlanks\tFixedLenNullInSource\tCollation",
  "RowId\tint\tno\t4\t10   \t0    \tno\t(n/a)\t(n/a)\tNULL",
  "Id_Lote\tint\tno\t4\t10   \t0    \tno\t(n/a)\t(n/a)\tNULL",
  "Nome_Arquivo\tvarchar\tno\t100\t     \t     \tyes\tno\tyes\tLatin1_General_CI_AS",
  "Processar\tbit\tno\t1\t     \t     \tno\t(n/a)\t(n/a)\tNULL",
  "CodigoOperacao\tvarchar\tno\t20\t     \t     \tno\tno\tno\tLatin1_General_CI_AS",
  "CPF_CNPJ\tvarchar\tno\t14\t     \t     \tno\tno\tno\tLatin1_General_CI_AS",
  "NomeCliente\tvarchar\tno\t60\t     \t     \tyes\tno\tyes\tLatin1_General_CI_AS",
  "DataVencimento\tdate\tno\t3\t10   \t0    \tyes\t(n/a)\t(n/a)\tNULL",
  "ValorParcela\tdecimal\tno\t9\t14   \t2    \tyes\t(n/a)\t(n/a)\tNULL",
  "UF\tchar\tno\t2\t     \t     \tyes\tno\tyes\tLatin1_General_CI_AS",
  "CEP\tvarchar\tno\t8\t     \t     \tyes\tno\tyes\tLatin1_General_CI_AS",
  "Email\tvarchar\tno\t80\t     \t     \tyes\tno\tyes\tLatin1_General_CI_AS",
  "Telefone\tvarchar\tno\t15\t     \t     \tyes\tno\tyes\tLatin1_General_CI_AS",
  "",
  "Identity\tSeed\tIncrement\tNot For Replication",
  "RowId\t1\t1\t0"
].join("\r\n");

/** Layout posicional "Carga Cobrança Operação" (277 posições). */
function layoutPosicional() {
  const campos = [
    novoCampo({ nome: "NomeParceiro", tipo: "A", tamanho: 80, descricao: "Nome do parceiro de cobrança" }),
    novoCampo({ nome: "DataDistribuicao", tipo: "A", tamanho: 10, descricao: "Data em que a operação foi distribuída", exemploFormato: "YYYY-MM-DD" }),
    novoCampo({ nome: "NomeCliente", tipo: "A", tamanho: 50, descricao: "Nome do devedor" }),
    novoCampo({ nome: "CodigoCPFCNPJ", tipo: "A", tamanho: 14, descricao: "CPF ou CNPJ, só dígitos", exemploFormato: "00000000000000", chave: true }),
    novoCampo({ nome: "CodigoOperacao", tipo: "A", tamanho: 20, descricao: "Identificador da operação", chave: true }),
    novoCampo({ nome: "NumeroParcela", tipo: "N", tamanho: 3, decimal: 0, descricao: "Número da parcela", exemploFormato: "000" }),
    novoCampo({ nome: "DataVencimento", tipo: "D", tamanho: 10, descricao: "Vencimento da parcela", exemploFormato: "YYYY-MM-DD" }),
    novoCampo({ nome: "ValorParcela", tipo: "N", tamanho: 15, decimal: 2, descricao: "Valor da parcela", exemploFormato: "000000000000,00" }),
    novoCampo({ nome: "CEP", tipo: "A", tamanho: 8, descricao: "CEP do devedor", exemploFormato: "00000000" }),
    novoCampo({ nome: "UF", tipo: "A", tamanho: 2, descricao: "UF do devedor" }),
    novoCampo({ nome: "Email", tipo: "A", tamanho: 60, descricao: "E-mail do devedor" }),
    novoFiller(5)
  ];
  const layout = novoLayout({
    id: "exemplo-posicional",
    nome: "Carga Cobrança Operação",
    formato: "fixo",
    campos,
    rodape: {
      sistema: "SIS", nomeSistema: "SISTEMA DE EXEMPLO", cliente: "CLIENTE EXEMPLO",
      arquivoNome: "Carga de operações", arquivoCodigo: "OPE", nomeArquivo: "OPERACAO_[DDMMAAAA].txt", tamanhoRegistro: 277
    }
  });
  layout.linhaExemplo = montarLinhaPosicional(layout, VALIDA_POSICIONAL);
  return layout;
}

/** Layout CSV montado a partir do `sp_help` de exemplo, sem as colunas de controle. */
function layoutCsv() {
  const { colunas } = importarSpHelp(SP_HELP_EXEMPLO);
  const campos = colunasParaCampos(colunas.filter((c) => !c.controle), "COB.PARCELA");
  for (const c of campos) {
    if (c.nome === "CodigoOperacao" || c.nome === "CPF_CNPJ") c.chave = true;
    if (c.nome === "CEP") c.exemploFormato = "00000000";
    if (c.nome === "ValorParcela") c.exemploFormato = "000000000000,00";
  }
  const layout = novoLayout({
    id: "exemplo-csv",
    nome: "Carga de títulos (CSV)",
    formato: "delimitado",
    separador: ";",
    campos,
    rodape: {
      sistema: "SIS", nomeSistema: "SISTEMA DE EXEMPLO", cliente: "CLIENTE EXEMPLO",
      arquivoNome: "Carga de títulos", arquivoCodigo: "TIT", nomeArquivo: "TITULOS_[DDMMAAAA].csv", tamanhoRegistro: null
    }
  });
  layout.linhaExemplo = LINHA_CSV_VALIDA;
  return layout;
}

export function projetoExemplo() {
  return novoProjeto({
    id: "exemplo",
    nome: "Exemplo — Carga de cobrança",
    rotuloDestino: "Destino",
    regras: {
      tipoArquivo: "Posicional (.txt, tamanho fixo) para operações; CSV delimitado por \";\" para títulos (ISO-8859-1, decimal com vírgula).",
      padraoNome: "OPERACAO_[DDMMAAAA].txt e TITULOS_[DDMMAAAA].csv",
      selecaoDados: "Operações com parcelas em aberto na data da geração.",
      regraRemessa: "Incremental: só operações novas ou alteradas desde a última remessa. Batimento diário pelo código da operação.",
      ordemProcessamento: "1º Operações (OPERACAO), 2º Títulos (TITULOS).",
      relacionamentos: "Operações => Títulos por CodigoOperacao.",
      headerTrailer: "O arquivo posicional não tem header nem trailer. O CSV tem cabeçalho na primeira linha."
    },
    layouts: [layoutPosicional(), layoutCsv()]
  });
}

/* ===================================================================== */
/* Arquivos de teste                                                     */
/* ===================================================================== */

const VALIDA_POSICIONAL = {
  NomeParceiro: "PARCEIRO EXEMPLO COBRANCAS LTDA",
  DataDistribuicao: "2026-03-02",
  NomeCliente: "MARIA APARECIDA DOS SANTOS",
  CodigoCPFCNPJ: "01234567890".padStart(14, "0"), // CPF de 11 dígitos num campo de 14 (zeros à esquerda)
  CodigoOperacao: "OP2026000001",
  NumeroParcela: "001",
  DataVencimento: "2026-04-10",
  ValorParcela: "000000012345,67",
  CEP: "01310100",
  UF: "SP",
  Email: "maria.exemplo@exemplo.com.br"
};

const LINHA_CSV_VALIDA = "OP2026000001;01234567890;MARIA APARECIDA DOS SANTOS;2026-04-10;000000012345,67;SP;01310100;maria.exemplo@exemplo.com.br;11999990000";

/**
 * Monta uma linha posicional a partir de valores já formatados: cada um é cortado/completado com brancos até o
 * tamanho do campo. (Quem chama formata os números; aqui um valor errado de propósito não é "consertado".)
 */
export function montarLinhaPosicional(layout, valores) {
  return layout.campos.map((c) => String(valores[c.nome] ?? "").slice(0, c.tamanho).padEnd(c.tamanho, " ")).join("");
}

/** O que cada linha do arquivo posicional de exemplo tem de errado (para o guia de teste). */
export const DEFEITOS_POSICIONAL = [
  [3, "ValorParcela em notação científica (2,87E+13)"],
  [4, "DataVencimento 2026-02-30 (dia que não existe)"],
  [5, "CEP com 7 dígitos (zero à esquerda perdido) e UF inexistente"],
  [6, "Linha 3 posições mais curta que o Tamanho do registro"],
  [7, "CodigoOperacao vazio (campo chave)"],
  [8, "NumeroParcela não numérico e ValorParcela com 1 casa decimal"],
  [9, "E-mail sem @"]
];

export function arquivoPosicionalExemplo(layout = layoutPosicional()) {
  const v = (extra = {}) => montarLinhaPosicional(layout, { ...VALIDA_POSICIONAL, ...extra });
  const linhas = [
    v(),
    v({ NomeCliente: "COMERCIO EXEMPLO LTDA", CodigoCPFCNPJ: "11222333000181", CodigoOperacao: "OP2026000002", ValorParcela: "000000098765,00" }),
    v({ CodigoOperacao: "OP2026000003", ValorParcela: "2,87E+13" }),
    v({ CodigoOperacao: "OP2026000004", DataVencimento: "2026-02-30" }),
    v({ CodigoOperacao: "OP2026000005", CEP: "1310100", UF: "XX" }),
    v({ CodigoOperacao: "OP2026000006" }).slice(0, -3),
    v({ CodigoOperacao: "" }),
    v({ CodigoOperacao: "OP2026000008", NumeroParcela: "ABC", ValorParcela: "000000000123,4" }),
    v({ CodigoOperacao: "OP2026000009", Email: "maria.exemplo" })
  ];
  return linhas.join("\r\n") + "\r\n";
}

export const DEFEITOS_CSV = [
  [4, "CPF_CNPJ com 10 dígitos (zero à esquerda perdido)"],
  [5, "ValorParcela com separador de milhar (1.234,56)"],
  [6, "Uma coluna a mais"],
  [7, "DataVencimento 31/04/2026 fora do formato e inexistente"],
  [8, "UF ZZ e CEP com notação científica"],
  [9, "CPF_CNPJ em notação científica (1,12223E+13)"]
];

export function arquivoCsvExemplo(layout = layoutCsv()) {
  const cab = layout.campos.map((c) => c.nome).join(";");
  const linhas = [
    cab,
    LINHA_CSV_VALIDA,
    "OP2026000002;11222333000181;COMERCIO EXEMPLO LTDA;2026-05-10;000000098765,00;RJ;20040020;contato@exemplo.com.br;2133330000",
    "OP2026000003;1234567890;JOSE DA SILVA EXEMPLO;2026-05-10;000000001000,00;MG;30130010;jose.exemplo@exemplo.com.br;31988880000",
    "OP2026000004;98765432100;ANA PEREIRA EXEMPLO;2026-05-10;1.234,56;BA;40020000;ana.exemplo@exemplo.com.br;71977770000",
    "OP2026000005;98765432100;ANA PEREIRA EXEMPLO;2026-05-10;000000001234,56;BA;40020000;ana.exemplo@exemplo.com.br;71977770000;EXTRA",
    "OP2026000006;05299822421;PEDRO LIMA EXEMPLO;31/04/2026;000000000500,00;PR;80010000;pedro.exemplo@exemplo.com.br;41966660000",
    "OP2026000007;05299822421;PEDRO LIMA EXEMPLO;2026-05-10;000000000500,00;ZZ;1,31E+07;pedro.exemplo@exemplo.com.br;41966660000",
    "OP2026000008;1,12223E+13;EMPRESA EXEMPLO SA;2026-05-10;000000020000,00;SC;88010000;financeiro@exemplo.com.br;4833330000"
  ];
  return linhas.join("\r\n") + "\r\n";
}

/** Arquivos de teste por id de layout do exemplo: [texto, defeitos, opções de leitura sugeridas]. */
export function arquivoDeExemplo(layout) {
  if (layout.id === "exemplo-posicional") return { texto: arquivoPosicionalExemplo(layout), defeitos: DEFEITOS_POSICIONAL, temCabecalho: false };
  if (layout.id === "exemplo-csv") return { texto: arquivoCsvExemplo(layout), defeitos: DEFEITOS_CSV, temCabecalho: true };
  return null;
}

/** Só para o teste: quantas posições o layout posicional de exemplo ocupa. */
export function tamanhoDoExemploPosicional() {
  const l = layoutPosicional();
  const p = calcularPosicoes(l.campos);
  return { soma: p[p.length - 1].final, esperado: tamanhoEsperadoDoRegistro(l) };
}
