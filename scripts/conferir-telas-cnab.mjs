/* Conferência de tela dos geradores de CNAB (400 e 240).
 *
 * Os testes de lógica (npm test) provam as regras; esta prova que a TELA as usa: que um banco
 * novo ou um exemplo errado não deixa o gerador quebrado sem ninguém ver. O que ela cobre:
 *   - para cada banco, direção e tipo de lote: "Preencher com exemplo" + "Gerar" dá arquivo sem
 *     erro, com linhas do tamanho certo, e o download sai igual à prévia;
 *   - formulário vazio: erro em cada campo obrigatório, resumo com atalho, foco no primeiro,
 *     download bloqueado;
 *   - correção ao vivo: letra num campo de valor marca o campo na hora; corrigir limpa a mensagem
 *     e o item do resumo; erro em campo opcional recolhido abre o bloco;
 *   - "Como preencher": abre, filtra, fecha com Esc.
 *
 * Uso (com o site servido em BASE, padrão http://localhost:8899/):
 *   cd scripts && npm run telas
 * Variáveis: BASE e PLAYWRIGHT_CHROMIUM. Não depende do CDN: só o comportamento é medido. */
import { chromium } from "playwright";
import { readFileSync } from "node:fs";

const BASE = process.env.BASE || "http://localhost:8899/";
const navegador = await chromium.launch(
  process.env.PLAYWRIGHT_CHROMIUM ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM } : {}
);

let falhas = 0;
const confere = (nome, condicao, detalhe = "") => {
  console.log(`${condicao ? "ok " : "FALHOU"}  ${nome}${!condicao && detalhe ? ` — ${detalhe}` : ""}`);
  if (!condicao) falhas++;
};

