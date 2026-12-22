// Testes da lógica de "Mensagens SOAP" (tools/dados/soap/soap-logica.js): leitor de XML, envelope 1.1/1.2,
// requisição HTTP, leitura de resposta e Fault, e o serviço simulado. Sem DOM, sem rede.
import test from "node:test";
import assert from "node:assert/strict";
import * as S from "../../tools/dados/soap/soap-logica.js";
import { configExemplo, enviarAoSimulado, respostaComAtributos, respostaDeFalha, respostaDeSucesso } from "../../tools/dados/soap/soap-exemplos.js";

const lerOk = (xml) => S.lerXml(xml);
const erroXml = (xml) => { try { S.lerXml(xml); } catch (e) { return e; } return null; };

/* ---------- escape e nomes ---------- */

test("escaparXml troca os cinco caracteres especiais, e só eles", () => {
  assert.equal(S.escaparXml(`a<b>&"c'd`), "a&lt;b&gt;&amp;&quot;c&apos;d");
  assert.equal(S.escaparXml("ação — ç"), "ação — ç");
  assert.equal(S.escaparXml(null), "");
});

test("nomeXmlValido: letras, dígitos, _ . -; sem espaço, sem prefixo, sem começar por dígito", () => {
  for (const ok of ["ConsultarParcelas", "_x", "codigo-contrato", "a.b", "ação"]) assert.equal(S.nomeXmlValido(ok), true, ok);
  for (const ruim of ["", "1abc", "a b", "a:b", "a>b", "a/b", "-a", "<x"]) assert.equal(S.nomeXmlValido(ruim), false, ruim);
});

test("bytesUtf8 conta bytes, não caracteres (Content-Length)", () => {
  assert.equal(S.bytesUtf8("abc"), 3);
  assert.equal(S.bytesUtf8("ação"), 6);
  assert.equal(S.bytesUtf8("€"), 3);
});

/* ---------- leitor de XML ---------- */

test("lerXml: elementos, texto, atributos e declaração", () => {
  const r = lerOk(`<?xml version="1.0" encoding="utf-8"?>\n<a x="1" y='dois'><b>texto</b><c/></a>`);
  assert.equal(r.nome, "a");
  assert.deepEqual(r.atributos.map((a) => [a.nome, a.valor]), [["x", "1"], ["y", "dois"]]);
  assert.deepEqual(r.filhos.map((f) => f.local), ["b", "c"]);
  assert.equal(r.filhos[0].texto, "texto");
});

test("lerXml: namespaces — prefixo, padrão herdado, redeclaração e atributo sem prefixo sem namespace", () => {
  const r = lerOk(`<p:a xmlns:p="urn:p" xmlns="urn:d" at="1" p:at2="2"><b><c xmlns="urn:outro"/></b><p:d/></p:a>`);
  assert.equal(r.uri, "urn:p");
  assert.equal(r.filhos[0].uri, "urn:d");
  assert.equal(r.filhos[0].filhos[0].uri, "urn:outro");
  assert.equal(r.filhos[1].uri, "urn:p");
  assert.equal(r.atributos.find((a) => a.local === "at").uri, "");
  assert.equal(r.atributos.find((a) => a.local === "at2").uri, "urn:p");
  assert.equal(lerOk(`<a xmlns="urn:d"><b xmlns=""/></a>`).filhos[0].uri, "");
});

test("lerXml: entidades, referências de caractere, CDATA e comentários", () => {
  const r = lerOk(`<a>x &lt;&gt;&amp;&quot;&apos; &#65;&#x42; <!-- ignora --><![CDATA[<b> & ]]></a>`);
  assert.equal(r.texto, `x <>&"' AB <b> & `);
});

test("lerXml: texto com acento e emoji passa inteiro", () => {
  assert.equal(lerOk("<a>ação 😀</a>").texto, "ação 😀");
});

