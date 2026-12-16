/* Lógica do "Layout de arquivo (posicional e CSV)": SEM DOM, para ter teste (scripts/tests/layout-arquivos.test.mjs).
 *
 * Um PROJETO de layout é a especificação de um cliente: as REGRAS (texto livre) e um ou mais LAYOUTS, cada um com a
 * tabela de campos e o rodapé — a mesma estrutura da planilha de documentação. A tela (layout-arquivos.js) só desenha
 * e chama estas funções.
 *
 * Mapa do arquivo:
 *   1. modelo      — criar projeto/layout/campo e recalcular posições
 *   2. extração    — "Valor (exemplo)": o MID da planilha, a partir de uma linha colada
 *   3. sp_help     — importar os campos de um `sp_help <tabela>` do SQL Server
 *   4. validação   — conferir cada linha do arquivo contra o layout
 *   5. exportação  — linhas da planilha .xlsx, modelos (CSV/posicional) e relatório de erros
 *   6. projeto .json — salvar e ler com checagem
 */
import { lerCsv } from "../csv-validator/parser.js";
import { cpfValido, cnpjValido } from "../../../assets/js/validar-documentos.js";

/* ===================================================================== */
/* 1. MODELO                                                             */
/* ===================================================================== */

export const TIPOS = [
  ["A", "A — Alfanumérico"],
  ["X", "X — Alfanumérico"],
  ["N", "N — Numérico"],
  ["D", "D — Data"]
];

export const FORMATOS = [
  ["fixo", "Fixo (posicional, .txt)"],
  ["delimitado", "Delimitado (.csv)"]
];

/** Conferência extra de um campo. "auto" deduz pelo nome (CPF, CNPJ, CEP, UF, e-mail). */
export const REGRAS_DE_CAMPO = [
  ["auto", "Automática (pelo nome)"],
  ["nenhuma", "Nenhuma"],
  ["cpf", "CPF (11 dígitos)"],
  ["cnpj", "CNPJ (14 dígitos)"],
  ["cpfcnpj", "CPF ou CNPJ"],
  ["cep", "CEP (8 dígitos)"],
  ["uf", "UF"],
  ["email", "E-mail"]
];

export const UFS = ["AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE",
  "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO"];

/** Campos de texto livre da seção REGRAS: [chave, rótulo, dica]. */
export const CAMPOS_REGRAS = [
  ["tipoArquivo", "Tipo de arquivo", "Ex.: .txt posicional (tamanho fixo) ou .csv delimitado por \";\""],
  ["padraoNome", "Padrão do nome do arquivo", "Ex.: NOMEDOARQUIVO_[DDMMAAAA].txt"],
  ["selecaoDados", "Regra de seleção dos dados", "Quais registros entram no arquivo."],
  ["regraRemessa", "Regra de remessa (incremental, batimento)", "Se o arquivo é incremental ou completo e como o batimento é feito."],
  ["ordemProcessamento", "Ordem de processamento dos arquivos", "Ex.: 1º Clientes, 2º Contratos, 3º Títulos."],
  ["relacionamentos", "Relacionamento entre os registros", "Ex.: Clientes => Contratos por ID_CLIENTE; Contratos => Títulos por ID_CONTRATO."],
  ["headerTrailer", "Header e Trailer", "Descreva a linha de cabeçalho e a de rodapé, se existirem."]
];

/** Id curto, só para ligar a linha da tabela ao campo na tela. Não é segurança. */
export function novoId() {
  return Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
}

export function novoCampo(dados = {}) {
  return {
    id: novoId(),
    nome: "",
    tipo: "A",
    tamanho: 0,
    decimal: null,
    descricao: "",
    exemploFormato: "",
    complemento: "",
    destino: "",
    chave: false,
    filler: false,
    regra: "auto",
    ...dados
  };
}

/** Linha de preenchimento ("Filler"/"Brancos"): ocupa posições, mas não é conferida. */
export function novoFiller(tamanho = 1) {
  return novoCampo({ nome: "FILLER", tipo: "A", tamanho, descricao: "Brancos", filler: true });
}

export function novoRodape() {
  return { sistema: "", nomeSistema: "", cliente: "", arquivoNome: "", arquivoCodigo: "", nomeArquivo: "", tamanhoRegistro: null };
}

export function novoLayout(dados = {}) {
  return {
    id: novoId(),
    nome: "Novo layout",
    formato: "fixo",
    separador: ";",
    linhaExemplo: "",
    campos: [],
    rodape: novoRodape(),
    ...dados
  };
}

export function novoProjeto(dados = {}) {
  const regras = {};
  for (const [chave] of CAMPOS_REGRAS) regras[chave] = "";
  return {
    versao: 1,
    id: novoId(),
    nome: "Novo projeto",
    rotuloDestino: "Destino",
    regras,
    layouts: [],
    atualizadoEm: new Date().toISOString(),
    ...dados
  };
}

