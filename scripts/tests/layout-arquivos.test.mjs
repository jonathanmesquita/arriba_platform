/* Layout de arquivo (posicional e CSV) — lógica sem DOM (tools/dados/layout-arquivos/layout-logica.js).
   Cobre: posições, "Valor (exemplo)", importação de sp_help, datas, cada regra de campo, decodificação, validação do
   arquivo inteiro (inclusive o volume), planilha .xlsx, modelos, relatório e o .json do projeto. Os dados são fictícios. */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as L from "../../tools/dados/layout-arquivos/layout-logica.js";
import { SP_HELP_EXEMPLO, arquivoCsvExemplo, arquivoPosicionalExemplo, projetoExemplo, tamanhoDoExemploPosicional } from "../../tools/dados/layout-arquivos/layout-exemplos.js";

const campo = (nome, tamanho, extra = {}) => L.novoCampo({ nome, tamanho, ...extra });
const so = (achados) => achados.map((a) => a.codigo);

/* ------------------------------ posições ------------------------------ */

test("posição inicial = final do anterior + 1; final = inicial + tamanho - 1", () => {
  const campos = [campo("A", 10), campo("B", 3), campo("C", 15)];
  assert.deepEqual(L.calcularPosicoes(campos), [{ inicial: 1, final: 10 }, { inicial: 11, final: 13 }, { inicial: 14, final: 28 }]);
});

test("tamanho 0 ou inválido não ocupa posição", () => {
  const p = L.calcularPosicoes([campo("A", 5), campo("B", 0), campo("C", "x"), campo("D", 2)]);
  assert.deepEqual(p, [{ inicial: 1, final: 5 }, { inicial: null, final: null }, { inicial: null, final: null }, { inicial: 6, final: 7 }]);
});

test("aviso de soma dos tamanhos × Tamanho do registro (só no fixo)", () => {
  const l = L.novoLayout({ campos: [campo("A", 10), campo("B", 5)], rodape: { ...L.novoRodape(), tamanhoRegistro: 20 } });
  assert.match(L.avisoTamanhoRegistro(l), /\(15\).*\(20\)/);
  l.rodape.tamanhoRegistro = 15;
  assert.equal(L.avisoTamanhoRegistro(l), null);
  l.rodape.tamanhoRegistro = null;
  assert.match(L.avisoTamanhoRegistro(l), /em branco/);
  assert.equal(L.avisoTamanhoRegistro({ ...l, formato: "delimitado" }), null);
});

test("o exemplo posicional fecha em 277 posições", () => {
  assert.deepEqual(tamanhoDoExemploPosicional(), { soma: 277, esperado: 277 });
});

/* ------------------------- "Valor (exemplo)" ------------------------- */

test("posicional: o valor de cada campo é o MID da linha colada", () => {
  const l = L.novoLayout({ campos: [campo("A", 4), campo("B", 3), campo("C", 5)], linhaExemplo: "ABCD123XYZ" });
  assert.deepEqual(L.extrairValores(l, l.linhaExemplo), ["ABCD", "123", "XYZ"]); // C chega só até a posição 10
});

test("posicional: linha curta devolve null para o campo que não existe", () => {
  const l = L.novoLayout({ campos: [campo("A", 4), campo("B", 4)] });
  assert.deepEqual(L.extrairValores(l, "ABCDEF"), ["ABCD", "EF"]);
  assert.deepEqual(L.extrairValores(l, "AB"), ["AB", null]);
  assert.deepEqual(L.extrairValores(l, ""), [null, null]);
});

test("CSV: o valor é o campo de mesmo Index, com aspas e delimitador dentro do campo", () => {
  const l = L.novoLayout({ formato: "delimitado", separador: ";", campos: [campo("A", 9), campo("B", 9), campo("C", 9)] });
  assert.deepEqual(L.extrairValores(l, 'x;"Rua A; 10";z'), ["x", "Rua A; 10", "z"]);
  assert.deepEqual(L.extrairValores(l, "x;y"), ["x", "y", null]);
});

/* ------------------------------ sp_help ------------------------------ */

test("sp_help (TAB): acha o bloco das colunas e ignora o resto", () => {
  const { colunas, avisos } = L.importarSpHelp(SP_HELP_EXEMPLO);
  assert.deepEqual(avisos, []);
  assert.deepEqual(colunas.map((c) => c.nome), ["RowId", "Id_Lote", "Nome_Arquivo", "Processar", "CodigoOperacao", "CPF_CNPJ", "NomeCliente", "DataVencimento", "ValorParcela", "UF", "CEP", "Email", "Telefone"]);
});