test("lerXml: BOM no começo é ignorado", () => {
  assert.equal(lerOk("\uFEFF<a/>").nome, "a");
});

test("lerXml: erro diz a linha e a coluna", () => {
  const e = erroXml(`<a>\n  <b>\n  </c>\n</a>`);
  assert.ok(e instanceof S.ErroXml);
  assert.equal(e.linha, 3);
  assert.equal(e.coluna, 3);
  assert.match(e.detalhe, /Esperava <\/b>, mas encontrou <\/c>/);
});

test("lerXml: recusa o que não está bem formado", () => {
  const casos = {
    "": /vazio/,
    "texto solto": /elemento raiz/,
    "<a>": /não foi fechado/,
    "<a><b></a>": /Esperava <\/b>/,
    "<a/><b/>": /depois do elemento raiz/,
    '<a x="1" x="2"/>': /repetido/,
    "<a x=1/>": /entre aspas/,
    '<a x="<"/>': /não pode conter/,
    "<a>1 & 2</a>": /solto/,
    "<a>&nbsp;</a>": /desconhecida/,
    "<a>&#0;</a>": /inválida/,
    "<x:a/>": /não tem namespace declarado/,
    '<a x:y="1"/>': /não tem namespace declarado/,
    "<a><![CDATA[x</a>": /CDATA sem o fechamento/,
    "<a><!-- x</a>": /Comentário sem o fechamento/,
    "<a><!X></a>": /Declaração/,
    "<a b></a>": /precisa de "="/,
    '<a b="1"c="2"/>': /Falta um espaço/,
    "<1a/>": /Nome de elemento inválido/
  };
  for (const [xml, esperado] of Object.entries(casos)) {
    const e = erroXml(xml);
    assert.ok(e instanceof S.ErroXml, `deveria falhar: ${JSON.stringify(xml)}`);
    assert.match(e.detalhe, esperado, JSON.stringify(xml));
  }
});

test("lerXml: DOCTYPE e ENTITY são recusados (XXE e bilhão de risadas)", () => {
  const xxe = `<?xml version="1.0"?>\n<!DOCTYPE a [<!ENTITY x SYSTEM "file:///etc/passwd">]>\n<a>&x;</a>`;
  assert.match(erroXml(xxe).detalhe, /DOCTYPE\/ENTITY não é aceito/);
  assert.match(erroXml("<!doctype a><a/>").detalhe, /DOCTYPE/);
  assert.match(erroXml(`<a>&x;</a>`).detalhe, /desconhecida/);
});

test("lerXml: limites de profundidade, de elementos e de tamanho", () => {
  assert.match(erroXml("<a>".repeat(70) + "</a>".repeat(70)).detalhe, /aninhados demais/);
  assert.equal(S.lerXml("<a>".repeat(60) + "</a>".repeat(60)).nome, "a");
  assert.throws(() => S.lerXml(`<a>${"<b/>".repeat(50)}</a>`, { maxNos: 10 }), (e) => e instanceof S.ErroXml && /Elementos demais/.test(e.detalhe));
  assert.match(erroXml("<a>" + "x".repeat(2_000_001) + "</a>").detalhe, /grande demais/);
});

test("serializar organiza o XML e devolve o mesmo conteúdo (ida e volta)", () => {
  const bruto = `<a xmlns="urn:x" k="v&amp;w"><b>1 &lt; 2</b><c><d/></c></a>`;
  const organizado = S.serializar(lerOk(bruto));
  assert.equal(organizado, `<a xmlns="urn:x" k="v&amp;w">\n  <b>1 &lt; 2</b>\n  <c>\n    <d/>\n  </c>\n</a>`);
  assert.equal(S.serializar(lerOk(organizado)), organizado);
});

/* ---------- validação do formulário ---------- */