function inteiroOuZero(v) {
  const n = Math.trunc(Number(v));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/**
 * Posição inicial/final de cada campo (só no layout fixo). Inicial = final do anterior + 1 (o primeiro é 1) e
 * final = inicial + tamanho - 1: quem digita só o Tamanho, como na planilha. Tamanho 0 não ocupa posição.
 * @returns {{inicial:number|null, final:number|null}[]} um item por campo, na mesma ordem
 */
export function calcularPosicoes(campos) {
  let proxima = 1;
  return campos.map((c) => {
    const tam = inteiroOuZero(c.tamanho);
    if (tam === 0) return { inicial: null, final: null };
    const inicial = proxima;
    proxima += tam;
    return { inicial, final: inicial + tam - 1 };
  });
}

export function somaTamanhos(campos) {
  return campos.reduce((s, c) => s + inteiroOuZero(c.tamanho), 0);
}

/** Tamanho que o arquivo deve ter por linha: o do rodapé, se preenchido; senão a soma dos campos. */
export function tamanhoEsperadoDoRegistro(layout) {
  const informado = inteiroOuZero(layout.rodape?.tamanhoRegistro);
  return informado || somaTamanhos(layout.campos);
}

/**
 * Aviso do rodapé: soma dos tamanhos diferente do "Tamanho do registro" (só no layout fixo).
 * @returns {string|null}
 */
export function avisoTamanhoRegistro(layout) {
  if (layout.formato !== "fixo") return null;
  const soma = somaTamanhos(layout.campos);
  const informado = inteiroOuZero(layout.rodape?.tamanhoRegistro);
  if (!informado) return soma ? `Tamanho do registro em branco: a validação vai usar a soma dos campos (${soma}).` : null;
  if (soma !== informado) return `A soma dos tamanhos dos campos (${soma}) é diferente do Tamanho do registro (${informado}).`;
  return null;
}

/* ===================================================================== */
/* 2. EXTRAÇÃO — "Valor (exemplo)"                                       */
/* ===================================================================== */

/**
 * Valor de cada campo na linha de exemplo colada: no fixo, o MID da planilha (posição inicial, tamanho); no
 * delimitado, o campo de mesmo Index depois de separar pelo delimitador.
 * @returns {(string|null)[]} um item por campo; null quando a linha não chega até o campo
 */
export function extrairValores(layout, linha) {
  const texto = String(linha ?? "").replace(/[\r\n]+$/, "");
  if (!texto) return layout.campos.map(() => null);

  if (layout.formato === "delimitado") {
    const registro = lerCsv(texto, layout.separador || ";").registros[0];
    const partes = registro ? registro.campos : [];
    return layout.campos.map((_, i) => (i < partes.length ? partes[i] : null));
  }
  const posicoes = calcularPosicoes(layout.campos);
  return layout.campos.map((_, i) => {
    const p = posicoes[i];
    if (p.inicial === null || p.inicial > texto.length) return null;
    return texto.slice(p.inicial - 1, p.final);
  });
}

/* ===================================================================== */
/* 3. IMPORTAR `sp_help`                                                 */
/* ===================================================================== */

/** Colunas de controle da carga: saem desmarcadas na importação (o usuário pode marcar de volta). */
export function ehColunaDeControle(nome) {
  const n = String(nome || "");
  return /^(rowid|row_id|processar|nome_?arquivo)$/i.test(n) || /^(Id|ID)($|[_A-Z0-9])/.test(n);
}

/**
 * Células de uma linha do resultado. Copiado da grade do SSMS vem separado por TAB; em modo texto as colunas são
 * alinhadas por espaços e células vazias (Prec/Scale de um varchar) somem se eu separar por espaços — por isso, nesse
 * caso, leio pelas posições em que cada nome começa na linha de cabeçalho (`deslocamentos`).
 */
function dividirCelulas(linha, deslocamentos = null) {
  if (linha.includes("\t")) return linha.split("\t").map((c) => c.trim());
  if (deslocamentos) return deslocamentos.map((ini, i) => linha.slice(ini, deslocamentos[i + 1]).trim());
  return linha.trim().split(/\s{2,}/).map((c) => c.trim());
}

function inteiroOuNulo(v) {
  const t = String(v ?? "").trim();
  return /^-?\d+$/.test(t) ? Number(t) : null;
}

/**
 * Converte o tipo do SQL Server em tipo/tamanho/decimal do layout.
 * Length do `sp_help` é em BYTES (nvarchar(50) = 100) e Prec é o número de dígitos.
 */
export function mapearTipoSql(tipoSql, length, prec, scale) {
  const t = String(tipoSql || "").toLowerCase();
  const aviso = [];
  const base = { tipo: "A", tamanho: 0, decimal: null, exemploFormato: "", aviso };
  const textoComLimite = (bytesPorCaractere) => {
    if (length === -1) {
      aviso.push(`${t}(max): tamanho assumido em 255, ajuste.`);
      return 255;
    }
    return Math.max(1, Math.round((length || 0) / bytesPorCaractere));
  };

  if (["varchar", "char", "text", "sysname"].includes(t)) return { ...base, tamanho: textoComLimite(1) };
  if (["nvarchar", "nchar", "ntext"].includes(t)) return { ...base, tamanho: textoComLimite(2) };
  if (["tinyint", "smallint", "int", "bigint"].includes(t)) return { ...base, tipo: "N", tamanho: prec || 10, decimal: 0 };
  if (t === "bit") return { ...base, tipo: "N", tamanho: 1, decimal: 0 };
  if (["decimal", "numeric", "money", "smallmoney"].includes(t)) {
    const casas = scale ?? 0;
    // +1 para o separador decimal ("000000000000,00"): é como o valor aparece no arquivo.
    return { ...base, tipo: "N", tamanho: (prec || 18) + (casas > 0 ? 1 : 0), decimal: casas };
  }
  if (["float", "real"].includes(t)) {
    aviso.push(`${t}: tamanho assumido em 20 e sem casas fixas, ajuste.`);
    return { ...base, tipo: "N", tamanho: 20, decimal: null };
  }
  if (t === "date") return { ...base, tipo: "D", tamanho: 10, exemploFormato: "YYYY-MM-DD" };
  if (["datetime", "datetime2", "smalldatetime", "datetimeoffset"].includes(t)) {
    return { ...base, tipo: "D", tamanho: 19, exemploFormato: "YYYY-MM-DD HH:MM:SS" };
  }
  if (t === "time") return { ...base, tamanho: 8, exemploFormato: "HH:MM:SS" };
  if (t === "uniqueidentifier") return { ...base, tamanho: 36 };
  aviso.push(`Tipo "${tipoSql}" sem mapeamento: tratado como alfanumérico, ajuste o tamanho.`);
  return { ...base, tamanho: length > 0 ? length : 255 };
}

/**
 * Lê a saída colada de `sp_help <tabela>` e devolve as colunas, já sugerindo o campo do layout.
 * O `sp_help` devolve vários blocos; o que interessa é o que começa na linha "Column_name".
 * @returns {{colunas: object[], avisos: string[]}}
 */
export function importarSpHelp(texto) {
  const linhas = String(texto || "").split(/\r?\n/);
  const avisos = [];
  const colunas = [];

  const inicio = linhas.findIndex((l) => dividirCelulas(l)[0]?.toLowerCase() === "column_name");
  if (inicio === -1) {
    return { colunas, avisos: ['Não achei a linha de cabeçalho "Column_name". Cole o resultado inteiro do sp_help (o bloco das colunas).'] };
  }

  // Modo texto: onde cada nome do cabeçalho começa (ver dividirCelulas).
  const deslocamentos = linhas[inicio].includes("\t") ? null : [...linhas[inicio].matchAll(/\S+/g)].map((m) => m.index);

  for (let i = inicio + 1; i < linhas.length; i += 1) {
    if (!linhas[i].trim()) {
      if (colunas.length) break; // linha em branco depois das colunas = fim do bloco
      continue;
    }
    if (/^[\s-]+$/.test(linhas[i])) continue; // a linha de traços "-----  ----" do modo texto
    const c = dividirCelulas(linhas[i], deslocamentos);
    // outro bloco do sp_help (Identity, Index_name…) ou linha curta demais para ser uma coluna
    if (c.length < 5 || !c[0] || /^(identity|rowguidcol|data_located_on_filegroup|index_name|constraint_type)$/i.test(c[0])) break;

    const length = inteiroOuNulo(c[3]);
    const prec = inteiroOuNulo(c[4]);
    const scale = inteiroOuNulo(c[5]);
    const mapa = mapearTipoSql(c[1], length, prec, scale);
    const calculada = /^(yes|sim|true|1)$/i.test(c[2] || "");
    const controle = ehColunaDeControle(c[0]) || calculada;
    colunas.push({
      nome: c[0],
      tipoSql: c[1],
      calculada,
      anulavel: /^(yes|sim|true|1)$/i.test(c[6] || ""),
      controle,
      motivoControle: calculada ? "coluna calculada" : controle ? "coluna de controle" : "",
      campo: { tipo: mapa.tipo, tamanho: mapa.tamanho, decimal: mapa.decimal, exemploFormato: mapa.exemploFormato },
      avisos: mapa.aviso
    });
  }
  if (!colunas.length) avisos.push("O cabeçalho foi encontrado, mas nenhuma coluna veio depois dele.");
  return { colunas, avisos };
}

/**
 * Transforma as colunas escolhidas em campos do layout.
 * @param {string} tabelaDestino se informada, preenche "Destino" como "TABELA > Coluna"
 */
export function colunasParaCampos(colunas, tabelaDestino = "") {
  const tabela = String(tabelaDestino || "").trim();
  return colunas.map((c) =>
    novoCampo({
      nome: c.nome,
      ...c.campo,
      destino: tabela ? `${tabela} > ${c.nome}` : "",
      complemento: c.avisos.join(" ")
    })
  );
}

/* ===================================================================== */
/* 4. VALIDAÇÃO                                                          */
/* ===================================================================== */

const soDigitos = (v) => String(v).replace(/\D/g, "");

function semAcento(s) {
  return String(s).normalize("NFD").replace(/[̀-ͯ]/g, "");
}

/** Palavras do nome do campo: "CodigoCPFCNPJ" → codigo, cpfcnpj; "Endereco_Email" → endereco, email. */
function palavrasDoNome(nome) {
  return semAcento(nome)
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((p) => p.toLowerCase());
}

/** Qual conferência extra vale para o campo (null = nenhuma). Respeita a escolha manual. */
export function regraDoCampo(campo) {
  if (campo.filler) return null;
  if (campo.regra && campo.regra !== "auto") return campo.regra === "nenhuma" ? null : campo.regra;
  if (campo.tipo === "D") return null;
  const colado = palavrasDoNome(campo.nome).join("");
  if (/cpf.?cnpj|cnpj.?cpf/.test(colado)) return "cpfcnpj";
  if (colado.includes("cnpj")) return "cnpj";
  if (colado.includes("cpf")) return "cpf";
  const p = palavrasDoNome(campo.nome);
  if (p.includes("cep")) return "cep";
  if (p.includes("uf")) return "uf";
  if (p.includes("email") || p.includes("mail")) return "email";
  return null;
}

/* ---- datas ---- */

const cacheDeFormatos = new Map();

/**
 * Compila um "Exemplo formato" (YYYY-MM-DD, AAAAMMDD, DD/MM/YYYY HH:MM:SS…) numa expressão regular e na lista de
 * partes. MM depois de HH ou de ":" é minuto; fora disso, mês. Qualquer outro caractere vale literalmente.
 */
export function compilarFormatoData(formato) {
  const chave = String(formato || "");
  if (cacheDeFormatos.has(chave)) return cacheDeFormatos.get(chave);
  const partes = [];
  let regex = "";
  let anterior = "";
  const re = /(YYYY|AAAA|YY|AA|MM|DD|HH|SS)|([^])/gi;
  let m;
  while ((m = re.exec(chave)) !== null) {
    if (m[2] !== undefined) {
      regex += m[2].replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      anterior = m[2];
      continue;
    }
    const tok = m[1].toUpperCase();
    let parte;
    if (tok === "YYYY" || tok === "AAAA") parte = { tipo: "ano4", n: 4 };
    else if (tok === "YY" || tok === "AA") parte = { tipo: "ano2", n: 2 };
    else if (tok === "DD") parte = { tipo: "dia", n: 2 };
    else if (tok === "HH") parte = { tipo: "hora", n: 2 };
    else if (tok === "SS") parte = { tipo: "segundo", n: 2 };
    else parte = { tipo: anterior === "HH" || anterior === ":" ? "minuto" : "mes", n: 2 };
    partes.push(parte);
    regex += `(\\d{${parte.n}})`;
    anterior = tok;
  }
  const compilado = { regex: new RegExp(`^${regex}$`), partes, valido: partes.length > 0 };
  cacheDeFormatos.set(chave, compilado);
  return compilado;
}

function diasDoMes(ano, mes) {
  if (mes === 2) return (ano % 4 === 0 && ano % 100 !== 0) || ano % 400 === 0 ? 29 : 28;
  return [4, 6, 9, 11].includes(mes) ? 30 : 31;
}

/** @returns {string|null} mensagem de erro, ou null se a data é válida no formato */
function conferirData(valor, formato) {
  const f = compilarFormatoData(formato);
  const m = f.regex.exec(valor);
  if (!m) return `Data fora do formato ${formato}.`;
  const v = {};
  f.partes.forEach((p, i) => { v[p.tipo] = Number(m[i + 1]); });
  const ano = v.ano4 ?? (v.ano2 !== undefined ? 2000 + v.ano2 : 2000);
  const mes = v.mes ?? 1;
  const dia = v.dia ?? 1;
  if (mes < 1 || mes > 12) return `Data inválida: mês ${String(mes).padStart(2, "0")} não existe.`;
  if (dia < 1 || dia > diasDoMes(ano, mes)) return `Data inválida: dia ${String(dia).padStart(2, "0")} não existe no mês ${String(mes).padStart(2, "0")}${v.ano4 ? `/${v.ano4}` : ""}.`;
  if (v.hora > 23 || v.minuto > 59 || v.segundo > 59) return "Data inválida: hora, minuto ou segundo fora do intervalo.";
  return null;
}

const FORMATOS_COMUNS_DE_DATA = ["YYYY-MM-DD", "DD/MM/YYYY", "AAAAMMDD", "DDMMAAAA", "YYYY-MM-DD HH:MM:SS", "DD/MM/YYYY HH:MM:SS", "YYYY-MM-DDTHH:MM:SS"];

/** @returns {string|null} */
export function validarData(valor, formato) {
  const f = String(formato || "").trim();
  if (f) return compilarFormatoData(f).valido ? conferirData(valor, f) : `O Exemplo formato "${f}" não parece um formato de data.`;
  // Sem formato informado: vale qualquer um dos mais comuns.
  return FORMATOS_COMUNS_DE_DATA.some((c) => conferirData(valor, c) === null)
    ? null
    : "Data inválida. Preencha o Exemplo formato do campo para uma conferência exata.";
}

/* ---- valor de um campo ---- */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const NOTACAO_CIENTIFICA = /^[+-]?\d+([.,]\d+)?[eE][+-]\d+$/;

/**
 * Confere o valor de UM campo.
 * @param {string} bruto valor como veio no arquivo
 * @param {object} campo campo do layout
 * @param {{formato:string}} contexto
 * @returns {{gravidade:'erro'|'aviso', codigo:string, mensagem:string}[]}
 */
export function validarValor(bruto, campo, contexto) {
  const achados = [];
  const add = (gravidade, codigo, mensagem) => achados.push({ gravidade, codigo, mensagem });
  if (campo.filler) return achados;

  const t = String(bruto ?? "").trim();
  if (t === "") {
    if (campo.chave) add("erro", "chave_vazia", "Campo chave vazio.");
    return achados;
  }

  const tamanho = inteiroOuZero(campo.tamanho);
  if (contexto.formato === "delimitado" && tamanho > 0 && t.length > tamanho) {
    add("erro", "tamanho", `Valor com ${t.length} caracteres; o tamanho do campo é ${tamanho}.`);
  }

  // O Excel troca números longos por notação científica ao abrir e salvar o arquivo.
  if (NOTACAO_CIENTIFICA.test(t)) {
    add("erro", "cientifica", `Notação científica (${t}): o arquivo passou pelo Excel e o valor foi alterado. Gere o arquivo de novo a partir da origem.`);
    return achados;
  }

  if (campo.tipo === "N") {
    const m = /^([+-]?\d+)(?:[.,](\d+))?$/.exec(t);
    if (!m) {
      add("erro", "numerico", /^[+-]?[\d.]+,\d+$/.test(t) && t.includes(".")
        ? "Valor numérico com separador de milhar; o arquivo não deve ter ponto de milhar."
        : "Valor não numérico.");
    } else {
      const casas = m[2] ? m[2].length : 0;
      const esperadas = inteiroOuZero(campo.decimal);
      if (esperadas > 0 && m[2] !== undefined && casas !== esperadas) add("erro", "decimal", `Esperadas ${esperadas} casas decimais, vieram ${casas}.`);
      else if (esperadas === 0 && m[2] !== undefined && campo.decimal !== null && campo.decimal !== "") add("erro", "decimal", "O campo é inteiro, mas veio com casas decimais.");
    }
  } else if (campo.tipo === "D") {
    const erroData = validarData(t, campo.exemploFormato);
    if (erroData) add("erro", "data", erroData);
  }

  conferirRegra(t, campo, add);
  return achados;
}

/** CPF, CNPJ, CEP, UF e e-mail — e a perda de zeros à esquerda que o Excel provoca. */
function conferirRegra(t, campo, add) {
  const regra = regraDoCampo(campo);
  const digitos = soDigitos(t);
  const soNumeros = /^\d+$/.test(t);
  const dicaZeros = (esperado) => (soNumeros && digitos.length < esperado && digitos.length >= esperado - 2
    ? " Provável perda de zeros à esquerda (o arquivo passou pelo Excel?)." : "");

  if (regra === "cpf" || regra === "cnpj" || regra === "cpfcnpj") {
    const pontuacao = !soNumeros;
    let ok = false;
    let valido = null;
    if (regra === "cpf") { ok = digitos.length === 11; valido = ok ? cpfValido(digitos) : null; }
    else if (regra === "cnpj") { ok = digitos.length === 14; valido = ok ? cnpjValido(digitos) : null; }
    else if (digitos.length === 11) { ok = true; valido = cpfValido(digitos); }
    else if (digitos.length === 14) {
      ok = true;
      // CPF com zeros à esquerda num campo de 14 posições (000 + 11 dígitos)
      valido = digitos.startsWith("000") ? cpfValido(digitos.slice(3)) : cnpjValido(digitos);
    }
    if (!ok) {
      const esperado = regra === "cpf" ? "11 dígitos" : regra === "cnpj" ? "14 dígitos" : "11 (CPF) ou 14 (CNPJ) dígitos";
      add("erro", "documento", `${regra === "cpfcnpj" ? "CPF/CNPJ" : regra.toUpperCase()} com ${digitos.length} dígitos; esperado ${esperado}.${dicaZeros(regra === "cnpj" ? 14 : 11)}`);
      return;
    }
    if (pontuacao) add("aviso", "pontuacao", "Documento com pontuação; o arquivo deve ter só dígitos.");
    if (valido === false) add("aviso", "digito", "Dígito verificador inválido.");
  } else if (regra === "cep") {
    if (digitos.length !== 8) add("erro", "cep", `CEP com ${digitos.length} dígitos; esperado 8.${dicaZeros(8)}`);
    else if (!soNumeros) add("aviso", "pontuacao", "CEP com pontuação; o arquivo deve ter só dígitos.");
  } else if (regra === "uf") {
    if (!UFS.includes(t.toUpperCase())) add("erro", "uf", `UF "${t}" inexistente.`);
  } else if (regra === "email") {
    if (!EMAIL.test(t)) add("erro", "email", "E-mail em formato inválido.");
  } else if (campo.tipo !== "N" && campo.tipo !== "D" && /^0+$/.test(String(campo.exemploFormato || "")) && soNumeros && t.length < campo.exemploFormato.length) {
    // Código preenchido com zeros (Exemplo formato "0000") que chegou mais curto: típico de arquivo aberto no Excel.
    add("aviso", "zeros", `Valor com ${t.length} dígitos; o formato ${campo.exemploFormato} pede ${campo.exemploFormato.length}. Provável perda de zeros à esquerda.`);
  }
}

/* ---- arquivo ---- */

/**
 * Decodifica os bytes do arquivo. Automático: tenta UTF-8 estrito e, se houver byte inválido, ISO-8859-1.
 * @param {ArrayBuffer|Uint8Array} bytes
 * @param {'auto'|'utf-8'|'iso-8859-1'} modo
 * @returns {{texto:string, codificacao:string}}
 */
export function decodificarArquivo(bytes, modo = "auto") {
  const dados = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const sem = (t) => t.replace(/^﻿/, "");
  if (modo === "iso-8859-1") return { texto: new TextDecoder("iso-8859-1").decode(dados), codificacao: "ISO-8859-1" };
  if (modo === "utf-8") return { texto: sem(new TextDecoder("utf-8").decode(dados)), codificacao: "UTF-8" };
  try {
    return { texto: sem(new TextDecoder("utf-8", { fatal: true }).decode(dados)), codificacao: "UTF-8 (detectado)" };
  } catch {
    return { texto: new TextDecoder("iso-8859-1").decode(dados), codificacao: "ISO-8859-1 (detectado)" };
  }
}

/** Linhas do arquivo posicional (a última, se vazia, é só o fim do arquivo). */
function dividirLinhasFixas(texto) {
  const linhas = String(texto).split(/\r\n|\n|\r/);
  if (linhas.length && linhas[linhas.length - 1] === "") linhas.pop();
  return linhas.map((conteudo, i) => ({ linha: i + 1, conteudo }));
}

const cederVez = () => new Promise((resolver) => setTimeout(resolver, 0));

/**
 * Valida o arquivo inteiro contra o layout. Processa em lotes e devolve a vez ao navegador entre eles, para a
 * tela não congelar com alguns milhares de linhas.
 *
 * @param {string} texto conteúdo já decodificado
 * @param {object} layout
 * @param {{temCabecalho?:boolean, temRodape?:boolean, tamanhoLote?:number}} opcoes
 * @param {(feitos:number, total:number)=>void} [aoProgresso]
 */
export async function validarArquivo(texto, layout, opcoes = {}, aoProgresso = () => {}) {
  const achados = [];
  const porCampo = new Map();
  const nomeDoCampo = (i) => layout.campos[i]?.nome || `Campo ${i + 1}`;
  const registrar = (linha, indice, valor, gravidade, codigo, mensagem) => {
    achados.push({ linha, indice, campo: indice === null ? "(linha)" : nomeDoCampo(indice), valor, gravidade, codigo, mensagem });
    const chave = indice === null ? -1 : indice;
    const t = porCampo.get(chave) || { indice, campo: indice === null ? "(linha)" : nomeDoCampo(indice), erros: 0, avisos: 0 };
    if (gravidade === "erro") t.erros += 1; else t.avisos += 1;
    porCampo.set(chave, t);
  };

  const fixo = layout.formato !== "delimitado";
  let registros; // [{linha, conteudo? , campos?}]
  if (fixo) registros = dividirLinhasFixas(texto);
  else registros = lerCsv(texto, layout.separador || ";").registros.map((r) => ({ linha: r.linha, campos: r.campos }))
    .filter((r, i, todos) => !(i === todos.length - 1 && r.campos.length === 1 && r.campos[0] === ""));

  const notas = [];
  if (fixo && /[^\x00-\xFF]/.test(texto)) notas.push("O arquivo tem caracteres fora do ISO-8859-1 (UTF-8?). Na posicional o tamanho é contado em caracteres, não em bytes.");

  // Cabeçalho (primeira linha) e rodapé/trailer (última linha) não são registros de dados.
  let cabecalho = null;
  if (opcoes.temCabecalho && registros.length) cabecalho = registros.shift();
  if (opcoes.temRodape && registros.length) registros.pop();

  // Conferência do cabeçalho do CSV contra os nomes dos campos (aviso: o nome não costuma ser cobrado na carga).
  if (!fixo && cabecalho) {
    cabecalho.campos.forEach((nome, i) => {
      const esperado = layout.campos[i]?.nome;
      if (esperado && nome.trim().toLowerCase() !== esperado.toLowerCase()) {
        registrar(cabecalho.linha, i, nome, "aviso", "cabecalho", `Cabeçalho "${nome.trim()}" é diferente do nome do campo no layout ("${esperado}").`);
      }
    });
  }

  const total = registros.length;
  const esperadoFixo = tamanhoEsperadoDoRegistro(layout);
  const posicoes = fixo ? calcularPosicoes(layout.campos) : [];
  const lote = opcoes.tamanhoLote || 500;
  const comProblema = new Set();
  const comErro = new Set();

  for (let i = 0; i < total; i += 1) {
    const r = registros[i];
    const antes = achados.length;

    if (fixo) {
      if (r.conteudo === "") registrar(r.linha, null, "", "aviso", "linha_vazia", "Linha em branco.");
      else if (esperadoFixo && r.conteudo.length !== esperadoFixo) {
        registrar(r.linha, null, `${r.conteudo.length} posições`, "erro", "tamanho_linha", `Linha com ${r.conteudo.length} posições; o Tamanho do registro é ${esperadoFixo}.`);
      } else {
        layout.campos.forEach((campo, k) => {
          const p = posicoes[k];
          if (p.inicial === null || campo.filler) return;
          const valor = r.conteudo.slice(p.inicial - 1, p.final);
          for (const a of validarValor(valor, campo, { formato: "fixo" })) registrar(r.linha, k, valor.trim(), a.gravidade, a.codigo, a.mensagem);
        });
      }
    } else if (layout.campos.length > 1 && r.campos.length === 1 && r.campos[0].trim() === "") {
      registrar(r.linha, null, "", "aviso", "linha_vazia", "Linha em branco.");
    } else if (layout.campos.length && r.campos.length !== layout.campos.length) {
      registrar(r.linha, null, `${r.campos.length} colunas`, "erro", "colunas", `Linha com ${r.campos.length} colunas; o layout tem ${layout.campos.length}.`);
    } else {
      layout.campos.forEach((campo, k) => {
        for (const a of validarValor(r.campos[k], campo, { formato: "delimitado" })) registrar(r.linha, k, r.campos[k], a.gravidade, a.codigo, a.mensagem);
      });
    }

    if (achados.length > antes) {
      comProblema.add(r.linha);
      if (achados.slice(antes).some((a) => a.gravidade === "erro")) comErro.add(r.linha);
    }
    if ((i + 1) % lote === 0) {
      aoProgresso(i + 1, total);
      await cederVez();
    }
  }
  aoProgresso(total, total);

  const erros = achados.filter((a) => a.gravidade === "erro").length;
  return {
    achados,
    notas,
    resumo: {
      registros: total,
      registrosComErro: comErro.size,
      registrosComAviso: comProblema.size - comErro.size,
      registrosOk: total - comProblema.size,
      erros,
      avisos: achados.length - erros,
      porCampo: [...porCampo.values()].sort((a, b) => (b.erros + b.avisos) - (a.erros + a.avisos))
    }
  };
}

/* ===================================================================== */
/* 5. EXPORTAÇÃO                                                         */
/* ===================================================================== */

const ROTULO_FORMATO = { fixo: "Fixo", delimitado: "Delimitado" };

/** Nome de aba do Excel: até 31 caracteres, sem []:*?/\ e sem repetir. */
export function nomeDeAba(nome, usados) {
  let base = String(nome || "Layout").replace(/[[\]:*?/\\]/g, " ").replace(/\s+/g, " ").trim().slice(0, 31) || "Layout";
  let candidato = base;
  for (let n = 2; usados.has(candidato.toLowerCase()); n += 1) {
    const sufixo = ` (${n})`;
    candidato = base.slice(0, 31 - sufixo.length) + sufixo;
  }
  usados.add(candidato.toLowerCase());
  return candidato;
}

/**
 * Célula com fórmula: o Excel recalcula ao abrir; `v` é o valor já calculado aqui (para quem só pré-visualiza).
 * O tipo (`t`: n = número, s = texto) vai explícito, senão o SheetJS grava o resultado de toda fórmula como texto.
 */
const formula = (f, v) => ({ f, v, t: typeof v === "number" ? "n" : "s" });

/**
 * Aba REGRAS no jeito da planilha de documentação: tudo na coluna B (a A é só margem) — "Rótulo: valor" nos três
 * primeiros itens e, nos demais, um título seguido do texto.
 */
function linhasDeRegras(projeto) {
  const r = projeto.regras || {};
  const bloco = (titulo, texto) => [[], ["", titulo], ["", texto ?? ""]];
  return [
    ["", `Projeto: ${projeto.nome}`],
    ["", `Tipo de arquivo: ${r.tipoArquivo ?? ""}`],
    ["", `Arquivo: ${r.padraoNome ?? ""}`],
    ["", `Seleção de dados: ${r.selecaoDados ?? ""}`],
    ...bloco("Regra de remessas", r.regraRemessa),
    ...bloco("Ordem de processamento dos arquivos", r.ordemProcessamento),
    ...bloco("Associação de tipos (relacionamento entre os registros)", r.relacionamentos),
    ...bloco("Header e Trailer", r.headerTrailer)
  ];
}

/**
 * Abas da planilha, seguindo as planilhas de documentação de layout:
 *  - REGRAS (ver linhasDeRegras) e uma aba por layout, com o NOME DO LAYOUT na aba;
 *  - a tabela de campos começa na linha 1 (sem título nem linha em branco antes);
 *  - no layout fixo as posições são FÓRMULAS (inicial = final do anterior + 1; final = inicial + tamanho - 1), como
 *    na planilha: mudou o Tamanho no Excel, o resto se recalcula;
 *  - a linha de exemplo colada vai na célula do cabeçalho da coluna "Valor (exemplo)" (J1), e cada valor é uma
 *    fórmula sobre ela: MID($J$1;inicial;tamanho) no fixo e, no delimitado, o truque de SUBSTITUTE/REPT que separa
 *    pelo delimitador. Sem linha de exemplo, J1 fica com o título da coluna e os valores vazios;
 *  - depois da tabela, o rodapé (Sistema; Arquivo).
 * Uma célula com fórmula é um objeto {f, v, t}; as demais, valores simples.
 * @returns {{nome:string, linhas:any[][], larguras:number[]}[]}
 */
export function montarPlanilhas(projeto) {
  const usados = new Set(["regras"]);
  const abas = [{ nome: "REGRAS", linhas: linhasDeRegras(projeto), larguras: [3, 120] }];

  const destino = projeto.rotuloDestino || "Destino";
  for (const layout of projeto.layouts) {
    const fixo = layout.formato !== "delimitado";
    const posicoes = calcularPosicoes(layout.campos);
    const temLinha = Boolean(String(layout.linhaExemplo || "").trim());
    const valores = extrairValores(layout, layout.linhaExemplo);
    // Fórmula de posição só quando todos os campos têm tamanho: com um tamanho vazio a cadeia "final + 1" quebraria.
    const comFormulaDePosicao = fixo && layout.campos.every((c) => inteiroOuZero(c.tamanho) > 0);
    const sep = layout.separador || ";";
    const sepFormula = sep === "\t" ? "CHAR(9)" : `"${sep.replace(/"/g, '""')}"`;

    const linhas = [[
      "Index", "Campo", "Tipo", "Posição inicial", "Posição final", "Tamanho", "Decimal", "Descrição",
      "Exemplo formato", temLinha ? layout.linhaExemplo.replace(/[\r\n]+$/, "") : "Valor (exemplo)", "Complemento", destino, "Campo chave"
    ]];
    layout.campos.forEach((c, i) => {
      const linha = i + 2; // linha do Excel (a 1 é o cabeçalho)
      let inicial = fixo ? posicoes[i].inicial ?? "" : "";
      let final = fixo ? posicoes[i].final ?? "" : "";
      if (comFormulaDePosicao) {
        if (i > 0) inicial = formula(`E${linha - 1}+1`, inicial);
        final = formula(`D${linha}+F${linha}-1`, final);
      }
      let valor = "";
      if (temLinha) {
        const v = valores[i] ?? "";
        valor = fixo
          ? formula(`MID($J$1,D${linha},F${linha})`, v)
          : formula(`TRIM(MID(SUBSTITUTE($J$1,${sepFormula},REPT(" ",300)),(A${linha}-1)*300+1,300))`, v.trim());
      }
      linhas.push([i + 1, c.nome, c.tipo, inicial, final, inteiroOuZero(c.tamanho) || "", c.decimal ?? "", c.descricao,
        c.exemploFormato, valor, c.complemento, c.destino, c.chave ? "X" : ""]);
    });

    const r = layout.rodape || novoRodape();
    linhas.push([]);
    linhas.push(["Sistema", "Nome do sistema", "Cliente"]);
    linhas.push([r.sistema, r.nomeSistema, r.cliente]);
    linhas.push([]);
    linhas.push(["Arquivo", "Nome", "Código", "Nome do arquivo", "Tamanho do registro", "Formato", ...(fixo ? [] : ["Separador"])]);
    linhas.push(["", r.arquivoNome, r.arquivoCodigo, r.nomeArquivo, fixo ? tamanhoEsperadoDoRegistro(layout) || "" : "",
      ROTULO_FORMATO[layout.formato] || "Fixo", ...(fixo ? [] : [layout.separador || ";"])]);
    abas.push({ nome: nomeDeAba(layout.nome, usados), linhas, larguras: [6, 30, 5, 14, 12, 9, 8, 50, 22, 40, 30, 32, 12] });
  }
  return abas;
}

/** Cabeçalho do CSV com os nomes dos campos. */
export function montarModeloCsv(layout) {
  const sep = layout.separador || ";";
  const aspas = (t) => (t.includes(sep) || /["\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t);
  return layout.campos.map((c) => aspas(c.nome)).join(sep) + "\r\n";
}

/**
 * Uma linha posicional de exemplo: cada campo recebe o Exemplo formato (se couber), senão zeros (N) ou brancos,
 * sempre com o tamanho certo — para o cliente ver onde cada coisa cai.
 */
export function montarModeloPosicional(layout) {
  let linha = "";
  for (const c of layout.campos) {
    const tam = inteiroOuZero(c.tamanho);
    if (!tam) continue;
    const exemplo = c.filler ? "" : String(c.exemploFormato || "");
    let v = exemplo.length > tam ? exemplo.slice(0, tam) : exemplo;
    v = c.tipo === "N" ? (v || "0").padStart(tam, "0") : v.padEnd(tam, " ");
    linha += v;
  }
  return linha + "\r\n";
}

/** Gera os bytes ISO-8859-1 (arquivos de cliente costumam ser assim). Caractere fora do intervalo vira "?". */
export function codificarIso88591(texto) {
  const bytes = new Uint8Array(texto.length);
  for (let i = 0; i < texto.length; i += 1) {
    const c = texto.charCodeAt(i);
    bytes[i] = c < 256 ? c : 63;
  }
  return bytes;
}

/** Relatório de erros em CSV (";" e BOM, para abrir no Excel em português). */
export function montarRelatorioCsv(achados) {
  const celula = (v) => {
    let t = String(v ?? "");
    if (/^[=+\-@]/.test(t)) t = `'${t}`; // não deixa o Excel tratar o valor do arquivo como fórmula
    return /[;"\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  const linhas = [["Linha", "Campo", "Valor", "Gravidade", "Problema"].join(";")];
  for (const a of achados) linhas.push([a.linha, a.campo, a.valor, a.gravidade === "erro" ? "Erro" : "Aviso", a.mensagem].map(celula).join(";"));
  return "﻿" + linhas.join("\r\n") + "\r\n";
}

/** Nome de arquivo seguro a partir de um título. */
export function nomeDeArquivo(titulo, extensao) {
  const base = semAcento(titulo || "layout").replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^_+|_+$/g, "") || "layout";
  return `${base}.${extensao}`;
}

/* ===================================================================== */
/* 6. PROJETO .json                                                      */
/* ===================================================================== */

export function serializarProjeto(projeto) {
  return JSON.stringify(projeto, null, 2);
}

function textoOuVazio(v) {
  return typeof v === "string" ? v : v == null ? "" : String(v);
}

/** Aceita só o que o formato conhece e preenche o que faltar; o resto do arquivo importado é ignorado. */
export function normalizarProjeto(bruto) {
  if (!bruto || typeof bruto !== "object" || !Array.isArray(bruto.layouts)) {
    throw new Error("O arquivo não é um projeto de layout (falta a lista de layouts).");
  }
  const base = novoProjeto();
  const regras = {};
  for (const [chave] of CAMPOS_REGRAS) regras[chave] = textoOuVazio(bruto.regras?.[chave]);
  return {
    versao: 1,
    id: textoOuVazio(bruto.id) || base.id,
    nome: textoOuVazio(bruto.nome) || "Projeto importado",
    rotuloDestino: textoOuVazio(bruto.rotuloDestino) || "Destino",
    regras,
    atualizadoEm: textoOuVazio(bruto.atualizadoEm) || base.atualizadoEm,
    layouts: bruto.layouts.map((l) => {
      const r = l?.rodape || {};
      return novoLayout({
        id: textoOuVazio(l?.id) || novoId(),
        nome: textoOuVazio(l?.nome) || "Layout",
        formato: l?.formato === "delimitado" ? "delimitado" : "fixo",
        separador: textoOuVazio(l?.separador) || ";",
        linhaExemplo: textoOuVazio(l?.linhaExemplo),
        rodape: {
          sistema: textoOuVazio(r.sistema), nomeSistema: textoOuVazio(r.nomeSistema), cliente: textoOuVazio(r.cliente),
          arquivoNome: textoOuVazio(r.arquivoNome), arquivoCodigo: textoOuVazio(r.arquivoCodigo), nomeArquivo: textoOuVazio(r.nomeArquivo),
          tamanhoRegistro: inteiroOuZero(r.tamanhoRegistro) || null
        },
        campos: (Array.isArray(l?.campos) ? l.campos : []).map((c) =>
          novoCampo({
            id: textoOuVazio(c?.id) || novoId(),
            nome: textoOuVazio(c?.nome),
            tipo: ["A", "X", "N", "D"].includes(c?.tipo) ? c.tipo : "A",
            tamanho: inteiroOuZero(c?.tamanho),
            decimal: Number.isFinite(Number(c?.decimal)) && c?.decimal !== null && c?.decimal !== "" ? Math.max(0, Math.trunc(Number(c.decimal))) : null,
            descricao: textoOuVazio(c?.descricao),
            exemploFormato: textoOuVazio(c?.exemploFormato),
            complemento: textoOuVazio(c?.complemento),
            destino: textoOuVazio(c?.destino),
            chave: c?.chave === true,
            filler: c?.filler === true,
            regra: REGRAS_DE_CAMPO.some(([v]) => v === c?.regra) ? c.regra : "auto"
          }))
      });
    })
  };
}

export function lerProjetoJson(texto) {
  let bruto;
  try {
    bruto = JSON.parse(texto);
  } catch {
    throw new Error("O arquivo não é um JSON válido.");
  }
  return normalizarProjeto(bruto);
}