test("sp_help: colunas de controle saem desmarcadas (RowId, Id*, Processar, Nome_Arquivo) e as de negócio, não", () => {
  const { colunas } = L.importarSpHelp(SP_HELP_EXEMPLO);
  const controle = colunas.filter((c) => c.controle).map((c) => c.nome);
  assert.deepEqual(controle, ["RowId", "Id_Lote", "Nome_Arquivo", "Processar"]);
  for (const n of ["IdCliente", "Id", "ID_LOTE", "rowid", "NOME_ARQUIVO"]) assert.equal(L.ehColunaDeControle(n), true, n);
  for (const n of ["Idade", "NomeCliente", "CodigoOperacao"]) assert.equal(L.ehColunaDeControle(n), false, n);
});

test("sp_help: varchar → A com Length; int/bigint → N; decimal → N com Scale", () => {
  const m = L.mapearTipoSql;
  assert.deepEqual({ ...m("varchar", 20, null, null), aviso: undefined }, { tipo: "A", tamanho: 20, decimal: null, exemploFormato: "", aviso: undefined });
  assert.deepEqual([m("int", 4, 10, 0).tipo, m("int", 4, 10, 0).tamanho, m("int", 4, 10, 0).decimal], ["N", 10, 0]);
  assert.equal(m("bigint", 8, 19, 0).tamanho, 19);
  const d = m("decimal", 9, 14, 2);
  assert.deepEqual([d.tipo, d.tamanho, d.decimal], ["N", 15, 2]); // 14 dígitos + a vírgula = "000000000000,00"
  assert.equal(m("decimal", 5, 9, 0).tamanho, 9); // sem casas, sem vírgula
});

test("sp_help: nvarchar divide os bytes por 2; varchar(max) avisa; tipos de data viram D", () => {
  assert.equal(L.mapearTipoSql("nvarchar", 100, null, null).tamanho, 50);
  const mx = L.mapearTipoSql("varchar", -1, null, null);
  assert.equal(mx.tamanho, 255);
  assert.match(mx.aviso[0], /max/);
  assert.deepEqual([L.mapearTipoSql("date", 3, 10, 0).tipo, L.mapearTipoSql("date", 3, 10, 0).exemploFormato], ["D", "YYYY-MM-DD"]);
  assert.equal(L.mapearTipoSql("datetime", 8, 23, 3).exemploFormato, "YYYY-MM-DD HH:MM:SS");
  assert.equal(L.mapearTipoSql("xml", -1, null, null).aviso.length > 0, true);
});

test("sp_help em modo texto (colunas alinhadas): Prec e Scale vazios não deslocam as colunas", () => {
  const cab = "Column_name      Type       Computed  Length  Prec   Scale  Nullable";
  const linha = (a, b, c, d, e, f, g) => a.padEnd(17) + b.padEnd(11) + c.padEnd(10) + d.padEnd(8) + e.padEnd(7) + f.padEnd(7) + g;
  const texto = [cab, "-".repeat(10) + "  " + "-".repeat(4), linha("Nome", "varchar", "no", "60", "", "", "yes"), linha("Valor", "decimal", "no", "9", "14", "2", "yes"), "", "Identity  Seed"].join("\n");
  const { colunas } = L.importarSpHelp(texto);
  assert.deepEqual(colunas.map((c) => [c.nome, c.campo.tipo, c.campo.tamanho, c.campo.decimal]), [["Nome", "A", 60, null], ["Valor", "N", 15, 2]]);
});

test("sp_help sem o cabeçalho Column_name devolve aviso claro", () => {
  const r = L.importarSpHelp("qualquer coisa\noutra linha");
  assert.equal(r.colunas.length, 0);
  assert.match(r.avisos[0], /Column_name/);
});

test("colunasParaCampos: Destino vira TABELA > Coluna só se a tabela foi informada", () => {
  const { colunas } = L.importarSpHelp(SP_HELP_EXEMPLO);
  const sem = L.colunasParaCampos(colunas.slice(4, 5));
  const com = L.colunasParaCampos(colunas.slice(4, 5), "COB.PARCELA");
  assert.equal(sem[0].destino, "");
  assert.equal(com[0].destino, "COB.PARCELA > CodigoOperacao");
});

/* ------------------------------- datas ------------------------------- */

