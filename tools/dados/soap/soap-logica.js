/* Lógica do "Mensagens SOAP: montar, enviar e ler" — SEM DOM, com teste em scripts/tests/soap.test.mjs.
 *
 * Três assuntos que não se misturam:
 *   1. XML: um leitor próprio (`lerXml`) com espaços de nomes, CDATA, entidades e erro com linha e coluna. Não usa
 *      DOMParser porque o teste roda em Node, e porque recusa DOCTYPE/ENTITY de propósito (entidade externa e
 *      "bilhão de risadas" são ataques de XML; SOAP não precisa de DTD).
 *   2. SOAP: montar o envelope e a requisição HTTP (1.1 e 1.2), ler envelope, resposta e Fault.
 *   3. Serviço simulado: um servidor fictício, 100% local, que responde como um ASMX do .NET. NENHUMA rede é usada.
 *
 * Tudo que vem do usuário ou de um XML colado é dado de terceiro: aqui só vira texto escapado; quem desenha a tela
 * usa textContent.
 */

/* ===================================================================== */
/* 1. CONSTANTES                                                         */
/* ===================================================================== */

export const NS_SOAP_11 = "http://schemas.xmlsoap.org/soap/envelope/";
export const NS_SOAP_12 = "http://www.w3.org/2003/05/soap-envelope";
export const NS_XML = "http://www.w3.org/XML/1998/namespace";

export const VERSOES = ["1.1", "1.2"];
export const TIPOS_XSD = ["string", "int", "decimal", "boolean", "date", "dateTime"];

/** Namespace do serviço fictício. `.invalid` é um domínio reservado (RFC 2606): nunca resolve. */
export const NS_SERVICO = "http://exemplo.arriba.invalid/parcelas";
export const URL_SERVICO = "https://servico.exemplo.invalid/ServicoParcelas.asmx";
export const TOKEN_EXEMPLO = "token-de-exemplo";

export class ErroXml extends Error {
  constructor(mensagem, linha, coluna) {
    super(`${mensagem} (linha ${linha}, coluna ${coluna})`);
    this.name = "ErroXml";
    this.detalhe = mensagem;
    this.linha = linha;
    this.coluna = coluna;
  }
}

export class ErroSoap extends Error {
  constructor(mensagem) {
    super(mensagem);
    this.name = "ErroSoap";
  }
}

/* ===================================================================== */
/* 2. TEXTO XML                                                          */
/* ===================================================================== */

