/* Teste de tela do "Layout de arquivo (posicional e CSV)" (tools/dados/layout-arquivos/).
 *
 * A lógica tem teste próprio (tests/layout-arquivos.test.mjs); isto prova que a TELA a usa, nos dois casos de uso do
 * módulo: (A) layout posicional editado e validado e (B) layout CSV montado a partir de um sp_help. Roda com a CSP
 * APLICADA (a política do vercel.json), então um script ou estilo em linha esquecido quebra aqui.
 *
 * Uso (na pasta scripts/): npm run layout-arquivos      Variáveis: PLAYWRIGHT_CHROMIUM e CDN_LOCAL.
 */
import { chromium } from "playwright";
import { readFile } from "node:fs/promises";
import { rotearRede, servir } from "./lib-csp.mjs";
import { SP_HELP_EXEMPLO, arquivoCsvExemplo, arquivoPosicionalExemplo, projetoExemplo } from "../tools/dados/layout-arquivos/layout-exemplos.js";

const PAGINA = "tools/dados/layout-arquivos/layout-arquivos.html";
const { servidor, base: BASE } = await servir("Content-Security-Policy");
const navegador = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM || undefined });

const linhas = [];
const ok = (nome, passou, detalhe = "") => linhas.push({ passou, texto: `${passou ? "ok   " : "FALHA"} ${nome}${!passou && detalhe ? ` — ${detalhe}` : ""}` });
const igual = (nome, obtido, esperado) => ok(nome, JSON.stringify(obtido) === JSON.stringify(esperado), `obtido ${JSON.stringify(obtido)}, esperado ${JSON.stringify(esperado)}`);

/** Contexto novo = localStorage vazio. Junta erros de JavaScript e violações de CSP para conferir no fim. */
async function abrir() {
  const contexto = await navegador.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true });
  await rotearRede(contexto);
  const problemas = [];
  await contexto.addInitScript(() => {
    window.__csp = [];
    document.addEventListener("securitypolicyviolation", (e) => window.__csp.push(`${e.effectiveDirective} ${e.blockedURI}`));
  });
  const pagina = await contexto.newPage();
  pagina.on("pageerror", (e) => problemas.push(`erro de JavaScript: ${e.message}`));
  pagina.on("dialog", (d) => d.accept());
  await pagina.goto(BASE + PAGINA, { waitUntil: "load" });
  await pagina.waitForSelector("#projetoSelect option", { state: "attached" });
  return { contexto, pagina, problemas };
}

const linha = (p, i) => p.locator("#tabelaCampos tbody tr").nth(i);
const celula = (p, i, cel) => linha(p, i).locator(`[data-cel="${cel}"]`);
const indiceDoCampo = (p, nome) => p.evaluate((n) => [...document.querySelectorAll("#tabelaCampos tbody tr")].findIndex((tr) => tr.querySelector('[data-prop="nome"]').value === n), nome);
const campoDaLinha = (p, i, prop) => linha(p, i).locator(`[data-prop="${prop}"]`);
const resumo = (p) => p.evaluate(() => Object.fromEntries([...document.querySelectorAll("#resumo .summary-item")].map((d) => [d.firstChild.textContent, d.lastChild.textContent])));
const ir = (p, secao) => p.click(`.secao-link[data-ir="${secao}"]`);
async function baixarPor(p, seletor) {
  const [download] = await Promise.all([p.waitForEvent("download"), p.click(seletor)]);
  return { nome: download.suggestedFilename(), conteudo: await readFile(await download.path()) };
}
async function enviarArquivo(p, nome, bytes) {
  await p.setInputFiles("#arquivoInput", { name: nome, mimeType: "text/plain", buffer: Buffer.from(bytes) });
  await p.waitForFunction(() => document.getElementById("dropZone").classList.contains("tem-arquivo"));
}
async function validar(p) {
  await p.click("#btnValidar");
  await p.waitForFunction(() => !document.getElementById("resultado").classList.contains("hidden") && !document.getElementById("btnValidar").disabled, null, { timeout: 30000 });
}