test("datas: formatos do modelo e calendário (bissexto, mês de 30 dias)", () => {
  const ok = [["2026-04-10", "YYYY-MM-DD"], ["20260410", "AAAAMMDD"], ["10042026", "DDMMAAAA"], ["10/04/2026", "DD/MM/YYYY"],
    ["2024-02-29", "YYYY-MM-DD"], ["2026-04-10 23:59:59", "YYYY-MM-DD HH:MM:SS"], ["10/04/2026 08:05", "DD/MM/YYYY HH:MM"], ["260410", "AAMMDD"]];
  for (const [v, f] of ok) assert.equal(L.validarData(v, f), null, `${v} ${f}`);
  const ruim = [["2026-02-30", "YYYY-MM-DD"], ["2025-02-29", "YYYY-MM-DD"], ["2026-04-31", "YYYY-MM-DD"], ["2026-13-01", "YYYY-MM-DD"],
    ["2026-00-10", "YYYY-MM-DD"], ["10/04/2026", "YYYY-MM-DD"], ["2026-04-10 24:00:00", "YYYY-MM-DD HH:MM:SS"], ["2026-04-10 10:60:00", "YYYY-MM-DD HH:MM:SS"], ["00000000", "AAAAMMDD"]];
  for (const [v, f] of ruim) assert.notEqual(L.validarData(v, f), null, `${v} ${f}`);
});

test("datas: MM depois de HH é minuto, não mês", () => {
  assert.equal(L.validarData("2026-04-10 10:45:00", "YYYY-MM-DD HH:MM:SS"), null); // 45 só vale como minuto
  assert.notEqual(L.validarData("2026-45-10", "YYYY-MM-DD"), null); // e como mês não vale
});

test("datas: sem formato informado vale qualquer um dos comuns", () => {
  assert.equal(L.validarData("10/04/2026", ""), null);
  assert.equal(L.validarData("2026-04-10", ""), null);
  assert.match(L.validarData("10-04-26", ""), /Exemplo formato/);
});

/* ------------------------- regras de um campo ------------------------- */

test("regra automática pelo nome do campo", () => {
  const r = (nome, extra) => L.regraDoCampo(campo(nome, 14, extra));
  assert.equal(r("CodigoCPFCNPJ"), "cpfcnpj");
  assert.equal(r("CPF_CNPJ"), "cpfcnpj");
  assert.equal(r("Cpf"), "cpf");
  assert.equal(r("NumeroCNPJ"), "cnpj");
  assert.equal(r("CEP"), "cep");
  assert.equal(r("CepCliente"), "cep");
  assert.equal(r("UF"), "uf");
  assert.equal(r("UfCliente"), "uf");
  assert.equal(r("Endereco_Email"), "email");
  assert.equal(r("EnderecoEmail"), "email");
  assert.equal(r("Especie"), null); // "cep" dentro de outra palavra não conta
  assert.equal(r("Ufanismo"), null);
  assert.equal(r("DataCpf", { tipo: "D" }), null);
  assert.equal(r("CEP", { regra: "nenhuma" }), null);
  assert.equal(r("Codigo", { regra: "cnpj" }), "cnpj");
  assert.equal(r("FILLER", { filler: true, regra: "cpf" }), null);
});

const A = (v, nome, extra = {}) => L.validarValor(v, campo(nome, 20, extra), { formato: "delimitado" });

test("CPF/CNPJ: 11 e 14 dígitos, dígito verificador e CPF com zeros num campo de 14", () => {
  assert.deepEqual(so(A("01234567890", "CPF")), []);
  assert.deepEqual(so(A("11222333000181", "CNPJ")), []);
  assert.deepEqual(so(A("01234567890", "CPF_CNPJ")), []);
  assert.deepEqual(so(A("11222333000181", "CPF_CNPJ")), []);
  assert.deepEqual(so(A("00001234567890", "CPF_CNPJ")), []); // CPF com 000 na frente
  assert.deepEqual(so(A("1234567890", "CPF")), ["documento"]);
  assert.match(A("1234567890", "CPF")[0].mensagem, /zeros à esquerda/);
  assert.deepEqual(so(A("1122233300018", "CNPJ")), ["documento"]);
  assert.deepEqual(so(A("01234567891", "CPF")), ["digito"]); // dígito errado: aviso
  assert.equal(A("01234567891", "CPF")[0].gravidade, "aviso");
  assert.deepEqual(so(A("012.345.678-90", "CPF")), ["pontuacao"]);
});