/** Escapa texto para dentro de um elemento ou de um atributo entre aspas. */
export function escaparXml(valor) {
  return String(valor ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** Nome sem prefixo ("ConsultarParcelas"): letra ou _, depois letras, dígitos, _ . - */
export const nomeXmlValido = (nome) => /^[\p{L}_][\p{L}\p{N}_.-]*$/u.test(String(nome ?? ""));

/** Tem caractere que o XML 1.0 não admite (controles, exceto tab, LF e CR)? */
export const temControleInvalido = (texto) => /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/.test(String(texto ?? ""));

/** Quantos bytes o texto ocupa em UTF-8: é o que o Content-Length conta (não o número de caracteres). */
export function bytesUtf8(texto) {
  return new TextEncoder().encode(String(texto ?? "")).length;
}

/* ===================================================================== */
/* 3. LEITOR DE XML                                                      */
/* ===================================================================== */

function posicaoNoTexto(texto, indice) {
  let linha = 1;
  let inicioDaLinha = 0;
  for (let k = 0; k < indice && k < texto.length; k++) {
    if (texto[k] === "\n") { linha++; inicioDaLinha = k + 1; }
  }
  return { linha, coluna: Math.min(indice, texto.length) - inicioDaLinha + 1 };
}

const CARACTERE_XML_OK = (c) => c === 0x9 || c === 0xA || c === 0xD || (c >= 0x20 && c <= 0xD7FF) || (c >= 0xE000 && c <= 0xFFFD) || (c >= 0x10000 && c <= 0x10FFFF);
const ENTIDADES = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };

/**
 * Lê um XML e devolve a árvore: { nome, local, prefixo, uri, atributos:[{nome,local,prefixo,uri,valor}],
 * espacos:{prefixo→uri}, filhos:[…], texto }. `texto` é o texto direto do elemento (sem o dos filhos).
 * Recusa DOCTYPE/ENTITY e limita tamanho, profundidade e quantidade de elementos.
 * Lança ErroXml (com linha e coluna) quando o XML não está bem formado.
 */
export function lerXml(entrada, limites = {}) {
  const { maxProfundidade = 64, maxNos = 20000, maxCaracteres = 2_000_000 } = limites;
  let t = String(entrada ?? "");
  if (t.length > maxCaracteres) throw new ErroXml(`XML grande demais (o limite é ${maxCaracteres} caracteres)`, 1, 1);
  if (t.charCodeAt(0) === 0xFEFF) t = t.slice(1);
  let i = 0;
  let nos = 0;

  const falhar = (mensagem, em = i) => {
    const { linha, coluna } = posicaoNoTexto(t, em);
    throw new ErroXml(mensagem, linha, coluna);
  };
  const espaco = () => { while (i < t.length && " \t\r\n".includes(t[i])) i++; };

  const decodificar = (bruto, base) => {
    const solta = /&(?!(?:#x[0-9a-fA-F]+|#[0-9]+|lt|gt|amp|quot|apos);)/.exec(bruto);
    if (solta) falhar('"&" solto ou entidade desconhecida (escreva &amp; para um "&")', base + solta.index);
    return bruto.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-z]+);/g, (_, e, deslocamento) => {
      if (e[0] !== "#") return ENTIDADES[e];
      const codigo = e[1] === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      if (!CARACTERE_XML_OK(codigo)) falhar(`Referência de caractere inválida (&${e};)`, base + deslocamento);
      return String.fromCodePoint(codigo);
    });
  };

  const NOME = /[\p{L}_][\p{L}\p{N}_.-]*(?::[\p{L}_][\p{L}\p{N}_.-]*)?/uy;
  const nome = (o) => {
    NOME.lastIndex = i;
    const m = NOME.exec(t);
    if (!m) falhar(`Nome de ${o} inválido`);
    i += m[0].length;
    return m[0];
  };

  /** Pula comentários e instruções de processamento (<?xml …?>). */
  const miscelanea = () => {
    for (;;) {
      espaco();
      if (t.startsWith("<?", i)) {
        const fim = t.indexOf("?>", i);
        if (fim < 0) falhar("Instrução <? sem o fechamento ?>");
        i = fim + 2;
      } else if (t.startsWith("<!--", i)) {
        const fim = t.indexOf("-->", i);
        if (fim < 0) falhar("Comentário sem o fechamento -->");
        i = fim + 3;
      } else return;
    }
  };

  const separar = (qn) => {
    const p = qn.indexOf(":");
    return p < 0 ? { prefixo: "", local: qn } : { prefixo: qn.slice(0, p), local: qn.slice(p + 1) };
  };

  function elemento(escopoPai, profundidade) {
    const inicio = i;
    if (profundidade > maxProfundidade) falhar(`Elementos aninhados demais (o limite é ${maxProfundidade} níveis)`);
    if (++nos > maxNos) falhar(`Elementos demais (o limite é ${maxNos})`);
    i++; // "<"
    const qn = nome("elemento");

    const brutos = [];
    for (;;) {
      const antes = i;
      espaco();
      if (t[i] === ">" || t.startsWith("/>", i)) break;
      if (i >= t.length) falhar(`O XML acabou dentro da marca <${qn}`, inicio);
      if (i === antes) falhar("Falta um espaço entre os atributos");
      const an = nome("atributo");
      espaco();
      if (t[i] !== "=") falhar(`O atributo "${an}" precisa de "="`);
      i++;
      espaco();
      const aspas = t[i];
      if (aspas !== '"' && aspas !== "'") falhar(`O valor do atributo "${an}" precisa estar entre aspas`);
      const fim = t.indexOf(aspas, i + 1);
      if (fim < 0) falhar(`Aspas do atributo "${an}" sem fechar`);
      const valorBruto = t.slice(i + 1, fim);
      const menor = valorBruto.indexOf("<");
      if (menor >= 0) falhar(`O valor do atributo "${an}" não pode conter "<"`, i + 1 + menor);
      if (brutos.some((a) => a[0] === an)) falhar(`Atributo "${an}" repetido`);
      brutos.push([an, decodificar(valorBruto, i + 1)]);
      i = fim + 1;
    }

    const espacos = {};
    const comuns = [];
    for (const [n, v] of brutos) {
      if (n === "xmlns") espacos[""] = v;
      else if (n.startsWith("xmlns:")) espacos[n.slice(6)] = v;
      else comuns.push([n, v]);
    }
    const escopo = { ...escopoPai, ...espacos };
    const { prefixo, local } = separar(qn);
    if (prefixo && escopo[prefixo] === undefined) falhar(`O prefixo "${prefixo}" não tem namespace declarado (falta xmlns:${prefixo}="…")`, inicio + 1);
    const atributos = comuns.map(([n, valor]) => {
      const s = separar(n);
      if (s.prefixo && escopo[s.prefixo] === undefined) falhar(`O prefixo "${s.prefixo}" do atributo "${n}" não tem namespace declarado`, inicio + 1);
      return { nome: n, local: s.local, prefixo: s.prefixo, uri: s.prefixo ? escopo[s.prefixo] : "", valor };
    });

    const no = { nome: qn, local, prefixo, uri: prefixo ? escopo[prefixo] : (escopo[""] ?? ""), atributos, espacos, filhos: [], texto: "" };

    if (t.startsWith("/>", i)) { i += 2; return no; }
    i++; // ">"
    for (;;) {
      if (i >= t.length) falhar(`O elemento <${qn}> não foi fechado`, inicio);
      if (t[i] !== "<") {
        const prox = t.indexOf("<", i);
        const fim = prox < 0 ? t.length : prox;
        no.texto += decodificar(t.slice(i, fim), i);
        i = fim;
      } else if (t.startsWith("</", i)) {
        const abertura = i;
        i += 2;
        const fn = nome("elemento");
        espaco();
        if (t[i] !== ">") falhar('Esperava ">" no fim da marca de fechamento');
        i++;
        if (fn !== qn) falhar(`Esperava </${qn}>, mas encontrou </${fn}>`, abertura);
        return no;
      } else if (t.startsWith("<!--", i)) {
        const fim = t.indexOf("-->", i);
        if (fim < 0) falhar("Comentário sem o fechamento -->");
        i = fim + 3;
      } else if (t.startsWith("<![CDATA[", i)) {
        const fim = t.indexOf("]]>", i);
        if (fim < 0) falhar("CDATA sem o fechamento ]]>");
        no.texto += t.slice(i + 9, fim);
        i = fim + 3;
      } else if (t.startsWith("<?", i)) {
        const fim = t.indexOf("?>", i);
        if (fim < 0) falhar("Instrução <? sem o fechamento ?>");
        i = fim + 2;
      } else if (t.startsWith("<!", i)) {
        falhar("Declaração <! não aceita aqui");
      } else {
        no.filhos.push(elemento(escopo, profundidade + 1));
      }
    }
  }

  miscelanea();
  if (/^<!doctype/i.test(t.slice(i, i + 9)) || t.startsWith("<!ENTITY", i)) {
    falhar("DOCTYPE/ENTITY não é aceito (evita entidades externas e expansão de entidades); SOAP não usa DTD");
  }
  if (i >= t.length) falhar("O XML está vazio", 0);
  if (t[i] !== "<") falhar("Esperava o elemento raiz (uma marca <…>)");
  const raiz = elemento({ xml: NS_XML }, 1);
  miscelanea();
  if (i < t.length) falhar("Há conteúdo depois do elemento raiz");
  return raiz;
}