test("erroDoValor: int, decimal, boolean, date e dateTime", () => {
  assert.equal(S.erroDoValor("int", "-12"), "");
  assert.match(S.erroDoValor("int", "1.5"), /inteiro/);
  assert.equal(S.erroDoValor("decimal", "150.00"), "");
  assert.match(S.erroDoValor("decimal", "150,00"), /ponto, não vírgula/);
  assert.match(S.erroDoValor("decimal", "abc"), /decimal/);
  assert.equal(S.erroDoValor("boolean", "true"), "");
  assert.match(S.erroDoValor("boolean", "sim"), /true, false/);
  assert.equal(S.erroDoValor("date", "2027-02-28"), "");
  assert.match(S.erroDoValor("date", "2027-02-30"), /não existe/);
  assert.match(S.erroDoValor("date", "31/01/2027"), /AAAA-MM-DD/);
  assert.equal(S.erroDoValor("dateTime", "2027-01-31T10:30:00"), "");
  assert.equal(S.erroDoValor("dateTime", "2027-01-31T10:30:00-03:00"), "");
  assert.match(S.erroDoValor("dateTime", "2027-01-31 10:30"), /AAAA-MM-DDThh:mm:ss/);
  assert.equal(S.erroDoValor("string", "qualquer coisa"), "");
});

test("validarRequisicao: o exemplo passa; cada defeito vira uma mensagem", () => {
  assert.deepEqual(S.validarRequisicao(configExemplo()), { erros: [], avisos: [] });
  const ruim = {
    ...configExemplo(), url: "ftp://x", versao: "2.0", operacao: "Consultar Parcelas", espaco: "",
    parametros: [{ nome: "a b", tipo: "string", valor: "x" }, { nome: "n", tipo: "int", valor: "abc" }, { nome: "ok", tipo: "string", valor: "a\u0001b" }]
  };
  const { erros } = S.validarRequisicao(ruim);
  assert.equal(erros.length, 7, erros.join(" | "));
  assert.match(erros.join("\n"), /versão do SOAP/);
  assert.match(erros.join("\n"), /URL http/);
  assert.match(erros.join("\n"), /nome da operação/);
  assert.match(erros.join("\n"), /namespace/);
  assert.match(erros.join("\n"), /"a b" não é um nome XML válido/);
  assert.match(erros.join("\n"), /\(n\): não é um número inteiro/);
});

test("validarRequisicao: avisos (namespace sem cara de URI, parâmetro repetido) não impedem a montagem", () => {
  const c = configExemplo();
  c.espaco = "meuservico";
  c.parametros.push({ nome: "situacao", tipo: "string", valor: "paga" });
  const { erros, avisos } = S.validarRequisicao(c);
  assert.deepEqual(erros, []);
  assert.equal(avisos.length, 2);
});

test("validarRequisicao: cabeçalho SOAP também é conferido", () => {
  const c = configExemplo();
  c.cabecalho = { usar: true, nome: "Auten ticacao", itens: [{ nome: "T", valor: "x" }, { nome: "1x", valor: "y" }] };
  assert.equal(S.validarRequisicao(c).erros.length, 2);
  c.cabecalho.usar = false;
  assert.equal(S.validarRequisicao(c).erros.length, 0);
});

/* ---------- montar envelope e requisição ---------- */

test("montarEnvelope SOAP 1.1 — texto exato", () => {
  assert.equal(S.montarEnvelope(configExemplo("1.1")), [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">',
    "  <soap:Body>",
    '    <ConsultarParcelas xmlns="http://exemplo.arriba.invalid/parcelas">',
    "      <codigoContrato>CT-1001</codigoContrato>",
    "      <situacao>aberta</situacao>",
    "    </ConsultarParcelas>",
    "  </soap:Body>",
    "</soap:Envelope>"
  ].join("\n"));
});