test("CEP, UF e e-mail", () => {
  assert.deepEqual(so(A("01310100", "CEP")), []);
  assert.deepEqual(so(A("1310100", "CEP")), ["cep"]);
  assert.match(A("1310100", "CEP")[0].mensagem, /zeros/);
  assert.deepEqual(so(A("01310-100", "CEP")), ["pontuacao"]);
  assert.deepEqual(so(A("SP", "UF")), []);
  assert.deepEqual(so(A("sp", "UF")), []);
  assert.deepEqual(so(A("XX", "UF")), ["uf"]);
  assert.deepEqual(so(A("maria@exemplo.com.br", "Email")), []);
  for (const e of ["maria", "maria@", "maria@exemplo", "ma ria@exemplo.com"]) assert.deepEqual(so(A(e, "Email")), ["email"], e);
});

test("numérico: inteiro, decimal com vírgula ou ponto, casas exatas, milhar e texto", () => {
  const N = (v, decimal) => L.validarValor(v, campo("Valor", 20, { tipo: "N", decimal }), { formato: "delimitado" });
  assert.deepEqual(so(N("000000012345,67", 2)), []);
  assert.deepEqual(so(N("123.45", 2)), []);
  assert.deepEqual(so(N("-12,50", 2)), []);
  assert.deepEqual(so(N("1234567", 2)), []); // sem separador: casas implícitas
  assert.deepEqual(so(N("12,5", 2)), ["decimal"]);
  assert.deepEqual(so(N("12,567", 2)), ["decimal"]);
  assert.deepEqual(so(N("12,5", 0)), ["decimal"]); // campo inteiro com casas
  assert.deepEqual(so(N("12,5", null)), []); // sem Decimal informado: aceita
  assert.deepEqual(so(N("1.234,56", 2)), ["numerico"]);
  assert.match(N("1.234,56", 2)[0].mensagem, /milhar/);
  assert.deepEqual(so(N("ABC", 0)), ["numerico"]);
  assert.deepEqual(so(N("12 3", 0)), ["numerico"]);
});

test("notação científica e perda de zeros à esquerda (corrupção do Excel)", () => {
  for (const v of ["2,87E+13", "1.5E+10", "9E-5", "1,12223E+13"]) assert.deepEqual(so(A(v, "Codigo")), ["cientifica"], v);
  assert.deepEqual(so(A("2,87E+13", "Valor", { tipo: "N", decimal: 2 })), ["cientifica"]); // um erro só, não dois
  assert.deepEqual(so(A("12E5", "Codigo")), []); // sem sinal no expoente é um código qualquer
  assert.deepEqual(so(A("123", "Agencia", { exemploFormato: "0000" })), ["zeros"]);
  assert.deepEqual(so(A("0123", "Agencia", { exemploFormato: "0000" })), []);
  assert.deepEqual(so(A("ABC", "Agencia", { exemploFormato: "0000" })), []); // só conta quando são dígitos
});

test("vazio: só o campo chave reclama; filler nunca", () => {
  assert.deepEqual(so(A("", "Nome")), []);
  assert.deepEqual(so(A("   ", "Nome")), []);
  assert.deepEqual(so(A("", "Codigo", { chave: true })), ["chave_vazia"]);
  assert.deepEqual(so(A("lixo", "FILLER", { filler: true })), []);
});

test("CSV: valor maior que o Tamanho é erro; no posicional isso não se aplica", () => {
  assert.deepEqual(so(L.validarValor("12345678901", campo("A", 10), { formato: "delimitado" })), ["tamanho"]);
  assert.deepEqual(so(L.validarValor("12345678901", campo("A", 10), { formato: "fixo" })), []);
});

/* ------------------------ decodificar o arquivo ------------------------ */

test("decodificação: UTF-8 estrito primeiro, ISO-8859-1 se houver byte inválido, e BOM descartado", () => {
  const utf8 = new TextEncoder().encode("AÇÃO;José");
  assert.deepEqual(L.decodificarArquivo(utf8), { texto: "AÇÃO;José", codificacao: "UTF-8 (detectado)" });
  const iso = Uint8Array.from([0x41, 0xc7, 0xc3, 0x4f, 0x3b, 0x4a, 0x6f, 0x73, 0xe9]); // "AÇÃO;José" em ISO-8859-1
  assert.deepEqual(L.decodificarArquivo(iso), { texto: "AÇÃO;José", codificacao: "ISO-8859-1 (detectado)" });
  assert.equal(L.decodificarArquivo(iso, "iso-8859-1").texto, "AÇÃO;José");
  assert.equal(L.decodificarArquivo(utf8, "utf-8").texto, "AÇÃO;José");
  assert.equal(L.decodificarArquivo(Uint8Array.from([0xef, 0xbb, 0xbf, 0x41])).texto, "A");
});