/* ===================================================================== */
/* CASO A — layout posicional: exemplo, edição, validação e relatório    */
/* ===================================================================== */
{
  const { contexto, pagina: p, problemas } = await abrir();

  await p.click("#btnExemplo");
  ok("A: o exemplo abre na seção de layouts", await p.locator("#secao-layouts").isVisible());
  igual("A: duas abas de layout", await p.locator(".aba").count(), 2);
  igual("A: 12 campos no layout posicional", await p.locator("#tabelaCampos tbody tr").count(), 12);

  const i = await indiceDoCampo(p, "CodigoCPFCNPJ");
  igual("A: CodigoCPFCNPJ ocupa as posições 141 a 154 (calculadas)", [await celula(p, i, "ini").textContent(), await celula(p, i, "fim").textContent()], ["141", "154"]);
  ok("A: Valor (exemplo) é o MID da linha colada", (await celula(p, 0, "valor").textContent()).startsWith("PARCEIRO EXEMPLO COBRANCAS LTDA"));
  ok("A: sem aviso quando a soma dos tamanhos fecha o Tamanho do registro", await p.locator("#avisoTamanho").isHidden());

  await campoDaLinha(p, 0, "tamanho").fill("81");
  ok("A: soma ≠ Tamanho do registro mostra o aviso", (await p.locator("#avisoTamanho").textContent()).includes("(278)") && (await p.locator("#avisoTamanho").textContent()).includes("(277)"));
  igual("A: mudar o tamanho recalcula as posições seguintes", await celula(p, 1, "ini").textContent(), "82");
  await campoDaLinha(p, 0, "tamanho").fill("80");
  ok("A: voltando o tamanho o aviso some", await p.locator("#avisoTamanho").isHidden());

  // Validar o arquivo de exemplo (com defeitos plantados)
  await ir(p, "validar");
  await p.selectOption("#validarLayout", "exemplo-posicional");
  ok("A: botão do arquivo de exemplo aparece para o layout de exemplo", await p.locator("#btnArquivoExemplo").isVisible());
  await p.click("#btnArquivoExemplo");
  igual("A: a lista dos defeitos plantados aparece", await p.locator("#defeitosExemplo li").count(), 7);
  await validar(p);
  const r = await resumo(p);
  igual("A: 9 registros, 2 sem problema, 7 com erro, 9 erros", [r["Registros lidos"], r["Linhas sem problema"], r["Linhas com erro"], r["Erros"]], ["9", "2", "7", "9"]);
  igual("A: o detalhe tem uma linha por problema", await p.locator("#tabelaDetalhe tbody tr").count(), 9);
  ok("A: o detalhe aponta a notação científica", (await p.locator("#tabelaDetalhe tbody").textContent()).includes("Notação científica"));
  ok("A: erros por campo lista ValorParcela", (await p.locator("#tabelaPorCampo tbody").textContent()).includes("ValorParcela"));
  await p.selectOption("#filtroGravidade", "aviso");
  ok("A: filtro 'só avisos' não mostra nada", (await p.locator("#limiteDetalhe").textContent()).includes("Nada a mostrar"));
  await p.selectOption("#filtroGravidade", "erro");
  igual("A: filtro 'só erros' mostra os 9", await p.locator("#tabelaDetalhe tbody tr").count(), 9);

  const rel = await baixarPor(p, "#btnRelatorio");
  const textoRel = rel.conteudo.toString("utf8");
  ok("A: relatório .csv tem BOM, cabeçalho e 9 problemas", rel.conteudo[0] === 0xef && textoRel.includes("Linha;Campo;Valor;Gravidade;Problema") && textoRel.trim().split("\r\n").length === 10, textoRel.slice(0, 80));
  ok("A: o nome do relatório é seguro", /^relatorio_exemplo\.csv$/.test(rel.nome), rel.nome);

  // Volume: 5 mil linhas válidas
  const boa = arquivoPosicionalExemplo().split("\r\n")[0];
  await enviarArquivo(p, "grande.txt", Array(5000).fill(boa).join("\r\n") + "\r\n");
  const t0 = Date.now();
  await validar(p);
  const rg = await resumo(p);
  igual("A: 5.000 linhas válidas, nenhum erro", [rg["Registros lidos"], rg["Erros"]], ["5.000", "0"]);
  ok(`A: 5.000 linhas em tempo razoável (${Date.now() - t0} ms)`, Date.now() - t0 < 15000);

  // Edição de um layout novo: adicionar, reordenar, filler, remover
  await p.click("#btnNovoProjeto");
  await ir(p, "layouts");
  await p.click("#btnAddCampo");
  await campoDaLinha(p, 0, "nome").fill("PRIMEIRO");
  await campoDaLinha(p, 0, "tamanho").fill("10");
  await p.click("#btnAddCampo");
  await campoDaLinha(p, 1, "nome").fill("SEGUNDO");
  await campoDaLinha(p, 1, "tamanho").fill("5");
  igual("A: posições do 1º e do 2º campo", [await celula(p, 0, "ini").textContent(), await celula(p, 0, "fim").textContent(), await celula(p, 1, "ini").textContent(), await celula(p, 1, "fim").textContent()], ["1", "10", "11", "15"]);
  await linha(p, 1).locator('[data-acao="subir"]').click();
  igual("A: subir inverte a ordem e recalcula (SEGUNDO agora é 1–5)", [await campoDaLinha(p, 0, "nome").inputValue(), await celula(p, 0, "ini").textContent(), await celula(p, 0, "fim").textContent()], ["SEGUNDO", "1", "5"]);
  ok("A: decimal só habilita para o tipo N", await campoDaLinha(p, 0, "decimal").isDisabled());
  await campoDaLinha(p, 0, "tipo").selectOption("N");
  ok("A: ao escolher N o decimal habilita", await campoDaLinha(p, 0, "decimal").isEnabled());
  await p.click("#btnAddFiller");
  igual("A: Filler entra com o nome FILLER", await campoDaLinha(p, 2, "nome").inputValue(), "FILLER");
  await p.fill("#linhaExemplo", "ABCDE0123456789XYZ");
  igual("A: Valor (exemplo) dos campos (SEGUNDO, PRIMEIRO, FILLER)", [await celula(p, 0, "valor").textContent(), await celula(p, 1, "valor").textContent(), await celula(p, 2, "valor").textContent()], ["ABCDE", "0123456789", "X"]);
  await linha(p, 0).locator('[data-acao="remover"]').click();
  igual("A: remover recalcula: PRIMEIRO volta a ser 1–10", [await celula(p, 0, "ini").textContent(), await celula(p, 0, "fim").textContent()], ["1", "10"]);

  igual("A: nenhuma violação de CSP", await p.evaluate(() => window.__csp), []);
  igual("A: nenhum erro de JavaScript", problemas, []);
  await contexto.close();
}