test("montarEnvelope SOAP 1.2 usa outro namespace e o prefixo soap12", () => {
  const xml = S.montarEnvelope(configExemplo("1.2"));
  assert.match(xml, /<soap12:Envelope xmlns:soap12="http:\/\/www\.w3\.org\/2003\/05\/soap-envelope">/);
  assert.match(xml, /<soap12:Body>/);
  assert.doesNotMatch(xml, /schemas\.xmlsoap\.org/);
});

test("montarEnvelope: valores com < & \" são escapados e o XML continua bem formado", () => {
  const c = configExemplo();
  c.parametros = [{ nome: "obs", tipo: "string", valor: `a<b & "c" </obs><x>` }];
  const xml = S.montarEnvelope(c);
  assert.ok(xml.includes("a&lt;b &amp; &quot;c&quot; &lt;/obs&gt;&lt;x&gt;"));
  const env = S.lerEnvelope(xml);
  assert.equal(env.conteudo.filhos.length, 1);
  assert.equal(S.textoDe(env.conteudo.filhos[0]), `a<b & "c" </obs><x>`);
});

test("montarEnvelope: sem parâmetros vira elemento vazio; com cabeçalho SOAP, ganha <Header>", () => {
  const c = configExemplo();
  c.parametros = [];
  assert.match(S.montarEnvelope(c), /<ConsultarParcelas xmlns="http:\/\/exemplo\.arriba\.invalid\/parcelas" \/>/);
  c.cabecalho.usar = true;
  const env = S.lerEnvelope(S.montarEnvelope(c));
  assert.equal(env.cabecalhos.length, 1);
  assert.equal(env.cabecalhos[0].local, "Autenticacao");
  assert.equal(S.textoDe(env.cabecalhos[0].filhos[0]), "token-de-exemplo");
});

test("acaoPadrao junta namespace e operação sem barra duplicada; campo vazio cai no padrão", () => {
  assert.equal(S.acaoPadrao("http://x/y/", "Op"), "http://x/y/Op");
  assert.equal(S.acaoPadrao("http://x/y", "Op"), "http://x/y/Op");
  assert.equal(S.acaoEfetiva({ acao: "", espaco: "urn:a", operacao: "Op" }), "urn:a/Op");
  assert.equal(S.acaoEfetiva({ acao: " meu ", espaco: "urn:a", operacao: "Op" }), "meu");
});

test("montarRequisicaoHttp SOAP 1.1: Content-Type text/xml e cabeçalho SOAPAction entre aspas", () => {
  const c = configExemplo("1.1");
  const corpo = S.montarEnvelope(c);
  const r = S.montarRequisicaoHttp({ versao: "1.1", url: c.url, acao: S.acaoEfetiva(c), corpo });
  assert.equal(r.caminho, "/ServicoParcelas.asmx");
  assert.deepEqual(r.cabecalhos, [
    ["Host", "servico.exemplo.invalid"],
    ["Content-Type", "text/xml; charset=utf-8"],
    ["Content-Length", String(S.bytesUtf8(corpo))],
    ["SOAPAction", '"http://exemplo.arriba.invalid/parcelas/ConsultarParcelas"']
  ]);
  assert.ok(r.texto.startsWith("POST /ServicoParcelas.asmx HTTP/1.1\nHost: servico.exemplo.invalid\n"));
  assert.ok(r.texto.endsWith(`\n\n${corpo}`));
});

test("montarRequisicaoHttp SOAP 1.2: application/soap+xml com action no Content-Type e sem cabeçalho SOAPAction", () => {
  const c = configExemplo("1.2");
  const r = S.montarRequisicaoHttp({ versao: "1.2", url: c.url, acao: S.acaoEfetiva(c), corpo: S.montarEnvelope(c) });
  const tipo = r.cabecalhos.find(([k]) => k === "Content-Type")[1];
  assert.equal(tipo, 'application/soap+xml; charset=utf-8; action="http://exemplo.arriba.invalid/parcelas/ConsultarParcelas"');
  assert.equal(r.cabecalhos.some(([k]) => k === "SOAPAction"), false);
});