/* ---------------------- validação do arquivo inteiro ---------------------- */

test("exemplo posicional: cada defeito plantado cai na linha certa e as linhas boas passam", async () => {
  const l = projetoExemplo().layouts[0];
  const r = await L.validarArquivo(arquivoPosicionalExemplo(l), l, {});
  const porLinha = {};
  for (const a of r.achados) (porLinha[a.linha] ||= []).push(`${a.campo}:${a.codigo}`);
  assert.deepEqual(porLinha, {
    3: ["ValorParcela:cientifica"], 4: ["DataVencimento:data"], 5: ["CEP:cep", "UF:uf"], 6: ["(linha):tamanho_linha"],
    7: ["CodigoOperacao:chave_vazia"], 8: ["NumeroParcela:numerico", "ValorParcela:decimal"], 9: ["Email:email"]
  });
  assert.deepEqual({ ...r.resumo, porCampo: undefined }, { registros: 9, registrosComErro: 7, registrosComAviso: 0, registrosOk: 2, erros: 9, avisos: 0, porCampo: undefined });
});

test("exemplo CSV: cada defeito cai na linha certa (cabeçalho pulado, linhas contadas do arquivo)", async () => {
  const l = projetoExemplo().layouts[1];
  const r = await L.validarArquivo(arquivoCsvExemplo(l), l, { temCabecalho: true });
  const porLinha = {};
  for (const a of r.achados) (porLinha[a.linha] ||= []).push(`${a.campo}:${a.codigo}`);
  assert.deepEqual(porLinha, {
    4: ["CPF_CNPJ:documento"], 5: ["ValorParcela:numerico"], 6: ["(linha):colunas"], 7: ["DataVencimento:data"],
    8: ["UF:uf", "CEP:cientifica"], 9: ["CPF_CNPJ:cientifica"]
  });
  assert.equal(r.resumo.registros, 8);
  assert.equal(r.resumo.registrosOk, 2);
});

test("com a primeira linha tratada como dado, o cabeçalho vira erro (a opção existe por isso)", async () => {
  const l = projetoExemplo().layouts[1];
  const r = await L.validarArquivo(arquivoCsvExemplo(l), l, { temCabecalho: false });
  assert.equal(r.resumo.registros, 9);
  assert.equal(r.achados.some((a) => a.linha === 1), true);
});

test("cabeçalho do CSV diferente do layout vira aviso (não erro)", async () => {
  const l = L.novoLayout({ formato: "delimitado", campos: [campo("Codigo", 5), campo("Nome", 5)] });
  const r = await L.validarArquivo("Codigo;Nomee\r\nA;B\r\n", l, { temCabecalho: true });
  assert.deepEqual(r.achados.map((a) => [a.linha, a.campo, a.gravidade, a.codigo]), [[1, "Nome", "aviso", "cabecalho"]]);
});

test("rodapé (trailer) ignorado quando pedido, e linha em branco no meio é aviso", async () => {
  const l = L.novoLayout({ formato: "fixo", campos: [campo("A", 3, { tipo: "N", decimal: 0 })], rodape: { ...L.novoRodape(), tamanhoRegistro: 3 } });
  const sem = await L.validarArquivo("001\r\n002\r\nTOTAL:2\r\n", l, {});
  assert.equal(sem.resumo.registrosComErro, 1);
  const com = await L.validarArquivo("001\r\n002\r\nTOTAL:2\r\n", l, { temRodape: true });
  assert.equal(com.resumo.registrosComErro, 0);
  const vazia = await L.validarArquivo("001\r\n\r\n003\r\n", l, {});
  assert.deepEqual(vazia.achados.map((a) => [a.linha, a.gravidade, a.codigo]), [[2, "aviso", "linha_vazia"]]);
});

test("linha com tamanho errado não gera erro de campo em cascata", async () => {
  const l = L.novoLayout({ formato: "fixo", campos: [campo("A", 3, { tipo: "N", decimal: 0 }), campo("B", 3, { tipo: "N", decimal: 0 })] });
  const r = await L.validarArquivo("12345\r\n123456\r\n", l, {});
  assert.deepEqual(r.achados.map((a) => [a.linha, a.codigo]), [[1, "tamanho_linha"]]);
});

