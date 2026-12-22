/* Teste de tela do "Mensagens SOAP: montar, enviar e ler" (tools/dados/soap/).
 *
 * A lógica tem teste próprio (tests/soap.test.mjs); isto prova que a TELA a usa: montar (1.1 e 1.2), validar o
 * formulário, "enviar" ao serviço simulado, ler resposta e Fault, editar o XML à mão e erro de leitura. Roda com a CSP
 * APLICADA (a política do vercel.json), então um script ou estilo em linha esquecido quebra aqui. Também prova que
 * NENHUMA requisição sai para o domínio do serviço de exemplo e que XML colado com marca HTML aparece como texto.
 *
 * Uso (na pasta scripts/): npm run soap      Variáveis: PLAYWRIGHT_CHROMIUM e CDN_LOCAL.
 */
import { chromium } from "playwright";
import { rotearRede, servir } from "./lib-csp.mjs";

const PAGINA = "tools/dados/soap/soap.html";
const { servidor, base: BASE } = await servir("Content-Security-Policy");
const navegador = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM || undefined });

const linhas = [];
const ok = (nome, passou, detalhe = "") => linhas.push({ passou, texto: `${passou ? "ok   " : "FALHA"} ${nome}${!passou && detalhe ? ` — ${detalhe}` : ""}` });
const igual = (nome, obtido, esperado) => ok(nome, JSON.stringify(obtido) === JSON.stringify(esperado), `obtido ${JSON.stringify(obtido)}, esperado ${JSON.stringify(esperado)}`);
const contem = (nome, texto, trecho) => ok(nome, String(texto).includes(trecho), `"${trecho}" não está em ${JSON.stringify(String(texto).slice(0, 160))}`);

const contexto = await navegador.newContext({ viewport: { width: 1280, height: 900 } });
await rotearRede(contexto);
await contexto.addInitScript(() => {
  window.__csp = [];
  document.addEventListener("securitypolicyviolation", (e) => window.__csp.push(`${e.effectiveDirective} ${e.blockedURI}`));
});
const p = await contexto.newPage();
const problemas = [];
const pedidos = [];
p.on("pageerror", (e) => problemas.push(`erro de JavaScript: ${e.message}`));
p.on("request", (r) => pedidos.push(r.url()));
await p.goto(BASE + PAGINA, { waitUntil: "load" });
await p.waitForSelector("#saidaHttp");

const texto = (sel) => p.locator(sel).innerText();
const valor = (sel) => p.locator(sel).inputValue();
const visivel = (sel) => p.locator(sel).isVisible();
const resumo = () => p.evaluate(() => Object.fromEntries([...document.querySelectorAll("#leituraResumo .summary-item")].map((d) => [d.firstChild.textContent, d.lastChild.textContent])));
const linhasDaTabela = () => p.evaluate(() => [...document.querySelectorAll("#tabelaLista tbody tr")].map((tr) => [...tr.cells].map((c) => c.textContent)));

/* ---------- 1. a tela abre pronta, em SOAP 1.1 ---------- */
contem("1.1: a requisição HTTP sai montada (POST + caminho)", await texto("#saidaHttp"), "POST /ServicoParcelas.asmx HTTP/1.1");
contem("1.1: Content-Type text/xml", await texto("#saidaHttp"), "Content-Type: text/xml; charset=utf-8");
contem("1.1: cabeçalho SOAPAction entre aspas", await texto("#saidaHttp"), 'SOAPAction: "http://exemplo.arriba.invalid/parcelas/ConsultarParcelas"');
contem("1.1: o envelope leva o parâmetro", await valor("#envelopeXml"), "<codigoContrato>CT-1001</codigoContrato>");
contem("1.1: namespace do envelope", await valor("#envelopeXml"), 'xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"');
ok("1.1: botão Enviar habilitado", await p.locator("#btnEnviar").isEnabled());

/* ---------- 2. trocar para SOAP 1.2 ---------- */
await p.selectOption("#versao", "1.2");
contem("1.2: Content-Type application/soap+xml com action", await texto("#saidaHttp"), 'Content-Type: application/soap+xml; charset=utf-8; action="http://exemplo.arriba.invalid/parcelas/ConsultarParcelas"');
ok("1.2: o cabeçalho SOAPAction não existe", !(await texto("#saidaHttp")).includes("SOAPAction"));
contem("1.2: namespace do envelope 1.2", await valor("#envelopeXml"), "http://www.w3.org/2003/05/soap-envelope");
await p.selectOption("#versao", "1.1");

