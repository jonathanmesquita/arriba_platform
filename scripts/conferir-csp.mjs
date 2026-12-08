/* Conferência da política de conteúdo (CSP) do site.
 *
 * O que faz: serve o repositório com a política do `vercel.json` em modo `Report-Only` (nada é bloqueado, tudo é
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
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { RAIZ, rotearRede, servir } from "./lib-csp.mjs";

const BASELINE = join(RAIZ, "scripts", "csp-baseline.json");
/* Pastas que não são páginas do site. `docs` só vale na RAIZ (as imagens do README): `pages/docs/` e
   `tools/…/docs/` são páginas do site e já ficaram de fora da medição por engano. */
const IGNORAR = new Set([".git", "node_modules", "apps", "scripts", ".claude", ".github", "tasks"]);
const DETALHE = process.argv.includes("--detalhe");
const ATUALIZAR = process.argv.includes("--atualizar");

function paginas(dir = RAIZ, achadas = []) {
  for (const nome of readdirSync(dir)) {
    if (IGNORAR.has(nome) || (nome === "docs" && dir === RAIZ)) continue;
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) paginas(caminho, achadas);
    else if (nome.endsWith(".html")) achadas.push(relative(RAIZ, caminho).split(sep).join("/"));
  }
  return achadas.sort();
}

const { servidor, base: BASE } = await servir("Content-Security-Policy-Report-Only");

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

await rotearRede(contexto);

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