export const textoDe = (no) => (no ? no.texto.trim() : "");
export const filho = (no, local, uri) => (no ? no.filhos.find((f) => f.local === local && (uri === undefined || f.uri === uri)) : undefined);

/** Devolve o XML organizado (recuo), a partir da árvore de `lerXml`. */
export function serializar(no, recuo = 2, nivel = 0) {
  const pad = " ".repeat(recuo * nivel);
  const declaracoes = Object.entries(no.espacos || {}).map(([p, u]) => ` ${p ? `xmlns:${p}` : "xmlns"}="${escaparXml(u)}"`);
  const atributos = no.atributos.map((a) => ` ${a.nome}="${escaparXml(a.valor)}"`);
  const abre = `<${no.nome}${declaracoes.join("")}${atributos.join("")}`;
  const texto = no.texto.trim();
  if (!no.filhos.length) return texto ? `${pad}${abre}>${escaparXml(texto)}</${no.nome}>` : `${pad}${abre}/>`;
  const linhas = [`${pad}${abre}>`];
  if (texto) linhas.push(`${pad}${" ".repeat(recuo)}${escaparXml(texto)}`);
  for (const f of no.filhos) linhas.push(serializar(f, recuo, nivel + 1));
  linhas.push(`${pad}</${no.nome}>`);
  return linhas.join("\n");
}

/* ===================================================================== */
/* 4. MONTAR A REQUISIÇÃO                                                */
/* ===================================================================== */

const PREFIXO = { "1.1": "soap", "1.2": "soap12" };
const NS_DA_VERSAO = { "1.1": NS_SOAP_11, "1.2": NS_SOAP_12 };

const calendarioOk = (a, m, d) => {
  const dt = new Date(Date.UTC(a, m - 1, d));
  return dt.getUTCFullYear() === a && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
};

