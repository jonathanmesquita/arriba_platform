/* Tela do "Mensagens SOAP: montar, enviar e ler". A lógica (envelope, leitura de XML, serviço simulado) está em
 * soap-logica.js e tem teste; aqui só se desenha e se liga botão a função.
 *
 * Regras da tela:
 *  - tudo que o usuário digita ou que vem de um XML colado entra por textContent/value, nunca por innerHTML;
 *  - nada de style="…" (CSP): as classes estão em soap.css;
 *  - NENHUMA rede: o "envio" é uma chamada de função ao serviço simulado, dentro da página.
 */
import * as S from "./soap-logica.js";
import { configExemplo, respostaComAtributos, respostaDeFalha, respostaDeSucesso } from "./soap-exemplos.js";

const $ = (id) => document.getElementById(id);

function criar(tag, atributos = {}, texto = "") {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, v);
  if (texto !== "") e.textContent = texto;
  return e;
}
const limpar = (e) => { while (e.firstChild) e.removeChild(e.firstChild); };

/* ===================================================================== */
/* 1. FORMULÁRIO                                                         */
/* ===================================================================== */

function linhaDeParametro(p = { nome: "", tipo: "string", valor: "" }) {
  const tr = criar("tr");
  const campo = (prop, rotulo, classe) => {
    const i = criar("input", { type: "text", class: `form-control campo-tabela ${classe}`, "data-prop": prop, "aria-label": rotulo, autocomplete: "off", spellcheck: "false" });
    i.value = p[prop];
    const td = criar("td");
    td.append(i);
    return td;
  };
  const tdTipo = criar("td");
  const sel = criar("select", { class: "form-select campo-tabela c-tipo", "data-prop": "tipo", "aria-label": "Tipo XSD do parâmetro" });
  for (const t of S.TIPOS_XSD) sel.append(criar("option", { value: t }, t));
  sel.value = p.tipo;
  tdTipo.append(sel);
  const tdRemover = criar("td");
  const rm = criar("button", { type: "button", class: "btn-icone", "data-acao": "remover", "aria-label": "Remover parâmetro", title: "Remover parâmetro" });
  rm.append(criar("i", { class: "fa-solid fa-trash", "aria-hidden": "true" }));
  tdRemover.append(rm);
  tr.append(campo("nome", "Nome do parâmetro", "c-nome"), tdTipo, campo("valor", "Valor do parâmetro", "c-valor"), tdRemover);
  return tr;
}

function desenharParametros(lista) {
  const corpo = $("tabelaParametros").tBodies[0];
  limpar(corpo);
  for (const p of lista) corpo.append(linhaDeParametro(p));
}

const lerParametros = () => [...$("tabelaParametros").tBodies[0].rows].map((tr) => ({
  nome: tr.querySelector('[data-prop="nome"]').value.trim(),
  tipo: tr.querySelector('[data-prop="tipo"]').value,
  valor: tr.querySelector('[data-prop="valor"]').value
}));

const lerItensDoCabecalho = () => $("cabItens").value.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
  const k = l.indexOf("=");
  return k < 0 ? { nome: l, valor: "" } : { nome: l.slice(0, k).trim(), valor: l.slice(k + 1) };
});

function lerFormulario() {
  return {
    url: $("url").value.trim(),
    versao: $("versao").value,
    operacao: $("operacao").value.trim(),
    espaco: $("espaco").value.trim(),
    acao: $("acao").value,
    parametros: lerParametros(),
    cabecalho: { usar: $("usarCabecalho").checked, nome: $("cabNome").value.trim(), itens: lerItensDoCabecalho() }
  };
}

function preencherFormulario(c) {
  $("url").value = c.url;
  $("versao").value = c.versao;
  $("operacao").value = c.operacao;
  $("espaco").value = c.espaco;
  $("acao").value = c.acao;
  desenharParametros(c.parametros);
  $("usarCabecalho").checked = c.cabecalho.usar;
  $("cabNome").value = c.cabecalho.nome;
  $("cabItens").value = c.cabecalho.itens.map((i) => `${i.nome}=${i.valor}`).join("\n");
}

/* ===================================================================== */
/* 2. ENVELOPE E REQUISIÇÃO                                              */
/* ===================================================================== */

const estado = { requisicaoOk: false };

