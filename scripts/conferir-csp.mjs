/* Conferência da política de conteúdo (CSP) do site.
 *
 * O que faz: serve o repositório com a política-alvo em modo `Report-Only` (nada é bloqueado, tudo é
 * reportado), abre cada página no Chromium e junta as violações pelo evento `securitypolicyviolation`.
 * É assim que se enxerga, página por página, o que ainda impede ligar a CSP de verdade: `<script>` e
 * `<style>` dentro do HTML, `style="…"`, `eval`, origem que a política não libera.
 *
 * Por que catraca (ratchet): hoje há violações — 25 páginas têm script e estilo dentro do HTML. A
 * `csp-baseline.json` guarda quantas cada página tem. A conferência **falha se uma página passar do seu
 * número** (ou se uma página nova já nascer com violação) e avisa quando o número pode descer. Assim ninguém
 * piora o que falta resolver, e cada página migrada baixa a linha até zero. Quando todas chegarem a zero, a
 * mesma política vai para o `vercel.json` e esta conferência passa a exigir zero.
 *
 * Uso (na pasta scripts/):
 *   npm run csp                 confere contra a linha de base
 *   npm run csp -- --detalhe    lista cada violação (arquivo, linha, trecho)
 *   npm run csp -- --atualizar  grava a linha de base com o que existe agora
 *
 * Em máquina sem acesso ao CDN, aponte CDN_LOCAL como no `conferir-contraste.mjs`. Variáveis:
 * PLAYWRIGHT_CHROMIUM (caminho do Chromium) e CDN_LOCAL (espelho das bibliotecas de CDN).
 */
import { chromium } from "playwright";
import { createServer } from "node:http";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { extname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = resolve(fileURLToPath(new URL("..", import.meta.url)));
const BASELINE = join(RAIZ, "scripts", "csp-baseline.json");
/* Pastas que não são páginas do site. `docs` só vale na RAIZ (as imagens do README): `pages/docs/` e
   `tools/…/docs/` são páginas do site e já ficaram de fora da medição por engano. */
const IGNORAR = new Set([".git", "node_modules", "apps", "scripts", ".claude", ".github", "tasks"]);
const DETALHE = process.argv.includes("--detalhe");
const ATUALIZAR = process.argv.includes("--atualizar");

/* A política-alvo. Origens tiradas do que o site de fato chama (ver "CSP completa" no backlog). */
const POLITICA = [
  "default-src 'self'",
  "script-src 'self' https://cdn.jsdelivr.net",
  "style-src 'self' https://cdn.jsdelivr.net",
  "font-src 'self' https://cdn.jsdelivr.net data:",
  "img-src 'self' data: blob: https://placehold.co",
  "connect-src 'self' https://api.arriba.jm.dev.br https://dns.google https://cloudflare-dns.com " +
    "https://api.ipify.org https://api64.ipify.org https://api.openai.com https://api.anthropic.com " +
    "https://generativelanguage.googleapis.com http://localhost:11434",
  "frame-src 'self' blob: data:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'"
].join("; ");

const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon",
  ".webp": "image/webp", ".gif": "image/gif", ".jpg": "image/jpeg", ".woff2": "font/woff2" };

function paginas(dir = RAIZ, achadas = []) {
  for (const nome of readdirSync(dir)) {
    if (IGNORAR.has(nome) || (nome === "docs" && dir === RAIZ)) continue;
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) paginas(caminho, achadas);
    else if (nome.endsWith(".html")) achadas.push(relative(RAIZ, caminho).split(sep).join("/"));
  }
  return achadas.sort();
}

/* Servidor próprio: precisa mandar o cabeçalho, e o `python -m http.server` não manda. */
const servidor = createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  let alvo = resolve(join(RAIZ, decodeURIComponent(url.pathname)));
  if (!alvo.startsWith(RAIZ) || !existsSync(alvo)) { res.writeHead(404).end(); return; }
  if (statSync(alvo).isDirectory()) alvo = join(alvo, "index.html");
  if (!existsSync(alvo)) { res.writeHead(404).end(); return; }
  const cab = { "Content-Type": TIPOS[extname(alvo)] || "application/octet-stream" };
  if (extname(alvo) === ".html") cab["Content-Security-Policy-Report-Only"] = POLITICA;
  res.writeHead(200, cab).end(readFileSync(alvo));
});
await new Promise((ok) => servidor.listen(0, "127.0.0.1", ok));
const BASE = `http://127.0.0.1:${servidor.address().port}/`;