test("CSV com campo entre aspas que tem quebra de linha conta como UM registro", async () => {
  const l = L.novoLayout({ formato: "delimitado", campos: [campo("A", 20), campo("B", 5)] });
  const r = await L.validarArquivo('"linha 1\nlinha 2";ok\r\nx;y\r\n', l, {});
  assert.equal(r.resumo.registros, 2);
  assert.equal(r.resumo.erros, 0);
});

test("volume: 20 mil linhas validam sem travar e avisam o progresso por lotes", async () => {
  const l = projetoExemplo().layouts[0];
  const boa = arquivoPosicionalExemplo(l).split("\r\n")[0];
  const texto = Array(20000).fill(boa).join("\r\n") + "\r\n";
  const chamadas = [];
  const t0 = Date.now();
  const r = await L.validarArquivo(texto, l, { tamanhoLote: 2000 }, (feitos, total) => chamadas.push([feitos, total]));
  assert.equal(r.resumo.registros, 20000);
  assert.equal(r.resumo.erros, 0);
  assert.ok(chamadas.length >= 10, "devolveu a vez ao navegador várias vezes");
  assert.deepEqual(chamadas.at(-1), [20000, 20000]);
  assert.ok(Date.now() - t0 < 5000, `levou ${Date.now() - t0} ms`);
});

test("arquivo em UTF-8 na posicional ganha a nota sobre caracteres × bytes", async () => {
  const l = L.novoLayout({ formato: "fixo", campos: [campo("A", 3)] });
  assert.equal((await L.validarArquivo("ÇÃO\r\n", l, {})).notas.length, 0); // ISO-8859-1 decodificado: tudo < 256
  assert.equal((await L.validarArquivo("€UR\r\n", l, {})).notas.length, 1);
});

/* ------------------------------ exportação ------------------------------ */

/** Valor de uma célula da matriz da planilha: as de fórmula são {f, v}. */
const valorDe = (c) => (c && typeof c === "object" ? c.v : c);
const formulaDe = (c) => (c && typeof c === "object" ? c.f : undefined);

test("planilha: REGRAS na coluna B e uma aba por layout, com o nome do layout na aba", () => {
  const p = projetoExemplo();
  const abas = L.montarPlanilhas(p);
  assert.deepEqual(abas.map((a) => a.nome), ["REGRAS", "Carga Cobrança Operação", "Carga de títulos (CSV)"]);
  const regras = abas[0].linhas;
  assert.deepEqual(regras[0], ["", "Projeto: Exemplo — Carga de cobrança"]);
  assert.match(regras[1][1], /^Tipo de arquivo: Posicional/);
  assert.match(regras[2][1], /^Arquivo: OPERACAO_\[DDMMAAAA\]\.txt/);
  assert.match(regras[3][1], /^Seleção de dados: /);
  const titulos = regras.filter((l) => l.length === 2 && l[0] === "" && !l[1].includes(": ")).map((l) => l[1]);
  assert.ok(titulos.includes("Regra de remessas") && titulos.includes("Header e Trailer") && titulos.includes("Associação de tipos (relacionamento entre os registros)"));
  assert.ok(regras.every((l) => l.length === 0 || l[0] === ""), "tudo na coluna B; a A é só margem");
});

test("planilha: a tabela de campos começa na linha 1, com as colunas do modelo e o destino com o título do projeto", () => {
  const p = projetoExemplo();
  p.rotuloDestino = "DESTINO X";
  const fixa = L.montarPlanilhas(p)[1].linhas;
  const cab = fixa[0].map(valorDe);
  assert.deepEqual(cab.slice(0, 9), ["Index", "Campo", "Tipo", "Posição inicial", "Posição final", "Tamanho", "Decimal", "Descrição", "Exemplo formato"]);
  assert.deepEqual(cab.slice(10), ["Complemento", "DESTINO X", "Campo chave"]);
  assert.deepEqual(fixa[1].slice(0, 3).map(valorDe), [1, "NomeParceiro", "A"]);
  assert.equal(fixa.length, 1 + 12 + 6, "cabeçalho + 12 campos + 6 linhas de rodapé (com as duas em branco), sem título nem linha em branco antes");
});