test("montarRequisicaoHttp: Content-Length acompanha o XML editado, em bytes, e a query string vai no caminho", () => {
  const corpo = "<a>ação</a>";
  const r = S.montarRequisicaoHttp({ versao: "1.1", url: "http://h.exemplo.invalid:8080/p/s.asmx?x=1", acao: "a", corpo });
  assert.equal(r.caminho, "/p/s.asmx?x=1");
  assert.equal(r.cabecalhos[0][1], "h.exemplo.invalid:8080");
  assert.equal(r.cabecalhos.find(([k]) => k === "Content-Length")[1], String(S.bytesUtf8(corpo)));
  assert.throws(() => S.montarRequisicaoHttp({ versao: "1.1", url: "isto não é url", acao: "", corpo }), S.ErroSoap);
});

/* ---------- ler envelope, resposta e Fault ---------- */

test("lerEnvelope: resposta de sucesso — versão, operação e conteúdo", () => {
  for (const v of ["1.1", "1.2"]) {
    const env = S.lerEnvelope(respostaDeSucesso(v));
    assert.equal(env.versao, v);
    assert.equal(env.fault, null);
    assert.equal(env.conteudo.local, "ConsultarParcelasResponse");
    assert.equal(env.conteudo.uri, S.NS_SERVICO);
  }
});

test("lerEnvelope: Fault 1.1 tem faultcode, faultstring e detail sem namespace", () => {
  const f = S.lerEnvelope(respostaDeFalha("1.1")).fault;
  assert.equal(f.versao, "1.1");
  assert.equal(f.codigo, "soap:Client");
  assert.equal(f.texto, 'Contrato "CT-9999" não encontrado.');
  assert.equal(S.textoDe(f.detalhe.filhos[0].filhos[1]), "CT-9999");
});

test("lerEnvelope: Fault 1.2 tem Code/Value, Reason/Text com idioma e Detail", () => {
  const f = S.lerEnvelope(respostaDeFalha("1.2")).fault;
  assert.equal(f.versao, "1.2");
  assert.equal(f.codigo, "soap12:Sender");
  assert.equal(f.texto, 'Contrato "CT-9999" não encontrado.');
  assert.equal(f.idioma, "pt-BR");
  assert.ok(f.detalhe);
});

test("explicarFalha cobre os códigos de 1.1 e 1.2 e não inventa para códigos próprios", () => {
  for (const c of ["soap:Client", "soap12:Sender"]) assert.match(S.explicarFalha(c), /requisição está errada/);
  for (const c of ["soap:Server", "soap12:Receiver"]) assert.match(S.explicarFalha(c), /serviço falhou/);
  assert.match(S.explicarFalha("soap:VersionMismatch"), /namespace do Envelope/);
  assert.match(S.explicarFalha("soap:MustUnderstand"), /mustUnderstand/);
  assert.match(S.explicarFalha("minha:Coisa"), /específico do serviço/);
});

test("lerEnvelope: o que não é envelope vira ErroSoap com a explicação", () => {
  assert.throws(() => S.lerEnvelope("<a/>"), (e) => e instanceof S.ErroSoap && /começa em <Envelope>/.test(e.message));
  assert.throws(() => S.lerEnvelope('<Envelope xmlns="urn:x"/>'), (e) => e instanceof S.ErroSoap && /1\.1 usa .* o 1\.2 usa/.test(e.message));
  assert.throws(() => S.lerEnvelope(`<s:Envelope xmlns:s="${S.NS_SOAP_11}"/>`), (e) => e instanceof S.ErroSoap && /<Body>/.test(e.message));
  assert.throws(() => S.lerEnvelope("<a>"), S.ErroXml);
});

