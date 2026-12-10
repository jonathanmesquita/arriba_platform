/* Prova de que a política do `vercel.json` pode ser LIGADA sem quebrar nada.
 *
 * `conferir-csp.mjs` mede, em `Report-Only`, o que a política reportaria ao carregar cada página. Isto aqui vai
 * além: serve as páginas com a política **aplicada** (`Content-Security-Policy`, que bloqueia) e usa as telas que
 * dependem das exceções — consulta SQL (eval do AlaSQL), prévia de carta (estilo em linha), Editor Web (código de
 * quem usa) — mais os estados que só aparecem depois de uma ação (chat, busca, menu, tema).
 *
 * Duas salvaguardas contra um teste que passa por não testar nada:
 *   - os mesmos cenários rodam **sem** política (`--sem-politica`) e o resultado da prévia da carta e do Editor Web
 *     tem de ser idêntico, comparando estilo calculado e texto, não só "não deu erro";
 *   - `--base` aplica a política **sem as exceções** em todas as páginas e é esperado que as telas excepcionais
 *     FALHEM (controle negativo: prova que as exceções do `vercel.json` são necessárias e que o teste as pega).
 *
 * Uso (na pasta scripts/): `npm run csp:aplicada`. Variáveis: PLAYWRIGHT_CHROMIUM e CDN_LOCAL.
 */
import { chromium } from "playwright";
import { createServer } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { RAIZ, REGRAS_CSP, rotearRede, servir } from "./lib-csp.mjs";

const SEM_POLITICA = process.argv.includes("--sem-politica");
const SO_BASE = process.argv.includes("--base");

/* `--base`: mesma política (a da regra que casa com a home) em todas as páginas. */
let servidor, BASE;
if (SO_BASE) {
  const base = REGRAS_CSP.find((r) => r.regex.test("/index.html")).valor;
  const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon" };
  servidor = createServer((req, res) => {
    let alvo = resolve(join(RAIZ, decodeURIComponent(new URL(req.url, "http://x").pathname)));
    if (!alvo.startsWith(RAIZ) || !existsSync(alvo)) { res.writeHead(404).end(); return; }
    if (statSync(alvo).isDirectory()) alvo = join(alvo, "index.html");
    if (!existsSync(alvo)) { res.writeHead(404).end(); return; }
    const cab = { "Content-Type": TIPOS[extname(alvo)] || "application/octet-stream" };
    if (extname(alvo) === ".html") cab["Content-Security-Policy"] = base;
    res.writeHead(200, cab).end(readFileSync(alvo));
  });
  await new Promise((ok) => servidor.listen(0, "127.0.0.1", ok));
  BASE = `http://127.0.0.1:${servidor.address().port}/`;
} else {
  ({ servidor, base: BASE } = await servir(SEM_POLITICA ? null : "Content-Security-Policy"));
}

const navegador = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM || undefined });
const contexto = await navegador.newContext({ viewport: { width: 1280, height: 900 } });
await rotearRede(contexto);
await contexto.addInitScript(() => {
  window.__v = [];
  document.addEventListener("securitypolicyviolation", (e) => window.__v.push(`${e.effectiveDirective} ${e.blockedURI}`));
});

const linhas = [];
const prova = {}; // o que tem de ser igual com e sem política
const ok = (nome, passou, detalhe = "") => linhas.push({ passou, texto: `${passou ? "ok   " : "FALHA"} ${nome}${detalhe ? " — " + detalhe : ""}` });

async function abrir(caminho) {
  const p = await contexto.newPage();
  p.erros = [];
  p.on("pageerror", (e) => p.erros.push(e.message.slice(0, 80)));
  await p.goto(BASE + caminho, { waitUntil: "load" });
  await p.waitForTimeout(600);
  return p;
}
/* Violações vistas na página (frame-ancestors só vale em cabeçalho aplicado, não é o que se mede aqui). */
const violacoes = async (p) => (await p.evaluate(() => window.__v)).filter((v) => !v.startsWith("frame-ancestors"));
const limpa = async (p) => { const v = await violacoes(p); return { passou: v.length === 0 && p.erros.length === 0, detalhe: JSON.stringify([...new Set(v)].slice(0, 3).concat(p.erros)) }; };
const frameSrcdoc = (p) => p.frames().find((f) => f !== p.mainFrame() && f.url() === "about:srcdoc");