function mostrarAvisos(erros, avisos) {
  const caixa = $("avisosMontagem");
  limpar(caixa);
  const itens = [...erros.map((m) => ["erro", m]), ...avisos.map((m) => ["aviso", m])];
  caixa.className = itens.length ? `validation-msg${erros.length ? " erro" : ""}` : "hidden";
  if (!itens.length) return;
  caixa.append(criar("p", {}, erros.length ? "Corrija antes de enviar:" : "Atenção:"));
  const ul = criar("ul");
  for (const [, m] of itens) ul.append(criar("li", {}, m));
  caixa.append(ul);
}

/** Recalcula tudo a partir do formulário. Com "editar à mão" ligado, o XML da caixa manda e o formulário só fornece URL/ação. */
function atualizar() {
  const config = lerFormulario();
  const manual = $("editarXml").checked;
  const paraValidar = manual ? { ...config, parametros: [], cabecalho: { usar: false } } : config;
  const { erros, avisos } = S.validarRequisicao(paraValidar);
  mostrarAvisos(erros, avisos);
  estado.requisicaoOk = !erros.length;
  $("btnEnviar").disabled = !estado.requisicaoOk;
  $("btnCopiar").disabled = !estado.requisicaoOk;
  if (erros.length) {
    $("saidaHttp").textContent = "";
    if (!manual) $("envelopeXml").value = "";
    return;
  }
  if (!manual) $("envelopeXml").value = S.montarEnvelope(config);
  const requisicao = S.montarRequisicaoHttp({ versao: config.versao, url: config.url, acao: S.acaoEfetiva(config), corpo: $("envelopeXml").value });
  $("saidaHttp").textContent = requisicao.texto.slice(0, requisicao.texto.length - requisicao.corpo.length).trimEnd();
}

function requisicaoCompleta() {
  const config = lerFormulario();
  return S.montarRequisicaoHttp({ versao: config.versao, url: config.url, acao: S.acaoEfetiva(config), corpo: $("envelopeXml").value }).texto;
}

async function copiar() {
  const texto = requisicaoCompleta();
  try {
    await navigator.clipboard.writeText(texto);
    $("estadoEnvio").textContent = "Requisição copiada (cabeçalhos e envelope).";
  } catch {
    $("estadoEnvio").textContent = "Não foi possível copiar automaticamente. Selecione o texto nas caixas acima e copie.";
  }
}

function enviar() {
  if (!estado.requisicaoOk) return;
  const config = lerFormulario();
  const resposta = S.responder({
    contentType: config.versao === "1.2" ? "application/soap+xml; charset=utf-8" : "text/xml; charset=utf-8",
    soapAction: S.acaoEfetiva(config),
    corpo: $("envelopeXml").value
  });
  $("respostaHttp").textContent = S.textoDaResposta(resposta);
  $("respostaHttp").classList.remove("hidden");
  const falha = resposta.status !== 200;
  const aviso = falha ? " (o Fault está na seção 2, Ler uma resposta)" : "";
  $("estadoEnvio").textContent = `Resposta do serviço simulado: HTTP ${resposta.status}${aviso}. Nenhuma rede foi usada.`;
  $("respostaXml").value = resposta.corpo;
  ler();
  $("secao-ler").scrollIntoView({ behavior: "smooth", block: "start" });
}

/* ===================================================================== */
/* 3. LER                                                                */
/* ===================================================================== */

function item(rotulo, valor, classe = "") {
  const d = criar("div", { class: "summary-item" });
  d.append(criar("span", {}, rotulo), criar("strong", classe ? { class: classe } : {}, valor));
  return d;
}

function desenharFalha(f) {
  const dl = $("leituraFalhaDados");
  limpar(dl);
  const linhas = [["Código", f.codigo || "(vazio)"]];
  if (f.subcodigo) linhas.push(["Subcódigo", f.subcodigo]);
  linhas.push(["Mensagem", f.texto || "(vazia)"]);
  if (f.idioma) linhas.push(["Idioma", f.idioma]);
  if (f.ator) linhas.push([f.versao === "1.1" ? "Ator (faultactor)" : "Papel/nó", f.ator]);
  for (const [k, v] of linhas) dl.append(criar("dt", {}, k), criar("dd", {}, v));
  $("leituraFalhaExplica").textContent = `O que isso quer dizer: ${S.explicarFalha(f.codigo)}`;
  $("leituraFalhaDetalhe").textContent = f.detalhe ? S.serializar(f.detalhe) : "(o serviço não mandou detalhe)";
}