test("lerEnvelope: Fault só vale no namespace do envelope (um <Fault> de outro namespace é conteúdo)", () => {
  const xml = `<s:Envelope xmlns:s="${S.NS_SOAP_11}"><s:Body><Fault xmlns="urn:outro"/></s:Body></s:Envelope>`;
  const env = S.lerEnvelope(xml);
  assert.equal(env.fault, null);
  assert.equal(env.conteudo.uri, "urn:outro");
});

test("lerEnvelope: resposta com atributos, CDATA, entidades e xsi:nil", () => {
  const env = S.lerEnvelope(respostaComAtributos);
  const resultado = env.conteudo.filhos[0];
  assert.equal(S.textoDe(resultado.filhos[0]), "Resumo & observações");
  assert.equal(S.textoDe(resultado.filhos[1]), "Texto com <marcas> e & soltos, sem escapar.");
  assert.equal(resultado.filhos[2].atributos[0].local, "nil");
  assert.equal(env.cabecalhos[0].atributos[0].valor, "0");
});

test("achatar e acharTabela: lista de parcelas vira tabela; a raiz não vira tabela de uma linha só", () => {
  const env = S.lerEnvelope(respostaDeSucesso());
  const tabela = S.acharTabela(env.conteudo);
  assert.equal(tabela.caminho, "ConsultarParcelasResponse/ConsultarParcelasResult/Parcelas/Parcela");
  assert.deepEqual(tabela.colunas, ["Numero", "Vencimento", "Valor", "Situacao"]);
  assert.deepEqual(tabela.linhas, [
    ["2", "2027-02-10", "250.00", "aberta"],
    ["3", "2027-03-10", "250.00", "aberta"],
    ["4", "2027-04-10", "250.00", "aberta"]
  ]);
  const campos = S.achatar(env.conteudo);
  assert.equal(campos[0].caminho, "ConsultarParcelasResponse/ConsultarParcelasResult/CodigoContrato");
  assert.equal(campos[0].valor, "CT-1001");
  assert.equal(campos.length, 1 + 3 * 4);
});

test("acharTabela: lista de um item só não vira tabela (cai nos campos); sem lista devolve null", () => {
  const c = configExemplo();
  c.parametros[1].valor = "paga";
  const um = S.lerEnvelope(enviarAoSimulado(c).corpo);
  assert.equal(S.acharTabela(um.conteudo), null);
  assert.equal(S.achatar(um.conteudo).length, 5);
  assert.equal(S.acharTabela(S.lerEnvelope(respostaDeFalha()).raiz.filhos[0]), null);
});

test("acharTabela: coluna que falta num item fica vazia e item composto vira contagem", () => {
  const xml = `<l><i><a>1</a><b>x</b></i><i><a>2</a><c><d/><d/></c></i></l>`;
  const t = S.acharTabela(S.lerXml(xml));
  assert.deepEqual(t.colunas, ["a", "b", "c"]);
  assert.deepEqual(t.linhas, [["1", "x", ""], ["2", "", "(2 elementos)"]]);
});

/* ---------- serviço simulado ---------- */

const corpoDe = (r) => S.lerEnvelope(r.corpo);

test("serviço simulado: sucesso é HTTP 200, e o Content-Type segue a versão", () => {
  const r11 = enviarAoSimulado(configExemplo("1.1"));
  assert.equal(r11.status, 200);
  assert.equal(r11.cabecalhos[0][1], "text/xml; charset=utf-8");
  const r12 = enviarAoSimulado(configExemplo("1.2"));
  assert.equal(r12.status, 200);
  assert.equal(r12.cabecalhos[0][1], "application/soap+xml; charset=utf-8");
  assert.equal(r12.cabecalhos[1][1], String(S.bytesUtf8(r12.corpo)));
});