/* ===================================================================== */
/* CASO B — layout CSV a partir de um sp_help; exportações; persistência */
/* ===================================================================== */
{
  const { contexto, pagina: p, problemas } = await abrir();

  await p.click("#btnNovoProjeto");
  await p.fill("#projetoNome", "Projeto CSV de teste");
  await ir(p, "layouts");
  await p.selectOption("#layoutFormato", "delimitado");
  ok("B: ao escolher Delimitado aparece o separador", await p.locator("#blocoSeparador").isVisible());

  await p.click("#btnImportarSql");
  await p.fill("#sqlTexto", SP_HELP_EXEMPLO);
  await p.fill("#sqlTabela", "COB.PARCELA");
  await p.click("#btnLerSql");
  ok("B: o sp_help lê 13 colunas e avisa das de controle", (await p.locator("#msgSql").textContent()).startsWith("13 colunas lidas"));
  igual("B: as 4 colunas de controle vêm desmarcadas", await p.locator("#tabelaSql tbody input:not(:checked)").count(), 4);
  ok("B: o botão diz quantos campos vai adicionar", (await p.locator("#btnUsarSql").textContent()) === "Adicionar 9 campos");
  await p.click("#btnUsarSql");
  ok("B: o diálogo fecha", !(await p.locator("#dialogSql").evaluate((d) => d.open)));
  igual("B: o layout ganha 9 campos", await p.locator("#tabelaCampos tbody tr").count(), 9);

  const v = await indiceDoCampo(p, "ValorParcela");
  igual("B: ValorParcela vira N, tamanho 15 (14 dígitos + vírgula), 2 casas", [await campoDaLinha(p, v, "tipo").inputValue(), await campoDaLinha(p, v, "tamanho").inputValue(), await campoDaLinha(p, v, "decimal").inputValue()], ["N", "15", "2"]);
  igual("B: o Destino sai como TABELA > Coluna", await campoDaLinha(p, v, "destino").inputValue(), "COB.PARCELA > ValorParcela");
  const d = await indiceDoCampo(p, "DataVencimento");
  igual("B: date vira D com formato YYYY-MM-DD", [await campoDaLinha(p, d, "tipo").inputValue(), await campoDaLinha(p, d, "exemploFormato").inputValue()], ["D", "YYYY-MM-DD"]);
  igual("B: no CSV não há posição", [await celula(p, 0, "ini").textContent(), await celula(p, 0, "fim").textContent()], ["—", "—"]);

  await campoDaLinha(p, await indiceDoCampo(p, "CodigoOperacao"), "chave").check();
  await campoDaLinha(p, await indiceDoCampo(p, "CPF_CNPJ"), "chave").check();
  const dadosCsv = arquivoCsvExemplo().split("\r\n");
  await p.fill("#linhaExemplo", dadosCsv[1]);
  igual("B: Valor (exemplo) vem do campo de mesmo Index", await celula(p, await indiceDoCampo(p, "CPF_CNPJ"), "valor").textContent(), "01234567890");

  // validar em ISO-8859-1 (como o cliente manda)
  await ir(p, "validar");
  ok("B: CSV vem com 'primeira linha é cabeçalho' marcada", await p.locator("#optCabecalho").isChecked());
  const comAcento = dadosCsv.join("\r\n").replace("JOSE DA SILVA EXEMPLO", "JOSÉ DA SILVA EXEMPLO");
  await enviarArquivo(p, "titulos.csv", Buffer.from(comAcento, "latin1"));
  await validar(p);
  const r = await resumo(p);
  igual("B: 8 registros, 2 sem problema, 6 com erro, 7 erros", [r["Registros lidos"], r["Linhas sem problema"], r["Linhas com erro"], r["Erros"]], ["8", "2", "6", "7"]);
  igual("B: a codificação ISO-8859-1 é detectada", r["Codificação"], "ISO-8859-1 (detectado)");
  const detalhe = await p.locator("#tabelaDetalhe tbody").textContent();
  ok("B: o detalhe pega cada defeito plantado", ["colunas", "separador de milhar", "Notação científica", "UF \"ZZ\"", "perda de zeros"].every((t) => detalhe.includes(t)), detalhe.slice(0, 200));

  // XSS: um valor do arquivo que é HTML aparece como texto, nunca executa
  const xss = '<img src=x onerror="window.__xss=1">';
  await enviarArquivo(p, "xss.csv", Buffer.from(`CodigoOperacao;CPF_CNPJ;NomeCliente;DataVencimento;ValorParcela;UF;CEP;Email;Telefone\r\n${xss};01234567890;X;2026-01-01;000000000001,00;SP;01310100;a@exemplo.com.br;11999990000\r\n`));
  await validar(p);
  await p.waitForTimeout(300);
  igual("B: valor com HTML não executa", await p.evaluate(() => window.__xss), undefined);

  // exportações
  await ir(p, "exportar");
  const modelo = await baixarPor(p, "#btnModelo");
  igual("B: modelo CSV é o cabeçalho com os nomes dos campos", modelo.conteudo.toString("latin1"), "CodigoOperacao;CPF_CNPJ;NomeCliente;DataVencimento;ValorParcela;UF;CEP;Email;Telefone\r\n");
  ok("B: o nome do modelo é seguro", /^modelo_.+\.csv$/.test(modelo.nome), modelo.nome);

  const xlsx = await baixarPor(p, "#btnXlsx");
  const abas = await p.evaluate((bytes) => {
    const wb = window.XLSX.read(new Uint8Array(bytes), { type: "array", cellFormula: true });
    const ws = wb.Sheets[wb.SheetNames[1]];
    const linhas = window.XLSX.utils.sheet_to_json(ws, { header: 1 });
    return { nomes: wb.SheetNames, cabecalho: linhas[0], ultima: linhas[linhas.length - 1], formulaValor: ws.J3 && ws.J3.f, valor: ws.J3 && ws.J3.v };
  }, [...xlsx.conteudo]);
  igual("B: o .xlsx tem REGRAS e uma aba por layout", abas.nomes, ["REGRAS", "Layout 1"]);
  igual("B: o cabeçalho da tabela está na linha 1, com as colunas do modelo", [...abas.cabecalho.slice(0, 9), ...abas.cabecalho.slice(10)], ["Index", "Campo", "Tipo", "Posição inicial", "Posição final", "Tamanho", "Decimal", "Descrição", "Exemplo formato", "Complemento", "Destino", "Campo chave"]);
  ok("B: a linha de exemplo colada vai no cabeçalho da coluna Valor (exemplo)", String(abas.cabecalho[9]).startsWith("OP2026000001;01234567890"), String(abas.cabecalho[9]).slice(0, 40));
  ok("B: o Valor (exemplo) do CSV é a fórmula de SUBSTITUTE/REPT sobre essa linha", /SUBSTITUTE\(\$J\$1,";",REPT\(" ",300\)\)/.test(abas.formulaValor) && abas.valor === "01234567890", `${abas.formulaValor} → ${abas.valor}`);
  ok("B: o rodapé do .xlsx diz Delimitado e o separador", abas.ultima.includes("Delimitado") && abas.ultima.includes(";"), JSON.stringify(abas.ultima));

  // .json: salvar, excluir, abrir
  const json = await baixarPor(p, "#btnJson");
  const projeto = JSON.parse(json.conteudo.toString("utf8"));
  igual("B: o .json tem o projeto e os 9 campos", [projeto.nome, projeto.layouts[0].campos.length], ["Projeto CSV de teste", 9]);
  await p.click("#btnExcluirProjeto");
  ok("B: excluído o projeto, nasce um projeto vazio no lugar", (await p.locator("#projetoSelect option").allTextContents()).join("|") === "Meu primeiro projeto");
  await p.setInputFiles("#jsonInput", { name: "projeto.json", mimeType: "application/json", buffer: json.conteudo });
  await p.waitForFunction(() => document.getElementById("projetoNome").value === "Projeto CSV de teste");
  await ir(p, "layouts");
  igual("B: abrir o .json traz de volta os 9 campos", await p.locator("#tabelaCampos tbody tr").count(), 9);

  await p.setInputFiles("#jsonInput", { name: "ruim.json", mimeType: "application/json", buffer: Buffer.from("[1,2]") });
  await p.waitForFunction(() => document.getElementById("estadoSalvo").textContent.startsWith("Não abri"));
  ok("B: .json que não é projeto é recusado com mensagem", true);

  // persistência: recarregar a página
  await p.waitForTimeout(500);
  await p.reload({ waitUntil: "load" });
  await p.waitForSelector("#projetoSelect option", { state: "attached" });
  const nomes = await p.locator("#projetoSelect option").allTextContents();
  ok("B: depois de recarregar os projetos continuam salvos no navegador", nomes.includes("Projeto CSV de teste"), nomes.join("|"));

  igual("B: nenhuma violação de CSP", await p.evaluate(() => window.__csp), []);
  igual("B: nenhum erro de JavaScript", problemas, []);
  await contexto.close();
}

