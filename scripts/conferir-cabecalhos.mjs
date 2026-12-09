/* Confere os cabeçalhos de CSP de um site JÁ PUBLICADO contra o `vercel.json`.
 *
 * Por quê: `conferir-csp.mjs` prova que a política funciona, mas o Vercel é quem escolhe qual regra vale para cada
 * endereço (a `source` é path-to-regexp) e isso só se vê no deploy. Ligar a política de verdade sem essa conferência
 * seria às cegas. Este script pede cada página do site publicado e compara o cabeçalho recebido com o que a regra
 * que casa naquele caminho manda entregar — texto igual, e uma única vez (duas regras mandando o mesmo cabeçalho
 * apareceriam juntas, separadas por vírgula).
 *
 * Uso (na pasta scripts/, em máquina com acesso ao site):
 *   node conferir-cabecalhos.mjs https://arriba.jm.dev.br
 *   node conferir-cabecalhos.mjs https://<preview>.vercel.app      (preview protegido por login não responde)
 *   node conferir-cabecalhos.mjs <url> --amostra                    só a home e uma página de cada exceção, mais rápido
 *   node conferir-cabecalhos.mjs <url> --chave Content-Security-Policy-Report-Only   se a política voltar a só reportar
 *
 * Sai com 1 se qualquer página divergir. Não precisa de navegador nem de dependência: só `fetch` do Node 18+.
 */
import { REGRAS_CSP, paginas, politicaDe } from "./lib-csp.mjs";

const args = process.argv.slice(2);
const site = (args.find((a) => /^https?:\/\//.test(a)) || "").replace(/\/$/, "");
const chave = args.includes("--chave") ? args[args.indexOf("--chave") + 1] : "Content-Security-Policy";
const AMOSTRA = [
  "index.html",
  "tools/cobranca/sql-playground/sql-playground.html",
  "tools/cobranca/modelo-carta-decoder/modelo-carta-decoder.html",
  "tools/dados/base64-pdf/base64-pdf.html",
  "tools/dados/editor-web/editor-web.html"
];
if (!site) {
  console.error("Uso: node conferir-cabecalhos.mjs <https://endereço-do-site> [--amostra] [--chave <cabeçalho>]");
  process.exit(2);
}

const lista = args.includes("--amostra") ? AMOSTRA : paginas();
let falhas = 0;
for (const caminho of lista) {
  const esperado = politicaDe(caminho); // sai com erro se a página casar com zero ou duas regras
  let resposta;
  try {
    resposta = await fetch(`${site}/${caminho}`, { redirect: "manual" });
  } catch (erro) {
    console.log(`FALHA ${caminho} — sem resposta: ${erro.cause?.code || erro.message}`);
    falhas++;
    continue;
  }
  /* Fragmento (só o <main>) responde 200 com a meta refresh; o cabeçalho vem igual. 3xx/4xx/5xx não é conferível. */
  if (resposta.status !== 200) {
    console.log(`FALHA ${caminho} — HTTP ${resposta.status}${resposta.status === 401 || resposta.status === 403 ? " (preview protegido por login?)" : ""}`);
    falhas++;
    continue;
  }
  const recebido = resposta.headers.get(chave);
  if (recebido === esperado) {
    console.log(`ok    ${caminho}`);
    continue;
  }
  falhas++;
  if (!recebido) console.log(`FALHA ${caminho} — sem o cabeçalho ${chave}`);
  else if (recebido.split("default-src").length > 2) console.log(`FALHA ${caminho} — o cabeçalho veio DUPLICADO (duas regras casaram): ${recebido.slice(0, 120)}…`);
  else {
    const regra = REGRAS_CSP.find((r) => r.valor === esperado);
    const dif = recebido.split("; ").filter((d) => !esperado.split("; ").includes(d));
    console.log(`FALHA ${caminho} — política diferente da regra ${regra ? regra.source : "?"}; diretivas que divergem: ${dif.join(" | ").slice(0, 160)}`);
  }
}
console.log(falhas ? `\n${falhas} de ${lista.length} página(s) divergem do vercel.json.` : `\nTodas as ${lista.length} páginas entregam o cabeçalho que o vercel.json manda (${chave}).`);
process.exit(falhas ? 1 : 0);