const navegador = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM || undefined });
const contexto = await navegador.newContext({ viewport: { width: 1280, height: 900 } });
await contexto.addInitScript(() => {
  window.__csp = [];
  document.addEventListener("securitypolicyviolation", (e) => {
    window.__csp.push({
      diretiva: e.effectiveDirective, bloqueado: e.blockedURI, arquivo: e.sourceFile, linha: e.lineNumber,
      trecho: (e.sample || "").slice(0, 70)
    });
  });
});

/* CDN servido do espelho local quando CDN_LOCAL existe; o que for de fora do site e do CDN é cortado
   (a violação de CSP é decidida antes da rede, então cortar não muda o resultado e evita esperar). */
const CDN = "https://cdn.jsdelivr.net/npm/";
await contexto.route(/^https?:\/\/(?!127\.0\.0\.1)/, (rota) => {
  const url = rota.request().url();
  if (process.env.CDN_LOCAL && url.startsWith(CDN)) {
    const arquivo = join(process.env.CDN_LOCAL, decodeURIComponent(new URL(url).pathname.replace(/^\/npm\//, "")));
    if (existsSync(arquivo)) return rota.fulfill({ path: arquivo });
  }
  return rota.abort();
});

const resultado = {};
for (const caminho of paginas()) {
  const p = await contexto.newPage();
  const erros = [];
  p.on("pageerror", (e) => erros.push(e.message));
  try {
    await p.goto(BASE + caminho, { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(700);
    const url = new URL(p.url());
    // Trecho (só o <main>): a <meta refresh> leva para a home com a rota. A violação dele é a da home, que já
    // é medida na própria vez; contar de novo por trecho multiplicaria o mesmo número por nove.
    if (url.pathname !== "/" + caminho && !(url.pathname === "/" && caminho === "index.html")) {
      resultado[caminho] = { lista: [], trecho: true };
    } else {
      resultado[caminho] = { lista: await p.evaluate(() => window.__csp || []) };
    }
  } catch (erro) {
    resultado[caminho] = { lista: [], erro: erro.message };
  }
  await p.close();
}
await navegador.close();
servidor.close();

/* Violação do mesmo tipo, no mesmo lugar, conta uma vez: um <style> dá uma ocorrência por regra aplicada
   em alguns navegadores, e o que importa é "quantos blocos faltam migrar". */
function resumo(lista) {
  const vistas = new Map();
  for (const v of lista) {
    const chave = `${v.diretiva}|${v.bloqueado}|${v.linha}|${v.trecho}`;
    if (!vistas.has(chave)) vistas.set(chave, v);
  }
  return [...vistas.values()];
}

const contagem = {};
const porDiretiva = {};
for (const [pagina, r] of Object.entries(resultado)) {
  const v = resumo(r.lista);
  if (v.length) contagem[pagina] = v.length;
  for (const x of v) porDiretiva[x.diretiva] = (porDiretiva[x.diretiva] || 0) + 1;
  if (DETALHE && v.length) {
    console.log(`\n${pagina}`);
    for (const x of v) console.log(`  ${x.diretiva.padEnd(18)} ${String(x.bloqueado).slice(0, 40).padEnd(40)} ${x.arquivo ? x.arquivo.split("/").pop() : ""}:${x.linha}  ${x.trecho}`);
  }
}
const total = Object.values(contagem).reduce((a, b) => a + b, 0);
const trechos = Object.values(resultado).filter((r) => r.trecho).length;
console.log(`\n${Object.keys(resultado).length} páginas (${trechos} são trechos medidos pela home) · ${Object.keys(contagem).length} com violação · ${total} violações`);
console.log("por diretiva:", JSON.stringify(porDiretiva));

if (ATUALIZAR) {
  writeFileSync(BASELINE, JSON.stringify({ total, paginas: contagem }, null, 2) + "\n");
  console.log(`linha de base gravada em scripts/csp-baseline.json (${total} violações)`);
  process.exit(0);
}

const base = existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, "utf8")).paginas : {};
const pioraram = Object.entries(contagem).filter(([p, n]) => n > (base[p] || 0));
const melhoraram = Object.keys(base).filter((p) => (contagem[p] || 0) < base[p]);
if (melhoraram.length) console.log(`\nMelhorou em ${melhoraram.length} página(s): rode \`npm run csp -- --atualizar\` para baixar a linha de base.`);
if (pioraram.length) {
  console.error("\nVIOLAÇÃO NOVA (acima da linha de base):");
  for (const [p, n] of pioraram) console.error(`  ${p}: ${n} (base ${base[p] || 0}) — rode com --detalhe para ver onde`);
  console.error("Ferramenta ou página nova nasce sem <script>/<style> dentro do HTML e sem style=\"…\".");
  process.exit(1);
}
console.log("Sem violação acima da linha de base.");