function desenharTabela(t) {
  const tabela = $("tabelaLista");
  limpar(tabela);
  const cab = criar("tr");
  for (const c of t.colunas) cab.append(criar("th", {}, c));
  const thead = criar("thead");
  thead.append(cab);
  const tbody = criar("tbody");
  for (const linha of t.linhas) {
    const tr = criar("tr");
    for (const v of linha) tr.append(criar("td", { class: "valor" }, v));
    tbody.append(tr);
  }
  tabela.append(thead, tbody);
  $("legendaTabela").textContent = `${t.linhas.length} registros em ${t.caminho}.`;
}

function desenharCampos(campos) {
  const corpo = $("tabelaCampos").tBodies[0];
  limpar(corpo);
  for (const c of campos) {
    const tr = criar("tr");
    tr.append(criar("td", { class: "valor" }, c.caminho), criar("td", { class: "valor" }, c.valor));
    corpo.append(tr);
  }
}

function ler() {
  const texto = $("respostaXml").value;
  $("leitura").classList.remove("hidden");
  const caixaErro = $("leituraErro");
  const ok = $("leituraOk");
  caixaErro.classList.add("hidden");
  ok.classList.add("hidden");
  if (!texto.trim()) {
    caixaErro.textContent = "Cole um envelope SOAP na caixa acima.";
    caixaErro.classList.remove("hidden");
    return;
  }
  let env;
  try {
    env = S.lerEnvelope(texto);
  } catch (e) {
    if (!(e instanceof S.ErroXml) && !(e instanceof S.ErroSoap)) throw e;
    caixaErro.textContent = e instanceof S.ErroXml ? `O XML não está bem formado: ${e.message}.` : e.message;
    caixaErro.classList.remove("hidden");
    return;
  }

  const resumo = $("leituraResumo");
  limpar(resumo);
  resumo.append(
    item("Versão do SOAP", env.versao),
    env.fault ? item("Tipo da mensagem", "Fault (falha)", "ruim") : item("Tipo da mensagem", env.conteudo ? "Operação ou resposta" : "Body vazio", env.conteudo ? "bom" : ""),
    item("Elemento do Body", env.fault ? "Fault" : env.conteudo ? env.conteudo.local : "(nenhum)"),
    item("Cabeçalhos SOAP", String(env.cabecalhos.length)),
    item("Tamanho", `${S.bytesUtf8(texto)} bytes`)
  );

  $("leituraFalha").classList.toggle("hidden", !env.fault);
  if (env.fault) desenharFalha(env.fault);

  const tabela = env.conteudo ? S.acharTabela(env.conteudo) : null;
  $("blocoTabela").classList.toggle("hidden", !tabela);
  if (tabela) desenharTabela(tabela);

  const campos = env.conteudo ? S.achatar(env.conteudo) : [];
  $("blocoCampos").classList.toggle("hidden", !campos.length);
  desenharCampos(campos);

  $("leituraXml").textContent = S.serializar(env.raiz);
  ok.classList.remove("hidden");
}

function carregarResposta(texto) {
  $("respostaXml").value = texto;
  ler();
}

/* ===================================================================== */
/* 4. INÍCIO                                                             */
/* ===================================================================== */

function carregarExemplo() {
  $("editarXml").checked = false;
  $("envelopeXml").readOnly = true;
  preencherFormulario(configExemplo($("versao").value));
  atualizar();
}

function iniciar() {
  $("btnExemplo").addEventListener("click", carregarExemplo);
  $("btnAddParametro").addEventListener("click", () => { $("tabelaParametros").tBodies[0].append(linhaDeParametro()); atualizar(); });
  $("tabelaParametros").addEventListener("click", (e) => {
    const botao = e.target.closest('[data-acao="remover"]');
    if (!botao) return;
    botao.closest("tr").remove();
    atualizar();
  });
  const form = $("formMontar");
  form.addEventListener("input", atualizar);
  form.addEventListener("change", atualizar);
  $("editarXml").addEventListener("change", () => {
    $("envelopeXml").readOnly = !$("editarXml").checked;
    atualizar();
  });
  $("envelopeXml").addEventListener("input", atualizar);
  $("btnEnviar").addEventListener("click", enviar);
  $("btnCopiar").addEventListener("click", copiar);

  $("btnLer").addEventListener("click", ler);
  $("btnRespOk").addEventListener("click", () => carregarResposta(respostaDeSucesso($("versao").value)));
  $("btnRespFalha").addEventListener("click", () => carregarResposta(respostaDeFalha($("versao").value)));
  $("btnRespAtributos").addEventListener("click", () => carregarResposta(respostaComAtributos));

  carregarExemplo();
}

iniciar();