async function novaPagina(caminho) {
  const pagina = await navegador.newPage({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  pagina.setDefaultTimeout(8000);
  const erros = [];
  pagina.on("pageerror", (e) => { const t = (e.stack || e.message).split("\n").slice(0, 3).join(" ← "); if (!erros.includes(t)) erros.push(t); });
  await pagina.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => r.abort());
  await pagina.goto(BASE + caminho);
  await pagina.waitForTimeout(500);
  return { pagina, erros };
}

async function baixar(pagina, botao) {
  const [download] = await Promise.all([pagina.waitForEvent("download"), pagina.click(botao)]);
  return { nome: download.suggestedFilename(), texto: readFileSync(await download.path(), "latin1") };
}
const linhasDe = (texto) => texto.split(/\r?\n/).filter((l) => l.length);

/* ------------------------------------------------------------------ CNAB 400 */
{
  const { pagina: p, erros } = await novaPagina("tools/cobranca/cnab400/cnab400.html");

  confere("400: abre pronto (modo Gerar, botão de baixar desabilitado)",
    await p.isVisible("#btnGenerate") && await p.isDisabled("#btnDownload"));

  // --- formulário vazio
  await p.click("#btnGenerate");
  await p.waitForTimeout(250);
  const itens = await p.locator("#genProblemas li.erro").count();
  confere("400: gerar vazio lista um erro por campo obrigatório", itens > 0, `itens=${itens}`);
  confere("400: gerar vazio marca os campos (aria-invalid)", await p.locator('[aria-invalid="true"]').count() === itens);
  confere("400: gerar vazio mantém o download bloqueado", await p.isDisabled("#btnDownload"));
  const primeiro = await p.evaluate(() => document.activeElement?.id || document.activeElement?.dataset?.k);
  confere("400: o foco vai para o primeiro campo com erro", Boolean(primeiro) && await p.evaluate(() => document.activeElement?.getAttribute("aria-invalid") === "true"));

  // atalho do resumo
  await p.locator("#genProblemas li.erro button").nth(3).click();
  confere("400: item do resumo leva o foco ao campo", await p.evaluate(() => document.activeElement?.getAttribute("aria-invalid") === "true"));

  // --- exemplo + correção ao vivo
  await p.click("#btnExemplo");
  await p.waitForTimeout(200);
  confere("400: exemplo limpa as marcas e esconde o resumo", await p.locator('[aria-invalid="true"]').count() === 0 && await p.isHidden("#genProblemas"));
  const progresso = (await p.locator("#genProgresso").textContent()).replace(/\s+/g, " ");
  const m = progresso.match(/(\d+) de (\d+)/);
  confere("400: contador mostra todos os obrigatórios preenchidos", Boolean(m) && m[1] === m[2], progresso);

  const valor = p.locator('[data-k="valorTitulo"]').first();
  await valor.fill("12A,50");
  await valor.blur();
  confere("400: letra no valor marca o campo na hora, com mensagem", await valor.getAttribute("aria-invalid") === "true" && /valor/i.test(await p.locator('[data-k="valorTitulo"] + .erro-campo').first().textContent()));
  await p.click("#btnGenerate");
  await p.waitForTimeout(250);
  confere("400: com erro digitado o arquivo não é gerado", await p.isDisabled("#btnDownload") && await p.locator("#genProblemas li.erro").count() === 1);
  await valor.fill("1250,00");
  await valor.blur();
  confere("400: corrigir o campo apaga a mensagem e o item do resumo",
    await valor.getAttribute("aria-invalid") === null && await p.locator('[data-k="valorTitulo"] + .erro-campo').count() === 0 && await p.locator("#genProblemas li.erro").count() === 0);

  // --- CPF/CNPJ do pagador: dígito errado é AVISO junto do campo, e não bloqueia o arquivo
  // (o "tipo de inscrição" é opcional e mora no bloco recolhido; sem ele não se sabe se é CPF ou CNPJ)
  const tipoInsc = p.locator('[data-k="codInscPagador"]').first();
  const numInsc = p.locator('[data-k="numInscPagador"]').first();
  if (await tipoInsc.count() && await numInsc.count()) {
    const definir = async (loc, valor) => {
      await loc.evaluate((el) => el.closest("details")?.setAttribute("open", ""));
      if (await loc.evaluate((el) => el.tagName) === "SELECT") await loc.selectOption(valor);
      else await loc.fill(valor);
      await loc.blur();
    };
    const original = await numInsc.inputValue();
    const errado = original.slice(0, -1) + String((Number(original.at(-1)) + 1) % 10);
    const nota = () => p.locator('[data-k="numInscPagador"] + .erro-campo');
    await definir(tipoInsc, "01");
    await definir(numInsc, errado);
    confere("400: CPF com dígito errado mostra aviso junto do campo, sem marcar como erro",
      /dígitos verificadores/.test(await nota().first().textContent().catch(() => "")) && await numInsc.getAttribute("aria-invalid") === null);
    await p.click("#btnGenerate");
    await p.waitForTimeout(250);
    confere("400: o aviso do documento não bloqueia o download", await p.isEnabled("#btnDownload"));
    await definir(tipoInsc, "99");
    confere("400: trocar o tipo para um que não conferimos (99) tira o aviso", await nota().count() === 0);
    await definir(tipoInsc, "01");
    confere("400: voltar ao tipo 01 traz o aviso de volta", await nota().count() === 1);
    await definir(numInsc, original);
    confere("400: corrigir o número tira o aviso", await nota().count() === 0);
  }

  // --- erro em campo opcional recolhido abre o bloco
  const opcional = p.locator("details.opcionais [data-k]").first();
  if (await opcional.count()) {
    // Preenchido sem abrir o bloco: é o que acontece com um campo que a pessoa já deixou recolhido.
    const preencher = (valor) => opcional.evaluate((el, v) => {
      el.closest("details").open = false;
      el.value = v;
      el.dispatchEvent(new Event("change", { bubbles: true }));
    }, valor);
    await preencher("Ç".repeat(60));
    await p.click("#btnGenerate");
    await p.waitForTimeout(250);
    const aberto = await opcional.evaluate((el) => el.closest("details").open);
    const temErro = await opcional.getAttribute("aria-invalid") === "true";
    // Só exige abrir se aquele campo realmente deu erro (aviso não abre o bloco).
    confere("400: erro em campo opcional recolhido abre o bloco", !temErro || aberto);
    await preencher("");
  }

  // --- "Como preencher"
  await p.click("#btnComoPreencher");
  await p.waitForSelector("#helpPanel[open]");
  const todos = await p.locator("#helpPanelBody .help-campo:visible").count();
  await p.check("#helpSoObrig");
  const soObrig = await p.locator("#helpPanelBody .help-campo:visible").count();
  confere("Como preencher: 'só obrigatórios' esconde os opcionais", todos > 0 && soObrig > 0 && soObrig < todos, `${soObrig} de ${todos}`);
  await p.fill("#helpFiltro", "zzzz-nao-existe");
  confere("Como preencher: busca sem resultado mostra a mensagem", await p.isVisible("#helpVazio"));
  // No campo de busca o primeiro Esc limpa o texto (comportamento do navegador); o segundo fecha.
  await p.keyboard.press("Escape");
  await p.fill("#helpFiltro", "");
  await p.locator("#helpPanelBody").click({ position: { x: 5, y: 5 } });
  await p.keyboard.press("Escape");
  confere("Como preencher: Esc fecha", await p.locator("#helpPanel[open]").count() === 0);

  confere("400: nenhum erro de JavaScript na tela", erros.length === 0, erros.join(" | "));
  await p.close();
}

/* ------------------------------------- CNAB 400: todo banco, toda direção */
{
  const { pagina: p, erros } = await novaPagina("tools/cobranca/cnab400/cnab400.html");
  const bancos = await p.$$eval("#bankSelect option", (os) => os.filter((o) => o.value).map((o) => ({ valor: o.value, nome: o.textContent.trim() })));
  confere("400: há bancos para testar", bancos.length >= 5, `${bancos.length}`);
  for (const banco of bancos) {
    await p.selectOption("#bankSelect", banco.valor);
    await p.waitForTimeout(150);
    const direcoes = await p.$$eval("#direcaoSelect option", (os) => os.filter((o) => o.value && !o.disabled).map((o) => o.value));
    for (const direcao of direcoes) {
      await p.selectOption("#direcaoSelect", direcao);
      await p.waitForTimeout(150);
      if (await p.isEnabled("#btnModeGenerator")) await p.click("#btnModeGenerator");
      await p.waitForSelector("#btnExemplo");
      await p.click("#btnExemplo");
      await p.click("#btnGenerate");
      await p.waitForTimeout(250);
      const rotulo = `400 ${banco.nome} ${direcao}`;
      const resumoErros = await p.locator("#genProblemas li.erro").count();
      const baixavel = await p.isEnabled("#btnDownload");
      confere(`${rotulo}: exemplo gera arquivo sem erro e libera o download`, resumoErros === 0 && baixavel, `erros=${resumoErros}`);
      if (!baixavel) continue;
      const previa = linhasDe(await p.locator("#genPreview").textContent());
      const tamanhos = [...new Set(previa.map((l) => l.length))];
      const { nome, texto } = await baixar(p, "#btnDownload");
      // O download termina com CRLF + 0x1A (marca de fim de arquivo que os bancos esperam no 400).
      const terminaComo = texto.endsWith("\r\n\x1a");
      const baixadas = linhasDe(texto.replace(/\x1a/g, ""));
      confere(`${rotulo}: todas as linhas têm o mesmo tamanho (${tamanhos.join("/")}) e o download é igual à prévia, com o fim de arquivo`,
        tamanhos.length === 1 && (tamanhos[0] === 400 || tamanhos[0] === 444) && terminaComo && baixadas.join("\n") === previa.join("\n"), `${nome}`);
    }
  }
  confere("400 (todos os bancos): nenhum erro de JavaScript", erros.length === 0, erros.join(" | "));
  await p.close();
}

/* ------------------------------------------------------------------ CNAB 240 */
{
  const { pagina: p, erros } = await novaPagina("tools/cobranca/cnab240/cnab240.html");
  const layouts = await p.$$eval("#layout240 option", (os) => os.filter((o) => o.value).map((o) => ({ valor: o.value, nome: o.textContent.trim() })));
  confere("240: há layouts para testar", layouts.length >= 2, `${layouts.length}`);

  for (const layout of layouts) {
    await p.selectOption("#layout240", layout.valor);
    await p.waitForTimeout(150);
    const direcoes = await p.$$eval("#direcao240 option", (os) => os.filter((o) => o.value && !o.disabled).map((o) => o.value));
    for (const direcao of direcoes) {
      await p.selectOption("#direcao240", direcao);
      await p.waitForTimeout(150);
      await p.click('#modos240 [data-modo="gerar"]');
      const tipos = await p.isVisible("#tipoLote240")
        ? await p.$$eval("#tipoLote240 option", (os) => os.map((o) => o.value))
        : [null];
      for (const tipo of tipos) {
        if (tipo !== null) { await p.selectOption("#tipoLote240", tipo); await p.waitForTimeout(150); }
        const rotulo = `240 ${layout.nome} ${direcao}${tipo !== null ? ` lote ${tipo}` : ""}`;

        // vazio: erro por campo, resumo e download bloqueado
        await p.click("#geradorRaiz .btn-red-arriba");
        await p.waitForTimeout(200);
        const vazio = await p.locator(".resumo-validacao li.erro").count();
        confere(`${rotulo}: gerar vazio aponta os campos e bloqueia o download`,
          vazio > 0 && await p.locator("#geradorRaiz .btn-dark-arriba").isDisabled(), `erros=${vazio}`);

        await p.click('#geradorRaiz button:has-text("Preencher com exemplo")');
        await p.click("#geradorRaiz .btn-red-arriba");
        await p.waitForTimeout(300);
        const erro = await p.locator(".resumo-validacao li.erro").count();
        const baixavel = await p.locator("#geradorRaiz .btn-dark-arriba").isEnabled();
        confere(`${rotulo}: exemplo gera arquivo sem erro e libera o download`, erro === 0 && baixavel, `erros=${erro}`);
        if (!baixavel) continue;
        const previa = linhasDe(await p.locator("#geradorRaiz pre").textContent());
        const { texto } = await baixar(p, "#geradorRaiz .btn-dark-arriba");
        const baixadas = linhasDe(texto);
        confere(`${rotulo}: todas as ${previa.length} linhas têm 240 posições e o download é igual à prévia`,
          previa.every((l) => l.length === 240) && baixadas.join("\n") === previa.join("\n"));
      }
    }
  }

  // correção ao vivo no 240
  await p.selectOption("#layout240", layouts[0].valor);
  await p.selectOption("#direcao240", "remessa");
  await p.click('#modos240 [data-modo="gerar"]');
  await p.click('#geradorRaiz button:has-text("Preencher com exemplo")');
  const valor240 = p.locator('#geradorRaiz [data-k="valorTitulo"], #geradorRaiz [id$="_valorTitulo"], #geradorRaiz [data-k*="valor" i]').first();
  if (await valor240.count()) {
    await valor240.fill("12A,50");
    await valor240.blur();
    confere("240: letra num campo de valor marca o campo na hora", await valor240.getAttribute("aria-invalid") === "true");
    await valor240.fill("1250,00");
    await valor240.blur();
    confere("240: corrigir o campo apaga a marca", await valor240.getAttribute("aria-invalid") === null);
  }
  confere("240: nenhum erro de JavaScript na tela", erros.length === 0, erros.join(" | "));
  await p.close();
}

await navegador.close();
if (falhas) { console.error(`\n${falhas} conferência(s) falharam.`); process.exit(1); }
console.log("\nTelas dos geradores de CNAB conferidas.");
