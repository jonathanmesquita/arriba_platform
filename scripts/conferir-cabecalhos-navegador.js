/* Conferência dos cabeçalhos de CSP SEM Node: roda no console do navegador (F12 → Console) do site publicado.
 *
 * Como usar: abra https://arriba.jm.dev.br (ou o preview da Vercel de um PR, logado), aperte F12, vá na aba
 * Console, cole TODO este arquivo e aperte Enter. Se o navegador pedir, digite "allow pasting" antes de colar.
 *
 * O que faz: pede cinco páginas do MESMO site (uma de cada regra do vercel.json) e confere o cabeçalho
 * `content-security-policy` de cada uma: tem de existir, vir uma vez só (duas regras casando aparecem juntas) e ter
 * as marcas da regra certa. É a versão curta de `conferir-cabecalhos.mjs`, que compara o texto inteiro.
 * Se mudar uma regra no vercel.json, ajuste as marcas abaixo.
 */
(async () => {
  const casos = [
    ["index.html", "geral", { tem: ["object-src 'none'"], naoTem: ["'unsafe-eval'", "'unsafe-inline'"] }],
    ["tools/cobranca/sql-playground/sql-playground.html", "SQL", { tem: ["script-src 'self' https://cdn.jsdelivr.net 'unsafe-eval'"], naoTem: ["'unsafe-inline'"] }],
    ["tools/cobranca/modelo-carta-decoder/modelo-carta-decoder.html", "carta", { tem: ["style-src 'self' https://cdn.jsdelivr.net 'unsafe-inline'", "img-src 'self' data: blob: https://placehold.co https:"], naoTem: ["'unsafe-eval'"] }],
    ["tools/dados/base64-pdf/base64-pdf.html", "PDF", { tem: ["object-src 'self' blob:"], naoTem: ["'unsafe-eval'", "'unsafe-inline'"] }],
    ["tools/dados/editor-web/editor-web.html", "Editor Web", { tem: ["script-src 'self' https://cdn.jsdelivr.net 'unsafe-inline' 'unsafe-eval'"], naoTem: [] }]
  ];
  const chave = "content-security-policy";
  let falhas = 0;
  for (const [caminho, regra, { tem, naoTem }] of casos) {
    let linha;
    try {
      const r = await fetch("/" + caminho, { cache: "no-store" });
      const h = r.headers.get(chave);
      if (r.status !== 200) linha = `HTTP ${r.status}`;
      else if (!h) linha = `sem o cabeçalho ${chave}`;
      else if (h.split("default-src").length > 2) linha = "cabeçalho DUPLICADO (duas regras casaram)";
      else {
        const faltam = tem.filter((t) => !h.includes(t)), sobram = naoTem.filter((t) => h.includes(t));
        if (!h.includes("frame-ancestors 'self'")) faltam.push("frame-ancestors 'self'");
        if (faltam.length || sobram.length) linha = `regra errada — falta: [${faltam.join(" | ")}] sobra: [${sobram.join(" | ")}]`;
      }
    } catch (e) { linha = "sem resposta: " + e.message; }
    if (linha) falhas++;
    console.log(`${linha ? "%cFALHA" : "%cok   "} ${regra.padEnd(10)} ${caminho}${linha ? " — " + linha : ""}`, linha ? "color:#c0392b;font-weight:bold" : "color:#2e7d32");
  }
  console.log(falhas ? `%c${falhas} de ${casos.length} divergem do vercel.json — NÃO ligue/mantenha o bloqueio e me mande este resultado.` : `%cTodas as ${casos.length} páginas entregam a política certa.`, falhas ? "color:#c0392b;font-weight:bold" : "color:#2e7d32;font-weight:bold");
})();