/* ---------- 3. enviar ao serviço simulado e ler ---------- */
await p.click("#btnEnviar");
contem("envio: estado diz HTTP 200 e que nenhuma rede foi usada", await texto("#estadoEnvio"), "HTTP 200");
contem("envio: nenhuma rede foi usada (aviso na tela)", await texto("#estadoEnvio"), "Nenhuma rede foi usada");
contem("envio: a resposta HTTP aparece", await texto("#respostaHttp"), "HTTP/1.1 200 OK");
contem("envio: a resposta cai na caixa de leitura", await valor("#respostaXml"), "ConsultarParcelasResponse");
const r1 = await resumo();
igual("leitura: versão e tipo", [r1["Versão do SOAP"], r1["Tipo da mensagem"], r1["Elemento do Body"]], ["1.1", "Operação ou resposta", "ConsultarParcelasResponse"]);
igual("leitura: a lista de parcelas virou tabela (situação 'aberta' = 3 parcelas)", await linhasDaTabela(), [
  ["2", "2027-02-10", "250.00", "aberta"], ["3", "2027-03-10", "250.00", "aberta"], ["4", "2027-04-10", "250.00", "aberta"]]);
igual("leitura: colunas da tabela", await p.evaluate(() => [...document.querySelectorAll("#tabelaLista thead th")].map((th) => th.textContent)), ["Numero", "Vencimento", "Valor", "Situacao"]);
contem("leitura: o XML organizado aparece com recuo", await texto("#leituraXml"), "  <soap:Body>");
ok("leitura: não é Fault, então o quadro de falha fica escondido", !(await visivel("#leituraFalha")));

/* ---------- 4. contrato inexistente → Fault ---------- */
await p.locator('#tabelaParametros tbody tr').nth(0).locator('[data-prop="valor"]').fill("CT-9999");
await p.click("#btnEnviar");
contem("Fault: estado diz HTTP 500", await texto("#estadoEnvio"), "HTTP 500");
ok("Fault: o quadro de falha aparece", await visivel("#leituraFalha"));
const dados = await texto("#leituraFalhaDados");
contem("Fault 1.1: código soap:Client", dados, "soap:Client");
contem("Fault 1.1: mensagem do serviço", dados, 'Contrato "CT-9999" não encontrado.');
contem("Fault: explicação em português", await texto("#leituraFalhaExplica"), "requisição está errada");
contem("Fault: detalhe do serviço", await texto("#leituraFalhaDetalhe"), "<Codigo>404</Codigo>");
igual("Fault: resumo marca como falha", (await resumo())["Tipo da mensagem"], "Fault (falha)");

/* ---------- 5. o mesmo erro em SOAP 1.2 ---------- */
await p.selectOption("#versao", "1.2");
await p.click("#btnEnviar");
const dados12 = await texto("#leituraFalhaDados");
contem("Fault 1.2: código soap12:Sender", dados12, "soap12:Sender");
contem("Fault 1.2: idioma da mensagem", dados12, "pt-BR");
await p.selectOption("#versao", "1.1");

/* ---------- 6. validação do formulário ---------- */
await p.locator('#tabelaParametros tbody tr').nth(1).locator('[data-prop="tipo"]').selectOption("int");
await p.locator('#tabelaParametros tbody tr').nth(1).locator('[data-prop="valor"]').fill("abc");
ok("validação: Enviar desabilitado com valor inválido", await p.locator("#btnEnviar").isDisabled());
contem("validação: mensagem diz o parâmetro e o motivo", await texto("#avisosMontagem"), "não é um número inteiro");
await p.locator('#tabelaParametros tbody tr').nth(1).locator('[data-prop="tipo"]').selectOption("decimal");
await p.locator('#tabelaParametros tbody tr').nth(1).locator('[data-prop="valor"]').fill("150,00");
contem("validação: decimal com vírgula é recusado com a dica do ponto", await texto("#avisosMontagem"), "usa ponto, não vírgula");
await p.locator('#tabelaParametros tbody tr').nth(1).locator("[data-acao=remover]").click();
ok("validação: remover o parâmetro com erro libera o Enviar", await p.locator("#btnEnviar").isEnabled());
igual("validação: sobrou 1 parâmetro", await p.locator("#tabelaParametros tbody tr").count(), 1);
await p.click("#btnAddParametro");
igual("parâmetros: adicionar cria uma linha vazia", await p.locator("#tabelaParametros tbody tr").count(), 2);
ok("parâmetros: a linha vazia (nome em branco) bloqueia o envio", await p.locator("#btnEnviar").isDisabled());
await p.locator('#tabelaParametros tbody tr').nth(1).locator('[data-prop="nome"]').fill("situacao");
await p.locator('#tabelaParametros tbody tr').nth(1).locator('[data-prop="valor"]').fill("paga");
await p.locator('#tabelaParametros tbody tr').nth(0).locator('[data-prop="valor"]').fill("CT-1001");
await p.click("#btnEnviar");
igual("filtro 'paga' devolve uma parcela só (sem tabela; cai nos campos)", [await visivel("#blocoTabela"), await p.locator("#tabelaCampos tbody tr").count()], [false, 5]);