/** Confere o valor contra o tipo XSD. Devolve a mensagem de erro, ou "" se estiver certo. */
export function erroDoValor(tipo, valor) {
  const v = String(valor ?? "");
  switch (tipo) {
    case "int":
      return /^[+-]?\d+$/.test(v) ? "" : "não é um número inteiro (int)";
    case "decimal":
      if (/^[+-]?\d+,\d+$/.test(v)) return "o decimal do XSD usa ponto, não vírgula (ex.: 150.00)";
      return /^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(v) ? "" : "não é um número decimal (ex.: 150.00)";
    case "boolean":
      return ["true", "false", "1", "0"].includes(v) ? "" : "boolean aceita true, false, 1 ou 0";
    case "date": {
      if (/^\d{2}\/\d{2}\/\d{4}$/.test(v)) return "a data do XSD é AAAA-MM-DD (ex.: 2027-01-31), não DD/MM/AAAA";
      const m = /^(-?\d{4,})-(\d{2})-(\d{2})(Z|[+-]\d{2}:\d{2})?$/.exec(v);
      if (!m) return "a data precisa estar no formato AAAA-MM-DD";
      return calendarioOk(Number(m[1]), Number(m[2]), Number(m[3])) ? "" : "essa data não existe no calendário";
    }
    case "dateTime": {
      const m = /^(\d{4})-(\d{2})-(\d{2})T([01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d+)?(Z|[+-]\d{2}:\d{2})?$/.exec(v);
      if (!m) return "data e hora precisam estar no formato AAAA-MM-DDThh:mm:ss (ex.: 2027-01-31T10:30:00)";
      return calendarioOk(Number(m[1]), Number(m[2]), Number(m[3])) ? "" : "essa data não existe no calendário";
    }
    default:
      return "";
  }
}

/**
 * Confere o formulário antes de montar. `config` = { url, versao, operacao, espaco, acao, parametros:[{nome,tipo,valor}],
 * cabecalho:{usar,nome,itens:[{nome,valor}]} }. Devolve { erros:[…], avisos:[…] } (textos para a pessoa).
 */
export function validarRequisicao(config) {
  const erros = [];
  const avisos = [];
  if (!VERSOES.includes(config.versao)) erros.push("Escolha a versão do SOAP (1.1 ou 1.2).");

  let u = null;
  try { u = new URL(String(config.url ?? "").trim()); } catch { /* tratado abaixo */ }
  if (!u || !/^https?:$/.test(u.protocol)) erros.push("O endereço do serviço precisa ser uma URL http:// ou https://.");

  if (!nomeXmlValido(config.operacao)) erros.push("O nome da operação precisa ser um nome XML simples (letras, dígitos, _ . -; sem espaço nem prefixo).");
  const espaco = String(config.espaco ?? "").trim();
  if (!espaco) erros.push("Informe o namespace do serviço (ex.: http://exemplo.arriba.invalid/parcelas).");
  else if (!espaco.includes(":")) avisos.push("Um namespace costuma ser uma URI (http://… ou urn:…); o que você digitou não parece uma.");
  if (temControleInvalido(config.acao)) erros.push("O SOAPAction tem caractere de controle, que o HTTP e o XML não aceitam.");

  const nomes = new Set();
  (config.parametros || []).forEach((p, k) => {
    const rotulo = `Parâmetro ${k + 1}`;
    if (!nomeXmlValido(p.nome)) { erros.push(`${rotulo}: o nome "${p.nome ?? ""}" não é um nome XML válido.`); return; }
    if (nomes.has(p.nome)) avisos.push(`O parâmetro "${p.nome}" aparece mais de uma vez (vira dois elementos iguais).`);
    nomes.add(p.nome);
    if (temControleInvalido(p.valor)) { erros.push(`${rotulo} (${p.nome}): o valor tem caractere de controle, que o XML 1.0 não aceita.`); return; }
    const motivo = erroDoValor(p.tipo, p.valor);
    if (motivo) erros.push(`${rotulo} (${p.nome}): ${motivo}.`);
  });

  if (config.cabecalho?.usar) {
    if (!nomeXmlValido(config.cabecalho.nome)) erros.push("O nome do cabeçalho SOAP não é um nome XML válido.");
    for (const it of config.cabecalho.itens || []) {
      if (!nomeXmlValido(it.nome)) erros.push(`Cabeçalho: o item "${it.nome ?? ""}" não é um nome XML válido.`);
      else if (temControleInvalido(it.valor)) erros.push(`Cabeçalho: o valor de "${it.nome}" tem caractere de controle.`);
    }
  }
  return { erros, avisos };
}

/** SOAPAction padrão do ASMX: namespace + "/" + operação (sem barra duplicada). */
export const acaoPadrao = (espaco, operacao) => `${String(espaco ?? "").trim().replace(/\/+$/, "")}/${operacao}`;
export const acaoEfetiva = (config) => (String(config.acao ?? "").trim() || acaoPadrao(config.espaco, config.operacao));

/** Monta o envelope SOAP (texto XML). Chame `validarRequisicao` antes: aqui só se escapa, não se valida. */
export function montarEnvelope(config) {
  const versao = config.versao;
  const p = PREFIXO[versao];
  const ns = escaparXml(String(config.espaco ?? "").trim());
  const linhas = ['<?xml version="1.0" encoding="utf-8"?>', `<${p}:Envelope xmlns:${p}="${NS_DA_VERSAO[versao]}">`];

  if (config.cabecalho?.usar) {
    linhas.push(`  <${p}:Header>`, `    <${config.cabecalho.nome} xmlns="${ns}">`);
    for (const it of config.cabecalho.itens || []) linhas.push(`      <${it.nome}>${escaparXml(it.valor)}</${it.nome}>`);
    linhas.push(`    </${config.cabecalho.nome}>`, `  </${p}:Header>`);
  }

  linhas.push(`  <${p}:Body>`);
  const params = config.parametros || [];
  if (!params.length) {
    linhas.push(`    <${config.operacao} xmlns="${ns}" />`);
  } else {
    linhas.push(`    <${config.operacao} xmlns="${ns}">`);
    for (const par of params) linhas.push(`      <${par.nome}>${escaparXml(par.valor)}</${par.nome}>`);
    linhas.push(`    </${config.operacao}>`);
  }
  linhas.push(`  </${p}:Body>`, `</${p}:Envelope>`);
  return linhas.join("\n");
}

/**
 * Monta a requisição HTTP que leva o envelope (só o texto — nada é enviado). `corpo` é o XML final (pode ter sido
 * editado à mão). SOAP 1.1: Content-Type text/xml e cabeçalho SOAPAction. SOAP 1.2: Content-Type application/soap+xml
 * com o parâmetro `action` (o cabeçalho SOAPAction deixa de existir).
 */
export function montarRequisicaoHttp({ versao, url, acao, corpo }) {
  let u;
  try { u = new URL(String(url ?? "").trim()); } catch { throw new ErroSoap("Endereço do serviço inválido."); }
  const caminho = `${u.pathname || "/"}${u.search}`;
  const cabecalhos = [["Host", u.host]];
  const tamanho = String(bytesUtf8(corpo));
  if (versao === "1.2") {
    cabecalhos.push(["Content-Type", `application/soap+xml; charset=utf-8${acao ? `; action="${acao}"` : ""}`], ["Content-Length", tamanho]);
  } else {
    cabecalhos.push(["Content-Type", "text/xml; charset=utf-8"], ["Content-Length", tamanho], ["SOAPAction", `"${acao}"`]);
  }
  const texto = `POST ${caminho} HTTP/1.1\n${cabecalhos.map(([k, v]) => `${k}: ${v}`).join("\n")}\n\n${corpo}`;
  return { metodo: "POST", caminho, cabecalhos, corpo, texto };
}

/* ===================================================================== */
/* 5. LER ENVELOPE, RESPOSTA E FAULT                                     */
/* ===================================================================== */

const EXPLICACAO_FALHA = {
  VersionMismatch: "O namespace do Envelope não é o que o serviço entende (1.1 e 1.2 têm namespaces diferentes).",
  MustUnderstand: "Um cabeçalho marcado como obrigatório (mustUnderstand) não foi entendido pelo serviço.",
  Client: "A requisição está errada (dado ausente, inválido ou operação desconhecida). Corrigir e reenviar; repetir igual não adianta.",
  Sender: "A requisição está errada (dado ausente, inválido ou operação desconhecida). Corrigir e reenviar; repetir igual não adianta.",
  Server: "O serviço falhou ao processar uma requisição que parece correta. Pode ser temporário: vale tentar de novo e, se persistir, avisar quem mantém o serviço.",
  Receiver: "O serviço falhou ao processar uma requisição que parece correta. Pode ser temporário: vale tentar de novo e, se persistir, avisar quem mantém o serviço.",
  DataEncodingUnknown: "O serviço não conhece a codificação dos dados do corpo."
};

/** Explica em português o código de uma falha (a parte depois do prefixo: "soap:Client" → "Client"). */
export function explicarFalha(codigo) {
  const local = String(codigo ?? "").split(":").pop();
  return EXPLICACAO_FALHA[local] || "Código de falha específico do serviço: veja a mensagem e o detalhe.";
}

function lerFault(no, versao) {
  if (versao === "1.1") {
    // No SOAP 1.1 os filhos do Fault NÃO têm namespace (faultcode, faultstring, faultactor, detail).
    return {
      versao,
      codigo: textoDe(filho(no, "faultcode")),
      subcodigo: "",
      texto: textoDe(filho(no, "faultstring")),
      idioma: "",
      ator: textoDe(filho(no, "faultactor")),
      detalhe: filho(no, "detail") || null
    };
  }
  const code = filho(no, "Code", NS_SOAP_12);
  const razao = filho(no, "Reason", NS_SOAP_12);
  const texto = filho(razao, "Text", NS_SOAP_12);
  const idioma = texto?.atributos.find((a) => a.local === "lang" && a.uri === NS_XML)?.valor || "";
  return {
    versao,
    codigo: textoDe(filho(code, "Value", NS_SOAP_12)),
    subcodigo: textoDe(filho(filho(code, "Subcode", NS_SOAP_12), "Value", NS_SOAP_12)),
    texto: textoDe(texto),
    idioma,
    ator: textoDe(filho(no, "Role", NS_SOAP_12)) || textoDe(filho(no, "Node", NS_SOAP_12)),
    detalhe: filho(no, "Detail", NS_SOAP_12) || null
  };
}

/**
 * Lê um envelope SOAP e devolve { versao, cabecalhos:[nós], corpo, fault|null, conteudo|null, raiz }.
 *  - `conteudo` é o primeiro elemento do Body (a operação ou a resposta, como "XResponse");
 *  - `fault` vem preenchido quando o Body é um Fault.
 * Lança ErroXml (XML malformado) ou ErroSoap (XML bom, mas não é um envelope SOAP).
 */
export function lerEnvelope(texto) {
  const raiz = lerXml(texto);
  const versao = raiz.uri === NS_SOAP_11 ? "1.1" : raiz.uri === NS_SOAP_12 ? "1.2" : null;
  if (raiz.local !== "Envelope") {
    throw new ErroSoap(`O elemento raiz é <${raiz.nome}>, mas um envelope SOAP começa em <Envelope> (por exemplo <soap:Envelope>).`);
  }
  if (!versao) {
    throw new ErroSoap(`O <${raiz.nome}> está no namespace "${raiz.uri || "(nenhum)"}". O envelope SOAP 1.1 usa ${NS_SOAP_11} e o 1.2 usa ${NS_SOAP_12}.`);
  }
  const corpo = filho(raiz, "Body", raiz.uri);
  if (!corpo) throw new ErroSoap("O envelope não tem <Body>: ele é obrigatório em SOAP.");
  const cabecalho = filho(raiz, "Header", raiz.uri);
  const primeiro = corpo.filhos[0] || null;
  const fault = primeiro && primeiro.local === "Fault" && primeiro.uri === raiz.uri ? lerFault(primeiro, versao) : null;
  return { versao, cabecalhos: cabecalho ? cabecalho.filhos : [], corpo, fault, conteudo: fault ? null : primeiro, raiz };
}

/** Folhas do XML como lista "caminho → valor" (elemento sem filhos). O caminho parte do elemento recebido. */
export function achatar(no, base = "") {
  const caminho = base ? `${base}/${no.local}` : no.local;
  if (!no.filhos.length) return [{ caminho, valor: textoDe(no) }];
  return no.filhos.flatMap((f) => achatar(f, caminho));
}

/**
 * Procura a primeira lista de registros dentro de `no` (varredura em largura): um elemento cujos filhos são todos
 * elementos de mesmo nome e com conteúdo próprio, em número ≥ 2. Devolve { caminho, colunas, linhas } ou null.
 * Uma lista de um item só é indistinguível de um registro; nesse caso quem chama mostra os campos achatados.
 */
export function acharTabela(no) {
  const fila = [{ no, caminho: no.local }];
  while (fila.length) {
    const { no: n, caminho } = fila.shift();
    const f = n.filhos;
    if (f.length >= 2 && f.every((x) => x.local === f[0].local && x.filhos.length > 0)) {
      const colunas = [];
      for (const item of f) for (const c of item.filhos) if (!colunas.includes(c.local)) colunas.push(c.local);
      const linhas = f.map((item) => colunas.map((col) => {
        const c = item.filhos.find((x) => x.local === col);
        if (!c) return "";
        return c.filhos.length ? `(${c.filhos.length} elementos)` : textoDe(c);
      }));
      return { caminho: `${caminho}/${f[0].local}`, colunas, linhas };
    }
    for (const x of f) fila.push({ no: x, caminho: `${caminho}/${x.local}` });
  }
  return null;
}

/* ===================================================================== */
/* 6. SERVIÇO SIMULADO (fictício, local)                                 */
/* ===================================================================== */

const CONTRATOS = {
  "CT-1001": [
    { numero: 1, vencimento: "2027-01-10", valor: "250.00", situacao: "paga" },
    { numero: 2, vencimento: "2027-02-10", valor: "250.00", situacao: "aberta" },
    { numero: 3, vencimento: "2027-03-10", valor: "250.00", situacao: "aberta" },
    { numero: 4, vencimento: "2027-04-10", valor: "250.00", situacao: "aberta" }
  ],
  "CT-2002": [
    { numero: 1, vencimento: "2027-01-25", valor: "99.90", situacao: "aberta" },
    { numero: 2, vencimento: "2027-02-25", valor: "99.90", situacao: "aberta" }
  ]
};

export const CONTRATO_COM_FALHA_INTERNA = "CT-0000";
export const SITUACOES = ["aberta", "paga", "todas"];

/** Envolve o conteúdo do Body num envelope da versão pedida (como o ASMX faz). */
function envelopeDeResposta(versao, conteudoDoBody) {
  const p = PREFIXO[versao];
  return `<?xml version="1.0" encoding="utf-8"?>\n<${p}:Envelope xmlns:${p}="${NS_DA_VERSAO[versao]}">\n  <${p}:Body>\n${conteudoDoBody}\n  </${p}:Body>\n</${p}:Envelope>`;
}

/**
 * Monta um Fault. `tipo` é "cliente" (a requisição está errada) ou "servidor" (falha interna); `detalhe` é XML já
 * pronto (e já escapado) ou "". Em 1.1 vira soap:Client/soap:Server; em 1.2, soap12:Sender/soap12:Receiver.
 */
export function montarFault(versao, tipo, mensagem, detalhe = "", subcodigo = "") {
  const p = PREFIXO[versao];
  const msg = escaparXml(mensagem);
  let corpo;
  if (versao === "1.1") {
    const codigo = { cliente: "Client", servidor: "Server", versao: "VersionMismatch", entender: "MustUnderstand" }[tipo];
    corpo = `    <${p}:Fault>\n      <faultcode>${p}:${codigo}</faultcode>\n      <faultstring>${msg}</faultstring>${detalhe ? `\n      <detail>${detalhe}</detail>` : ""}\n    </${p}:Fault>`;
  } else {
    const codigo = { cliente: "Sender", servidor: "Receiver", versao: "VersionMismatch", entender: "MustUnderstand" }[tipo];
    const sub = subcodigo ? `\n        <${p}:Subcode><${p}:Value>${escaparXml(subcodigo)}</${p}:Value></${p}:Subcode>` : "";
    corpo = `    <${p}:Fault>\n      <${p}:Code>\n        <${p}:Value>${p}:${codigo}</${p}:Value>${sub}\n      </${p}:Code>\n      <${p}:Reason><${p}:Text xml:lang="pt-BR">${msg}</${p}:Text></${p}:Reason>${detalhe ? `\n      <${p}:Detail>${detalhe}</${p}:Detail>` : ""}\n    </${p}:Fault>`;
  }
  return envelopeDeResposta(versao, corpo);
}

const respostaHttp = (status, versao, corpo) => ({
  status,
  cabecalhos: [
    ["Content-Type", `${versao === "1.2" ? "application/soap+xml" : "text/xml"}; charset=utf-8`],
    ["Content-Length", String(bytesUtf8(corpo))]
  ],
  corpo
});

/**
 * O serviço fictício. Recebe o que o HTTP traria — { contentType, soapAction, corpo } — e devolve
 * { status, cabecalhos, corpo }, como um ASMX do .NET: sucesso é HTTP 200; qualquer Fault é HTTP 500.
 *
 * Operação: ConsultarParcelas(codigoContrato, situacao?) no namespace NS_SERVICO. Contratos que existem: CT-1001
 * (4 parcelas) e CT-2002 (2). CT-0000 simula uma falha interna. Cabeçalho opcional <Autenticacao><Token>.
 */
export function responder({ contentType = "", soapAction = "", corpo = "" }) {
  const tipo = String(contentType).toLowerCase();
  const versaoDoHttp = tipo.includes("application/soap+xml") ? "1.2" : tipo.includes("text/xml") ? "1.1" : null;
  if (!versaoDoHttp) {
    const msg = "Tipo de conteúdo não suportado: use text/xml (SOAP 1.1) ou application/soap+xml (SOAP 1.2).";
    return { status: 415, cabecalhos: [["Content-Type", "text/plain; charset=utf-8"], ["Content-Length", String(bytesUtf8(msg))]], corpo: msg };
  }
  const falha = (versao, status, tipoFalha, mensagem, detalhe = "", sub = "") => respostaHttp(status, versao, montarFault(versao, tipoFalha, mensagem, detalhe, sub));

  let env;
  try {
    env = lerEnvelope(corpo);
  } catch (e) {
    if (e instanceof ErroXml) return falha(versaoDoHttp, 500, "cliente", `Não foi possível ler a requisição: ${e.message}.`);
    if (e instanceof ErroSoap) return falha(versaoDoHttp, 500, "versao", e.message);
    throw e;
  }
  const v = env.versao;
  if (v !== versaoDoHttp) {
    return falha(versaoDoHttp, 500, "versao", `O Content-Type diz SOAP ${versaoDoHttp}, mas o envelope é SOAP ${v}.`);
  }

  const acaoRecebida = String(soapAction).trim().replace(/^"|"$/g, "");
  const acaoEsperada = acaoPadrao(NS_SERVICO, "ConsultarParcelas");
  const operacaoNoCorpo = env.conteudo;

  // Cabeçalhos: o único que este serviço entende é <Autenticacao>; os outros, se obrigatórios, geram MustUnderstand.
  for (const c of env.cabecalhos) {
    const obrigatorio = c.atributos.some((a) => a.local === "mustUnderstand" && a.uri === env.raiz.uri && (a.valor === "1" || a.valor === "true"));
    if (c.local === "Autenticacao" && c.uri === NS_SERVICO) {
      if (textoDe(filho(c, "Token")) !== TOKEN_EXEMPLO) {
        return falha(v, 500, "cliente", "Token de autenticação inválido.", "<Erro><Codigo>401</Codigo></Erro>");
      }
    } else if (obrigatorio) {
      return falha(v, 500, "entender", `O cabeçalho obrigatório <${c.nome}> não é entendido por este serviço.`);
    }
  }

  if (v === "1.1" && acaoRecebida !== acaoEsperada) {
    return falha(v, 500, "cliente", `O serviço não reconheceu o valor do cabeçalho HTTP SOAPAction${acaoRecebida ? ` ("${acaoRecebida}")` : " (ausente)"}. Esperado: "${acaoEsperada}".`);
  }
  if (v === "1.2" && acaoRecebida && acaoRecebida !== acaoEsperada) {
    return falha(v, 500, "cliente", `A action "${acaoRecebida}" não corresponde a nenhuma operação deste serviço.`);
  }

  if (!operacaoNoCorpo) return falha(v, 500, "cliente", "O <Body> está vazio: falta o elemento da operação.");
  if (operacaoNoCorpo.local !== "ConsultarParcelas") {
    return falha(v, 500, "cliente", `A operação "${operacaoNoCorpo.local}" não existe neste serviço. Operação disponível: ConsultarParcelas.`);
  }
  if (operacaoNoCorpo.uri !== NS_SERVICO) {
    return falha(v, 500, "cliente", `O namespace da operação é "${operacaoNoCorpo.uri || "(nenhum)"}", mas o do serviço é "${NS_SERVICO}".`);
  }

  const codigo = textoDe(filho(operacaoNoCorpo, "codigoContrato"));
  const situacao = textoDe(filho(operacaoNoCorpo, "situacao")) || "todas";
  if (!codigo) return falha(v, 500, "cliente", "Informe o parâmetro codigoContrato.");
  if (!SITUACOES.includes(situacao)) return falha(v, 500, "cliente", `Situação "${situacao}" inválida. Use: ${SITUACOES.join(", ")}.`);

  if (codigo === CONTRATO_COM_FALHA_INTERNA) {
    return falha(v, 500, "servidor", "Falha interna simulada ao consultar as parcelas.", "<Erro><Codigo>500</Codigo><Mensagem>Falha simulada de propósito, para mostrar um Fault do servidor.</Mensagem></Erro>", "Simulado");
  }
  const parcelas = CONTRATOS[codigo];
  if (!parcelas) {
    return falha(v, 500, "cliente", `Contrato "${codigo}" não encontrado.`, `<Erro><Codigo>404</Codigo><Contrato>${escaparXml(codigo)}</Contrato></Erro>`);
  }

  const lista = parcelas.filter((p) => situacao === "todas" || p.situacao === situacao);
  const itens = lista.map((p) => `          <Parcela>\n            <Numero>${p.numero}</Numero>\n            <Vencimento>${p.vencimento}</Vencimento>\n            <Valor>${p.valor}</Valor>\n            <Situacao>${p.situacao}</Situacao>\n          </Parcela>`).join("\n");
  const conteudo =
    `    <ConsultarParcelasResponse xmlns="${NS_SERVICO}">\n      <ConsultarParcelasResult>\n        <CodigoContrato>${escaparXml(codigo)}</CodigoContrato>\n        <Parcelas>${itens ? `\n${itens}\n        ` : ""}</Parcelas>\n      </ConsultarParcelasResult>\n    </ConsultarParcelasResponse>`;
  return respostaHttp(200, v, envelopeDeResposta(v, conteudo));
}

/** Texto de uma resposta HTTP (linha de status, cabeçalhos e corpo), para mostrar na tela. */
export function textoDaResposta(r) {
  const razao = { 200: "OK", 415: "Unsupported Media Type", 500: "Internal Server Error" }[r.status] || "";
  return `HTTP/1.1 ${r.status} ${razao}\n${r.cabecalhos.map(([k, v]) => `${k}: ${v}`).join("\n")}\n\n${r.corpo}`;
}