test("serviço simulado: filtro de situação (aberta, paga, todas) e o outro contrato", () => {
  const linhas = (situacao, contrato = "CT-1001") => {
    const c = configExemplo();
    c.parametros = [{ nome: "codigoContrato", tipo: "string", valor: contrato }, { nome: "situacao", tipo: "string", valor: situacao }];
    return S.achatar(corpoDe(enviarAoSimulado(c)).conteudo).filter((x) => x.caminho.endsWith("/Numero")).map((x) => x.valor);
  };
  assert.deepEqual(linhas("todas"), ["1", "2", "3", "4"]);
  assert.deepEqual(linhas("paga"), ["1"]);
  assert.deepEqual(linhas("aberta"), ["2", "3", "4"]);
  assert.deepEqual(linhas("todas", "CT-2002"), ["1", "2"]);
});

test("serviço simulado: situação omitida vale 'todas'", () => {
  const c = configExemplo();
  c.parametros = [c.parametros[0]];
  assert.equal(S.achatar(corpoDe(enviarAoSimulado(c)).conteudo).filter((x) => x.caminho.endsWith("/Numero")).length, 4);
});

test("serviço simulado: erros do cliente são Fault HTTP 500, como no ASMX", () => {
  const variar = (mudanca) => { const c = configExemplo(); mudanca(c); return enviarAoSimulado(c); };
  const casos = [
    [(c) => { c.parametros[0].valor = "CT-9999"; }, /não encontrado/],
    [(c) => { c.parametros[0].valor = ""; }, /Informe o parâmetro codigoContrato/],
    [(c) => { c.parametros[1].valor = "cancelada"; }, /Situação "cancelada" inválida/],
    [(c) => { c.operacao = "Outra"; c.acao = S.acaoPadrao(S.NS_SERVICO, "ConsultarParcelas"); }, /operação "Outra" não existe/],
    [(c) => { c.espaco = "urn:outro"; c.acao = S.acaoPadrao(S.NS_SERVICO, "ConsultarParcelas"); }, /namespace da operação/],
    [(c) => { c.acao = "http://errado/Acao"; }, /não reconheceu o valor do cabeçalho HTTP SOAPAction/]
  ];
  for (const [mudanca, esperado] of casos) {
    const r = variar(mudanca);
    assert.equal(r.status, 500);
    const fault = corpoDe(r).fault;
    assert.ok(fault, "deveria ser Fault");
    assert.match(fault.texto, esperado);
  }
});

test("serviço simulado: CT-0000 é falha do servidor (Server em 1.1, Receiver + Subcode em 1.2)", () => {
  for (const [versao, codigo] of [["1.1", "soap:Server"], ["1.2", "soap12:Receiver"]]) {
    const c = configExemplo(versao);
    c.parametros[0].valor = S.CONTRATO_COM_FALHA_INTERNA;
    const f = corpoDe(enviarAoSimulado(c)).fault;
    assert.equal(f.codigo, codigo);
    assert.match(f.texto, /Falha interna simulada/);
    if (versao === "1.2") assert.equal(f.subcodigo, "Simulado");
  }
});

test("serviço simulado: valor do usuário que volta na mensagem é escapado (nada de XML injetado)", () => {
  const c = configExemplo();
  c.parametros[0].valor = `<injetado a="1"/>&`;
  const r = enviarAoSimulado(c);
  const f = corpoDe(r).fault; // se não estivesse escapado, o XML da resposta quebraria
  assert.equal(f.texto, 'Contrato "<injetado a="1"/>&" não encontrado.');
  assert.doesNotMatch(r.corpo, /<injetado/);
});

test("serviço simulado: cabeçalho de autenticação — token certo passa, errado falha; sem cabeçalho passa", () => {
  const c = configExemplo();
  c.cabecalho.usar = true;
  assert.equal(enviarAoSimulado(c).status, 200);
  c.cabecalho.itens[0].valor = "outro-token";
  const r = enviarAoSimulado(c);
  assert.equal(r.status, 500);
  assert.match(corpoDe(r).fault.texto, /Token de autenticação inválido/);
});