/* ===================================================================== */
/* CASO C — exportar o projeto de exemplo inteiro                        */
/* ===================================================================== */
{
  const { contexto, pagina: p } = await abrir();
  await p.click("#btnExemplo");
  await ir(p, "exportar");
  const xlsx = await baixarPor(p, "#btnXlsx");
  const info = await p.evaluate((bytes) => {
    const wb = window.XLSX.read(new Uint8Array(bytes), { type: "array", raw: true, cellFormula: true });
    const ws = wb.Sheets["Carga Cobrança Operação"];
    const fixa = window.XLSX.utils.sheet_to_json(ws, { header: 1 });
    const celula = (ref) => ({ f: ws[ref] && ws[ref].f, v: ws[ref] && ws[ref].v, t: ws[ref] && ws[ref].t });
    const regras = window.XLSX.utils.sheet_to_json(wb.Sheets.REGRAS, { header: 1 });
    return {
      nomes: wb.SheetNames, parcela: fixa.find((l) => l[1] === "NumeroParcela"), tam: fixa[fixa.length - 1],
      d3: celula("D3"), e2: celula("E2"), j2: celula("J2"), regras1: regras[1], regras0: regras[0]
    };
  }, [...xlsx.conteudo]);
  igual("C: abas do exemplo", info.nomes, ["REGRAS", "Carga Cobrança Operação", "Carga de títulos (CSV)"]);
  igual("C: as posições do layout fixo são fórmulas (D3 = E2+1, E2 = D2+F2-1)", [info.d3, info.e2], [{ f: "E2+1", v: 81, t: "n" }, { f: "D2+F2-1", v: 80, t: "n" }]);
  igual("C: o Valor (exemplo) é MID($J$1;inicial;tamanho)", info.j2.f, "MID($J$1,D2,F2)");
  igual("C: o Valor (exemplo) conserva os zeros à esquerda (NumeroParcela = 001)", [info.parcela[1], info.parcela[9]], ["NumeroParcela", "001"]);
  igual("C: rodapé da aba fixa: Tamanho do registro e formato", [info.tam[4], info.tam[5]], [277, "Fixo"]);
  ok("C: a aba REGRAS tem tudo na coluna B (\"Tipo de arquivo: …\")", String(info.regras1[1]).startsWith("Tipo de arquivo: Posicional") && !info.regras1[0], JSON.stringify(info.regras1).slice(0, 80));
  await p.selectOption("#modeloLayout", "exemplo-posicional");
  const modelo = await baixarPor(p, "#btnModelo");
  ok("C: linha-modelo posicional tem 277 posições + CRLF", modelo.conteudo.length === 279, String(modelo.conteudo.length));
  igual("C: o projeto de exemplo tem os dois layouts", projetoExemplo().layouts.length, 2);
  await contexto.close();
}

await navegador.close();
servidor.close();
console.log(linhas.map((l) => l.texto).join("\n"));
const falhas = linhas.filter((l) => !l.passou).length;
console.log(falhas ? `\n${falhas} verificação(ões) falharam.` : `\nTela do layout de arquivo conferida (${linhas.length} verificações, com a CSP aplicada).`);
process.exit(falhas ? 1 : 0);