/* ---------- 7. cabeçalho SOAP ---------- */
await p.check("#usarCabecalho");
contem("cabeçalho: o <Header> entra no envelope", await valor("#envelopeXml"), "<Token>token-de-exemplo</Token>");
await p.click("#btnEnviar");
contem("cabeçalho: token certo passa", await texto("#estadoEnvio"), "HTTP 200");
await p.fill("#cabItens", "Token=outro");
await p.click("#btnEnviar");
contem("cabeçalho: token errado vira Fault", await texto("#leituraFalhaDados"), "Token de autenticação inválido");
await p.uncheck("#usarCabecalho");

/* ---------- 8. editar o XML à mão ---------- */
await p.check("#editarXml");
ok("manual: a caixa do envelope libera a edição", await p.locator("#envelopeXml").isEditable());
await p.fill("#envelopeXml", (await valor("#envelopeXml")).replace("</soap:Body>", "</soap:Corpo>"));
await p.click("#btnEnviar");
contem("manual: XML quebrado vira Fault com linha e coluna", await texto("#leituraFalhaDados"), "linha");
contem("manual: o Fault aponta o fechamento errado", await texto("#leituraFalhaDados"), "Esperava </soap:Body>");
await p.uncheck("#editarXml");
ok("manual: desligar volta o envelope gerado", (await valor("#envelopeXml")).includes("</soap:Body>"));

/* ---------- 9. ler uma resposta colada ---------- */
await p.click("#btnRespAtributos");
igual("exemplo com atributos: lido como resposta, com cabeçalho SOAP", [(await resumo())["Cabeçalhos SOAP"], (await resumo())["Elemento do Body"]], ["1", "ObterResumoResponse"]);
igual("exemplo com atributos: a lista de itens vira tabela", await linhasDaTabela(), [["Primeiro item", "2"], ["Segundo item", "5"]]);
await p.click("#btnRespFalha");
ok("exemplo de Fault: o quadro de falha aparece", await visivel("#leituraFalha"));
await p.click("#btnRespOk");
ok("exemplo de sucesso: o quadro de falha some", !(await visivel("#leituraFalha")));

await p.fill("#respostaXml", "<a><b></a>");
await p.click("#btnLer");
contem("erro de leitura: XML malformado diz a linha", await texto("#leituraErro"), "linha 1");
await p.fill("#respostaXml", "<ola/>");
await p.click("#btnLer");
contem("erro de leitura: XML bom que não é SOAP é explicado", await texto("#leituraErro"), "começa em <Envelope>");
await p.fill("#respostaXml", "");
await p.click("#btnLer");
contem("erro de leitura: caixa vazia", await texto("#leituraErro"), "Cole um envelope SOAP");

/* ---------- 10. dado de terceiro entra como texto ---------- */
const malicioso = `<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><R xmlns="urn:x"><Nome><![CDATA[<img src=x onerror="window.__xss=1">]]></Nome></R></s:Body></s:Envelope>`;
await p.fill("#respostaXml", malicioso);
await p.click("#btnLer");
await p.waitForTimeout(150);
igual("segurança: marca HTML do XML não vira elemento nem executa", await p.evaluate(() => [document.querySelectorAll("#leitura img").length, window.__xss === undefined]), [0, true]);
contem("segurança: aparece como texto na tabela de campos", await texto("#tabelaCampos"), '<img src=x onerror="window.__xss=1">');
await p.selectOption("#versao", "1.1");
await p.locator('#tabelaParametros tbody tr').nth(0).locator('[data-prop="valor"]').fill(`<img src=x onerror="window.__xss=2">`);
await p.click("#btnEnviar");
await p.waitForTimeout(150);
igual("segurança: valor digitado que volta no Fault não executa", await p.evaluate(() => [document.querySelectorAll("#leitura img, #secao-montar img").length, window.__xss === undefined]), [0, true]);

/* ---------- 11. nada saiu para o domínio de exemplo; sem erro nem violação de CSP ---------- */
ok("rede: nenhuma requisição para o domínio .invalid do serviço de exemplo", !pedidos.some((u) => u.includes(".invalid")), pedidos.filter((u) => u.includes(".invalid")).join(", "));
igual("CSP: nenhuma violação", await p.evaluate(() => window.__csp), []);
igual("nenhum erro de JavaScript", problemas, []);

/* ---------- 12. celular: sem rolagem lateral ---------- */
await p.setViewportSize({ width: 390, height: 800 });
await p.reload({ waitUntil: "load" });
igual("celular: a página não rola de lado", await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);

await contexto.close();
await navegador.close();
servidor.close();
console.log(linhas.map((l) => l.texto).join("\n"));
const falhas = linhas.filter((l) => !l.passou).length;
console.log(falhas ? `\n${falhas} verificação(ões) falharam.` : `\nTela de mensagens SOAP conferida (${linhas.length} verificações, com a CSP aplicada).`);
process.exit(falhas ? 1 : 0);