test("planilha: no layout fixo as posições são fórmulas, como na planilha de documentação", () => {
  const fixa = L.montarPlanilhas(projetoExemplo())[1].linhas;
  // 1º campo: inicial fixa (1); final = D+F-1
  assert.equal(fixa[1][3], 1);
  assert.deepEqual(fixa[1][4], { f: "D2+F2-1", v: 80, t: "n" });
  // demais: inicial = final do anterior + 1
  assert.deepEqual(fixa[2][3], { f: "E2+1", v: 81, t: "n" });
  assert.deepEqual(fixa[2][4], { f: "D3+F3-1", v: 90, t: "n" });
  const chave = fixa.find((l) => l[1] === "CodigoCPFCNPJ");
  assert.deepEqual([valorDe(chave[3]), valorDe(chave[4]), chave[5], chave[12]], [141, 154, 14, "X"]);
});

test("planilha: a linha de exemplo vai no cabeçalho de Valor (exemplo) e cada valor é um MID dela", () => {
  const fixa = L.montarPlanilhas(projetoExemplo())[1].linhas;
  assert.ok(String(fixa[0][9]).startsWith("PARCEIRO EXEMPLO COBRANCAS LTDA"), "J1 guarda a linha colada");
  assert.equal(formulaDe(fixa[1][9]), "MID($J$1,D2,F2)");
  assert.equal(valorDe(fixa[1][9]), "PARCEIRO EXEMPLO COBRANCAS LTDA".padEnd(80, " "));
  const parcela = fixa.find((l) => l[1] === "NumeroParcela");
  assert.equal(valorDe(parcela[9]), "001"); // zeros à esquerda preservados
});

