/* Peças comuns das duas conferências de CSP (`conferir-csp.mjs` e `conferir-csp-aplicada.mjs`): a política vem do
 * `vercel.json`, o servidor local manda o cabeçalho, e o CDN é servido do espelho local quando CDN_LOCAL existe.
 */
import { createServer } from "node:http";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const RAIZ = resolve(fileURLToPath(new URL("..", import.meta.url)));

/* A política vem do `vercel.json` — a mesma que o Vercel publica —, e não de uma cópia aqui: assim a conferência
   mede o que vai para o ar, com as exceções por caminho (as duas telas de SQL precisam de `'unsafe-eval'`, as de
   carta de `style-src 'unsafe-inline'`, o Editor Web roda código de quem usa). O Vercel combina as regras que
   casam com a página e não dá para provar daqui qual vence quando duas dizem a mesma coisa, então cada página
   tem de casar com **exatamente uma** regra de `Content-Security-Policy-Report-Only`: as `source` são
   exclusivas e esta conferência falha se uma página casar com zero ou com duas. Só entendemos `source` feita
   de texto e grupos de expressão regular (o que o arquivo usa), não `:parametro` nem `*` do path-to-regexp. */
export const REGRAS_CSP = JSON.parse(readFileSync(join(RAIZ, "vercel.json"), "utf8")).headers
  .map((r) => ({ source: r.source, valor: (r.headers.find((h) => h.key === "Content-Security-Policy-Report-Only") || {}).value }))
  .filter((r) => r.valor)
  .map((r) => ({ ...r, regex: new RegExp(`^${r.source}$`) }));

export function politicaDe(caminho) {
  const url = "/" + caminho;
  const urls = caminho === "index.html" ? [url, "/"] : [url];
  const casam = REGRAS_CSP.filter((r) => urls.some((u) => r.regex.test(u)));
  if (casam.length !== 1) {
    console.error(`ERRO: ${caminho} casa com ${casam.length} regras de Content-Security-Policy-Report-Only no vercel.json (tem de ser 1).`);
    process.exit(2);
  }
  return casam[0].valor;
}

const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon",
  ".webp": "image/webp", ".gif": "image/gif", ".jpg": "image/jpeg", ".woff2": "font/woff2" };

/* Servidor próprio: precisa mandar o cabeçalho, e o `python -m http.server` não manda. `cabecalho` é o nome do
   cabeçalho de CSP a mandar (`Content-Security-Policy-Report-Only` mede; `Content-Security-Policy` aplica de
   verdade) ou `null` para não mandar nenhum (referência). */
export async function servir(cabecalho) {
  const servidor = createServer((req, res) => {
    const url = new URL(req.url, "http://x");
    let alvo = resolve(join(RAIZ, decodeURIComponent(url.pathname)));
    if (!alvo.startsWith(RAIZ) || !existsSync(alvo)) { res.writeHead(404).end(); return; }
    if (statSync(alvo).isDirectory()) alvo = join(alvo, "index.html");
    if (!existsSync(alvo)) { res.writeHead(404).end(); return; }
    const cab = { "Content-Type": TIPOS[extname(alvo)] || "application/octet-stream" };
    if (cabecalho && extname(alvo) === ".html") cab[cabecalho] = politicaDe(relative(RAIZ, alvo).split(sep).join("/"));
    res.writeHead(200, cab).end(readFileSync(alvo));
  });
  await new Promise((ok) => servidor.listen(0, "127.0.0.1", ok));
  return { servidor, base: `http://127.0.0.1:${servidor.address().port}/` };
}

/* Tudo que não é o servidor local nem o CDN é cortado; o CDN sai do espelho local quando CDN_LOCAL existe e, sem
   ele, da rede. Cortar o resto não muda o que é medido: a violação de CSP é decidida antes da rede. */
export async function rotearRede(contexto) {
  const CDN = "https://cdn.jsdelivr.net/npm/";
  await contexto.route(/^https?:\/\/(?!127\.0\.0\.1)/, (rota) => {
    const url = rota.request().url();
    if (url.startsWith(CDN)) {
      if (process.env.CDN_LOCAL) {
        const arquivo = join(process.env.CDN_LOCAL, decodeURIComponent(new URL(url).pathname.replace(/^\/npm\//, "")));
        if (existsSync(arquivo)) return rota.fulfill({ path: arquivo });
      }
      return rota.continue(); // sem espelho, vai ao CDN de verdade (o CI tem rede; AlaSQL e Quill precisam carregar)
    }
    return rota.abort();
  });
}

/* Pastas que não são páginas do site. `docs` só vale na RAIZ (as imagens do README): `pages/docs/` e
   `tools/…/docs/` são páginas do site e já ficaram de fora da medição por engano. */
const IGNORAR = new Set([".git", "node_modules", "apps", "scripts", ".claude", ".github", "tasks"]);
export function paginas(dir = RAIZ, achadas = []) {
  for (const nome of readdirSync(dir)) {
    if (IGNORAR.has(nome) || (nome === "docs" && dir === RAIZ)) continue;
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) paginas(caminho, achadas);
    else if (nome.endsWith(".html")) achadas.push(relative(RAIZ, caminho).split(sep).join("/"));
  }
  return achadas.sort();
}