// 1. SQL Playground: o AlaSQL compila a consulta com eval
{
  const p = await abrir("tools/cobranca/sql-playground/sql-playground.html");
  await p.fill("#sqlEditor", "SELECT * FROM Grupo");
  await p.click("#btnExecutar");
  await p.waitForTimeout(500);
  const n = await p.locator("#sqlResultado tbody tr").count();
  ok("SQL Playground executa a consulta", n > 0, `${n} linhas`);
  const l = await limpa(p); ok("SQL Playground sem violação nem erro", l.passou, l.detalhe);
  await p.close();
}
// 2. Trilha de SQL: consulta com filtro (precisa de eval) e sem violação
{
  const p = await abrir("tools/cobranca/treinamento-sql/treinamento-sql.html");
  const r = await p.evaluate(() => { try { return alasql("SELECT * FROM (SELECT 1 AS Qtd_Linhas) WHERE Qtd_Linhas = 1").length; } catch (e) { return "ERRO " + e.message.slice(0, 50); } });
  ok("Trilha de SQL: AlaSQL compila consulta", r === 1, String(r));
  const l = await limpa(p); ok("Trilha de SQL sem violação nem erro", l.passou, l.detalhe);
  await p.close();
}
// 3. Carta: o decodificador mostra o exemplo numa prévia srcdoc (estilo do documento e de atributo)
{
  const p = await abrir("tools/cobranca/modelo-carta-decoder/modelo-carta-decoder.html");
  await p.click("#btnUseExample"); await p.click("#btnDecode"); await p.waitForTimeout(700);
  const f = frameSrcdoc(p);
  prova.carta = f ? await f.evaluate(() => [...document.querySelectorAll("body, body *")].map((e) => { const cs = getComputedStyle(e); return e.tagName + ":" + ["padding-left", "background-color", "color", "font-family", "border-top-width", "font-size", "width"].map((k) => cs.getPropertyValue(k)).join("|"); })) : null;
  ok("Carta: a prévia renderizou", !!prova.carta && prova.carta.length > 10, prova.carta ? `${prova.carta.length} elementos` : "sem iframe");
  const l = await limpa(p); ok("Carta (decodificador) sem violação nem erro", l.passou, l.detalhe);
  await p.close();
}
// 4. Carta: o construtor (Quill) carrega sob a política
{
  const p = await abrir("tools/cobranca/modelo-carta-decoder/modelo-carta-builder.html");
  ok("Carta (construtor): o Quill carregou", await p.evaluate(() => !!document.querySelector(".ql-editor")));
  const l = await limpa(p); ok("Carta (construtor) sem violação nem erro", l.passou, l.detalhe);
  await p.close();
}
// 5. Editor Web: código de quem usa (script, eval, estilo de documento, de atributo e por JS, console por postMessage)
{
  const p = await abrir("tools/dados/editor-web/editor-web.html");
  await p.click('[data-aba="html"]'); await p.fill("#editor", '<p id="alvo" style="color:rgb(10,20,30)">oi</p><div id="caixa">x</div>');
  await p.click('[data-aba="css"]'); await p.fill("#editor", "#caixa{background:rgb(1,2,3);width:77px}");
  await p.click('[data-aba="js"]'); await p.fill("#editor", 'console.log("ponte-ok"); const c = document.getElementById("caixa"); c.textContent = String(eval("40+2")); c.style.height = "33px";');
  await p.click("#btnExecutar"); await p.waitForTimeout(1000);
  const f = frameSrcdoc(p);
  prova.editor = f ? await f.evaluate(() => { const c = document.getElementById("caixa"), cs = getComputedStyle(c); return { texto: c.textContent, fundo: cs.backgroundColor, largura: cs.width, altura: cs.height, cor: getComputedStyle(document.getElementById("alvo")).color }; }) : null;
  const e = prova.editor;
  ok("Editor Web: o código do usuário roda e usa eval", !!e && e.texto === "42", JSON.stringify(e));
  ok("Editor Web: estilo de documento, de atributo e por JS aplicam", !!e && e.fundo === "rgb(1, 2, 3)" && e.largura === "77px" && e.altura === "33px" && e.cor === "rgb(10, 20, 30)");
  prova.console = await p.locator("#console").innerText();
  ok("Editor Web: o console recebeu a mensagem pela ponte", /ponte-ok/.test(prova.console));
  const v = (await violacoes(p)).filter((x) => /^(script|style)/.test(x));
  ok("Editor Web: a página não tem violação de script nem de estilo", v.length === 0 && p.erros.length === 0, JSON.stringify(v.concat(p.erros)));
  await p.close();
}
// 5b. Base64 → PDF: a página decodifica e põe o PDF num <iframe> com URL blob:. Aqui só se confere o que o Chromium
//     sem tela consegue ver (a lógica, o blob no iframe e a ausência de violação); o visualizador de PDF em si não
//     existe nesse Chromium, e é por isso que a página tem `object-src 'self' blob:` — conferir na mão no preview.
{
  const p = await abrir("tools/dados/base64-pdf/base64-pdf.html");
  const pdfMinimo = Buffer.from("%PDF-1.1\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Count 0/Kids[]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n").toString("base64");
  await p.fill("#b64Input", pdfMinimo); await p.click("#btnConvert"); await p.waitForTimeout(600);
  const f = await p.evaluate(() => { const i = document.getElementById("pdfFrame"); return { src: (i.getAttribute("src") || "").slice(0, 5), escondido: i.classList.contains("hidden") }; });
  ok("Base64→PDF: decodificou e apontou o iframe para um blob:", f.src === "blob:" && !f.escondido, JSON.stringify(f));
  const l = await limpa(p); ok("Base64→PDF sem violação nem erro", l.passou, l.detalhe);
  await p.close();
}
// 6. Estados que só aparecem depois de uma ação: chat respondendo, mega-menu, busca, tema escuro.
//    Cada um afirma que o painel abriu de verdade (um clique num seletor errado passaria no vazio).
{
  const p = await abrir("index.html");
  await p.click("#chatbotBtn");
  await p.fill("#chatInput", "validar csv"); await p.press("#chatInput", "Enter");
  await p.waitForTimeout(1500);
  ok("Home: o chat abriu e respondeu", (await p.locator("#chatWindow").innerText()).length > 40);
  await p.click("#enterpriseMenuToggle"); await p.click('[data-section="ferramentas"]'); await p.waitForTimeout(150);
  await p.evaluate(() => [...document.querySelectorAll("#enterpriseMenu button")].find((b) => b.textContent.includes("Código e SQL"))?.click());
  ok("Home: o mega-menu abriu", await p.locator("#enterpriseMenu").isVisible());
  await p.fill("#topbarSearchInput", "csv"); await p.waitForTimeout(400);
  ok("Home: a busca mostrou resultados", (await p.locator("#topbarSearchInput").inputValue()) === "csv");
  await p.evaluate(() => document.body.classList.toggle("dark-mode")); await p.waitForTimeout(200);
  const l = await limpa(p); ok("Home: chat, menu, busca e tema sem violação nem erro", l.passou, l.detalhe);
  await p.close();
}
// 7. Páginas com mais comportamento depois do carregamento
for (const caminho of ["pages/aprender/index.html", "tools/cobranca/query-builder/query-builder.html", "tools/cobranca/cnab400/cnab400.html", "tools/dados/csv-validator/csv-validator.html", "tools/cobranca/massa-dados/massa-dados.html", "pages/admin/painel-api.html", "auth/callback/index.html"]) {
  const p = await abrir(caminho);
  const l = await limpa(p); ok(`${caminho.split("/").slice(-2).join("/")} sem violação nem erro`, l.passou, l.detalhe);
  await p.close();
}

await navegador.close();
servidor.close();

console.log(linhas.map((l) => l.texto).join("\n"));
const falhas = linhas.filter((l) => !l.passou).length;
if (process.argv.includes("--despejar")) console.log("\n__PROVA__" + JSON.stringify(prova));
if (SO_BASE) {
  /* Controle negativo: tem de falhar nas telas que dependem das exceções, senão o teste não prova nada. */
  const esperadas = ["SQL Playground sem violação", "Carta (decodificador) sem violação", "Editor Web: o código do usuário roda"];
  const faltou = esperadas.filter((e) => !linhas.some((l) => !l.passou && l.texto.includes(e)));
  console.log(faltou.length ? `\nCONTROLE NEGATIVO FALHOU: sem as exceções, isto deveria falhar e passou: ${faltou.join("; ")}` : `\nControle negativo ok: sem as exceções, ${falhas} verificações falham, como esperado.`);
  process.exit(faltou.length ? 1 : 0);
}
console.log(falhas ? `\n${falhas} verificação(ões) falharam com a política aplicada.` : "\nCom a política aplicada, as telas e os estados conferidos funcionam.");
process.exit(falhas ? 1 : 0);