test("planilha: no delimitado não há posição e o valor separa pelo delimitador (SUBSTITUTE/REPT)", () => {
  const csv = L.montarPlanilhas(projetoExemplo())[2].linhas;
  assert.deepEqual([csv[1][3], csv[1][4]], ["", ""]);
  assert.equal(formulaDe(csv[2][9]), 'TRIM(MID(SUBSTITUTE($J$1,";",REPT(" ",300)),(A3-1)*300+1,300))');
  assert.equal(valorDe(csv[2][9]), "01234567890");
  assert.deepEqual(csv.at(-1).slice(-2), ["Delimitado", ";"]);
  // tabulação vira CHAR(9)
  const tab = L.novoLayout({ formato: "delimitado", separador: "\t", linhaExemplo: "a\tb", campos: [campo("A", 5), campo("B", 5)] });
  const linhas = L.montarPlanilhas({ ...L.novoProjeto(), layouts: [tab] })[1].linhas;
  assert.match(formulaDe(linhas[1][9]), /SUBSTITUTE\(\$J\$1,CHAR\(9\),/);
  assert.equal(valorDe(linhas[2][9]), "b");
});

test("planilha: sem linha de exemplo, J1 é o título da coluna e os valores ficam vazios", () => {
  const l = L.novoLayout({ campos: [campo("A", 5)] });
  const linhas = L.montarPlanilhas({ ...L.novoProjeto(), layouts: [l] })[1].linhas;
  assert.equal(linhas[0][9], "Valor (exemplo)");
  assert.equal(linhas[1][9], "");
});

test("planilha: campo sem tamanho derruba as fórmulas de posição (valores fixos, nada de #VALOR!)", () => {
  const l = L.novoLayout({ campos: [campo("A", 5), campo("B", 0), campo("C", 3)] });
  const linhas = L.montarPlanilhas({ ...L.novoProjeto(), layouts: [l] })[1].linhas;
  assert.deepEqual([linhas[1][3], linhas[1][4], linhas[2][3], linhas[3][3], linhas[3][4]], [1, 5, "", 6, 8]);
});

test("planilha: o rodapé segue a tabela (Sistema; Arquivo)", () => {
  const fixa = L.montarPlanilhas(projetoExemplo())[1].linhas;
  const rodape = fixa.slice(-5);
  assert.deepEqual(rodape[0], ["Sistema", "Nome do sistema", "Cliente"]);
  assert.deepEqual(rodape[1], ["SIS", "SISTEMA DE EXEMPLO", "CLIENTE EXEMPLO"]);
  assert.deepEqual(rodape[3], ["Arquivo", "Nome", "Código", "Nome do arquivo", "Tamanho do registro", "Formato"]);
  assert.deepEqual(rodape[4], ["", "Carga de operações", "OPE", "OPERACAO_[DDMMAAAA].txt", 277, "Fixo"]);
});

test("nome de aba: sem caracteres proibidos, até 31 letras e sem repetir", () => {
  const usados = new Set(["regras"]);
  assert.equal(L.nomeDeAba("Layout [A]: B/C?", usados), "Layout A B C");
  assert.equal(L.nomeDeAba("Layout [A]: B/C?", usados), "Layout A B C (2)");
  assert.equal(L.nomeDeAba("x".repeat(40), usados).length, 31);
  assert.equal(L.nomeDeAba("REGRAS", usados), "REGRAS (2)");
  assert.equal(L.nomeDeAba("", usados), "Layout");
});

test("modelo CSV é o cabeçalho com os nomes; o posicional tem o tamanho do registro", () => {
  const p = projetoExemplo();
  assert.equal(L.montarModeloCsv(p.layouts[1]), "CodigoOperacao;CPF_CNPJ;NomeCliente;DataVencimento;ValorParcela;UF;CEP;Email;Telefone\r\n");
  const lin = L.montarModeloPosicional(p.layouts[0]);
  assert.equal(lin.length, 277 + 2);
  assert.equal(lin.slice(0, 80), " ".repeat(80));
  assert.equal(lin.slice(174, 177), "000"); // NumeroParcela (posições 175–177): formato 000
  assert.equal(lin.slice(187, 202), "000000000000,00"); // ValorParcela (posições 188–202)
  assert.equal(L.montarModeloCsv(L.novoLayout({ formato: "delimitado", separador: "|", campos: [campo("A|B", 5), campo("C", 5)] })), '"A|B"|C\r\n');
});

test("ISO-8859-1: acentos viram um byte; o que não cabe vira ?", () => {
  assert.deepEqual([...L.codificarIso88591("Aé€")], [0x41, 0xe9, 0x3f]);
});

test("relatório de erros: ';' e BOM, aspas escapadas e valor que parece fórmula neutralizado", () => {
  const csv = L.montarRelatorioCsv([
    { linha: 3, campo: "Nome", valor: 'a;"b"', gravidade: "erro", mensagem: "Ruim." },
    { linha: 4, campo: "Valor", valor: "=1+1", gravidade: "aviso", mensagem: "Estranho." }
  ]);
  assert.equal(csv.charCodeAt(0), 0xfeff);
  assert.deepEqual(csv.slice(1).split("\r\n"), ["Linha;Campo;Valor;Gravidade;Problema", '3;Nome;"a;""b""";Erro;Ruim.', "4;Valor;'=1+1;Aviso;Estranho.", ""]);
});

test("nome de arquivo para download", () => {
  assert.equal(L.nomeDeArquivo("Exemplo — Carga de cobrança", "xlsx"), "Exemplo_Carga_de_cobranca.xlsx");
  assert.equal(L.nomeDeArquivo("", "json"), "layout.json");
});

/* ------------------------------ projeto .json ------------------------------ */

test("projeto .json: ida e volta preserva tudo", () => {
  const p = projetoExemplo();
  const volta = L.lerProjetoJson(L.serializarProjeto(p));
  assert.deepEqual(volta, p);
});

test("projeto .json: rejeita o que não é projeto e ignora o que não conhece", () => {
  assert.throws(() => L.lerProjetoJson("não é json"), /JSON válido/);
  assert.throws(() => L.lerProjetoJson("[1,2]"), /não é um projeto/);
  assert.throws(() => L.lerProjetoJson('{"nome":"x"}'), /não é um projeto/);
  const p = L.lerProjetoJson(JSON.stringify({
    nome: "P", intruso: { a: 1 }, layouts: [{ nome: "L", formato: "estranho", campos: [{ nome: "C", tipo: "Z", tamanho: "12abc", decimal: "x", chave: "sim", regra: "inventada", extra: 1 }, null] }]
  }));
  assert.equal(p.intruso, undefined);
  assert.equal(p.layouts[0].formato, "fixo");
  assert.deepEqual(
    { tipo: p.layouts[0].campos[0].tipo, tamanho: p.layouts[0].campos[0].tamanho, decimal: p.layouts[0].campos[0].decimal, chave: p.layouts[0].campos[0].chave, regra: p.layouts[0].campos[0].regra },
    { tipo: "A", tamanho: 0, decimal: null, chave: false, regra: "auto" }
  );
  assert.equal(p.layouts[0].campos.length, 2); // o item nulo virou um campo vazio, sem quebrar
});