test("serviço simulado: cabeçalho desconhecido com mustUnderstand=1 gera MustUnderstand; sem o atributo, é ignorado", () => {
  const c = configExemplo();
  const base = S.montarEnvelope(c);
  const comHeader = (attr) => base.replace("  <soap:Body>", `  <soap:Header>\n    <Extra xmlns="urn:x" ${attr}/>\n  </soap:Header>\n  <soap:Body>`);
  const obrigatorio = enviarAoSimulado(c, comHeader('xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" soap:mustUnderstand="1"'));
  assert.match(corpoDe(obrigatorio).fault.codigo, /MustUnderstand/);
  assert.equal(enviarAoSimulado(c, comHeader("")).status, 200);
});

test("serviço simulado: XML mal formado vira Fault do cliente com linha e coluna", () => {
  const c = configExemplo();
  const r = enviarAoSimulado(c, S.montarEnvelope(c).replace("</soap:Body>", "</soap:Corpo>"));
  assert.equal(r.status, 500);
  const f = corpoDe(r).fault;
  assert.equal(f.codigo, "soap:Client");
  assert.match(f.texto, /Não foi possível ler a requisição.*linha 8/);
});

test("serviço simulado: Content-Type que não bate com o envelope, e Content-Type desconhecido", () => {
  const c = configExemplo("1.2");
  const r = S.responder({ contentType: "text/xml; charset=utf-8", soapAction: S.acaoEfetiva(c), corpo: S.montarEnvelope(c) });
  assert.equal(r.status, 500);
  assert.match(corpoDe(r).fault.codigo, /VersionMismatch/);
  assert.match(corpoDe(r).fault.texto, /Content-Type diz SOAP 1\.1, mas o envelope é SOAP 1\.2/);
  const html = S.responder({ contentType: "text/html", soapAction: "", corpo: "<a/>" });
  assert.equal(html.status, 415);
});

test("serviço simulado: em SOAP 1.2 a action é opcional, mas se vier errada é recusada", () => {
  const c = configExemplo("1.2");
  const corpo = S.montarEnvelope(c);
  const tipo = "application/soap+xml; charset=utf-8";
  assert.equal(S.responder({ contentType: tipo, soapAction: "", corpo }).status, 200);
  assert.equal(S.responder({ contentType: tipo, soapAction: "http://errada/", corpo }).status, 500);
});

test("serviço simulado: envelope que não é SOAP vira Fault VersionMismatch na versão do Content-Type", () => {
  const r = S.responder({ contentType: "text/xml", soapAction: "", corpo: "<a/>" });
  assert.equal(r.status, 500);
  assert.equal(corpoDe(r).fault.codigo, "soap:VersionMismatch");
});

test("textoDaResposta mostra linha de status, cabeçalhos e corpo", () => {
  const t = S.textoDaResposta(enviarAoSimulado(configExemplo()));
  assert.ok(t.startsWith("HTTP/1.1 200 OK\nContent-Type: text/xml; charset=utf-8\nContent-Length: "));
  assert.match(S.textoDaResposta(enviarAoSimulado({ ...configExemplo(), acao: "x" })), /^HTTP\/1\.1 500 Internal Server Error/);
});

test("ida e volta: o que a tela monta, o serviço lê (1.1 e 1.2, com e sem cabeçalho)", () => {
  for (const versao of ["1.1", "1.2"]) {
    for (const usar of [false, true]) {
      const c = configExemplo(versao);
      c.cabecalho.usar = usar;
      assert.deepEqual(S.validarRequisicao(c).erros, []);
      assert.equal(enviarAoSimulado(c).status, 200, `${versao} cabeçalho=${usar}`);
    }
  }
});

test("os exemplos são fictícios: domínio .invalid em tudo", () => {
  const c = configExemplo();
  assert.match(c.url, /\.invalid\//);
  assert.match(c.espaco, /\.invalid\//);
  assert.match(respostaComAtributos, /exemplo\.arriba\.invalid/);
});
