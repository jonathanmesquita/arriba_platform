/* Tela do "Layout de arquivo (posicional e CSV)". A lógica (posições, validação, planilha…) está em
 * layout-logica.js e tem teste; aqui só se desenha e se liga botão a função.
 *
 * Regras da tela:
 *  - tudo que o usuário digita ou que vem do arquivo entra por textContent/value, nunca por innerHTML (o arquivo
 *    tem dado de terceiro, e o valor de um campo pode ser um "<script>");
 *  - nada de style="…" (CSP): as classes estão em layout-arquivos.css;
 *  - o arquivo validado NUNCA sai do navegador.
 *
 * Mapa: 1. estado e armazenamento · 2. utilitários de DOM · 3. projetos · 4. REGRAS · 5. layouts e campos ·
 *       6. importar sp_help · 7. validar arquivo · 8. exportar · 9. início
 */
import * as L from "./layout-logica.js";
import { arquivoDeExemplo, projetoExemplo } from "./layout-exemplos.js";

/* ===================================================================== */
/* 1. ESTADO E ARMAZENAMENTO                                             */
/* ===================================================================== */

const CHAVE_ARMAZENAMENTO = "arribaLayoutArquivos:projetos";
const LIMITE_DETALHE = 500; // linhas do detalhe desenhadas; o relatório .csv leva todas

const estado = {
  projetos: [],
  projetoId: null,
  layoutId: null,
  secao: "regras",
  arquivo: null, // { nome, bytes }
  resultado: null
};

const $ = (id) => document.getElementById(id);

const projetoAtual = () => estado.projetos.find((p) => p.id === estado.projetoId) || null;
const layoutAtual = () => projetoAtual()?.layouts.find((l) => l.id === estado.layoutId) || null;

/** Lê os projetos salvos. localStorage pode estar bloqueado ou corrompido: nesse caso começa do zero. */
function carregarArmazenado() {
  try {
    const bruto = localStorage.getItem(CHAVE_ARMAZENAMENTO);
    if (!bruto) return;
    const dados = JSON.parse(bruto);
    estado.projetos = (Array.isArray(dados.projetos) ? dados.projetos : []).map((p) => L.normalizarProjeto(p));
    estado.projetoId = dados.atual;
  } catch {
    estado.projetos = [];
  }
}

let temporizadorDeSalvar = null;
function salvarDepois() {
  clearTimeout(temporizadorDeSalvar);
  temporizadorDeSalvar = setTimeout(salvarAgora, 300);
}

function salvarAgora() {
  const projeto = projetoAtual();
  if (projeto) projeto.atualizadoEm = new Date().toISOString();
  try {
    localStorage.setItem(CHAVE_ARMAZENAMENTO, JSON.stringify({ atual: estado.projetoId, projetos: estado.projetos }));
    $("estadoSalvo").textContent = `Salvo neste navegador às ${new Date().toLocaleTimeString("pt-BR")}.`;
  } catch {
    $("estadoSalvo").textContent = "Não foi possível salvar neste navegador (armazenamento cheio ou bloqueado). Use Salvar .json.";
  }
}

/* ===================================================================== */
/* 2. UTILITÁRIOS DE DOM                                                 */
/* ===================================================================== */

/** Cria um elemento. `attrs`: class, text e qualquer propriedade/atributo; filhos podem ser nós ou texto. */
function el(tag, attrs = {}, ...filhos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") e.className = v;
    else if (k === "text") e.textContent = v;
    else if (k === "dataset") Object.assign(e.dataset, v);
    else if (k in e && k !== "list") e[k] = v;
    else e.setAttribute(k, v);
  }
  for (const f of filhos.flat()) if (f !== null && f !== undefined) e.append(f);
  return e;
}

function limpar(no) {
  no.replaceChildren();
  return no;
}

function mostrar(no, visivel) {
  no.classList.toggle("hidden", !visivel);
}

/** Escreve no quadro de mensagem. tipo: "" | "ok" | "erro". */
function mensagem(id, texto, tipo = "") {
  const no = $(id);
  no.textContent = texto;
  no.className = `validation-msg${tipo ? ` ${tipo}` : ""}`;
}

function baixar(nome, conteudo, tipoMime) {
  const blob = new Blob([conteudo], { type: tipoMime });
  const url = URL.createObjectURL(blob);
  const a = el("a", { href: url, download: nome });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function opcoesDeSelect(select, pares, valorAtual) {
  limpar(select);
  for (const [valor, rotulo] of pares) select.append(el("option", { value: valor, text: rotulo }));
  if (valorAtual !== undefined) select.value = valorAtual;
}

/* ===================================================================== */
/* 3. PROJETOS                                                           */
/* ===================================================================== */

function adicionarProjeto(projeto) {
  while (estado.projetos.some((p) => p.id === projeto.id)) projeto.id = L.novoId();
  estado.projetos.push(projeto);
  abrirProjeto(projeto.id);
}

function abrirProjeto(id) {
  estado.projetoId = id;
  estado.layoutId = projetoAtual()?.layouts[0]?.id ?? null;
  estado.arquivo = null;
  estado.resultado = null;
  renderTudo();
  salvarDepois();
}

function novoProjetoVazio() {
  const projeto = L.novoProjeto({ nome: `Projeto ${estado.projetos.length + 1}` });
  projeto.layouts.push(L.novoLayout({ nome: "Layout 1" }));
  adicionarProjeto(projeto);
  irParaSecao("regras");
  $("projetoNome").select();
}

function excluirProjeto() {
  const projeto = projetoAtual();
  if (!projeto) return;
  if (!window.confirm(`Excluir o projeto "${projeto.nome}"? Isto não tem volta (salve o .json antes, se precisar).`)) return;
  estado.projetos = estado.projetos.filter((p) => p.id !== projeto.id);
  if (!estado.projetos.length) {
    const vazio = L.novoProjeto({ nome: "Meu primeiro projeto" });
    vazio.layouts.push(L.novoLayout({ nome: "Layout 1" }));
    estado.projetos.push(vazio);
  }
  abrirProjeto(estado.projetos[0].id);
}

function renderProjetos() {
  opcoesDeSelect($("projetoSelect"), estado.projetos.map((p) => [p.id, p.nome || "(sem nome)"]), estado.projetoId);
}

async function importarJson(arquivo) {
  try {
    const projeto = L.lerProjetoJson(await arquivo.text());
    adicionarProjeto(projeto);
    $("estadoSalvo").textContent = `Projeto "${projeto.nome}" aberto a partir do arquivo.`;
  } catch (erro) {
    $("estadoSalvo").textContent = `Não abri o arquivo: ${erro.message}`;
  }
}

/* ===================================================================== */
/* 4. REGRAS                                                             */
/* ===================================================================== */

function renderRegras() {
  const projeto = projetoAtual();
  $("projetoNome").value = projeto.nome;
  $("rotuloDestino").value = projeto.rotuloDestino;
  const form = limpar($("formRegras"));
  for (const [chave, rotulo, dica] of L.CAMPOS_REGRAS) {
    const id = `regra-${chave}`;
    form.append(el("div", {},
      el("label", { for: id, text: rotulo }),
      el("textarea", { id, class: "form-control", rows: 3, placeholder: dica, value: projeto.regras[chave] ?? "", dataset: { regra: chave } })));
  }
}

/* ===================================================================== */
/* 5. LAYOUTS E CAMPOS                                                   */
/* ===================================================================== */

function renderAbasLayouts() {
  const projeto = projetoAtual();
  const abas = limpar($("abasLayouts"));
  for (const l of projeto.layouts) {
    abas.append(el("button", {
      type: "button", class: "aba", role: "tab", text: l.nome || "(sem nome)",
      "aria-selected": String(l.id === estado.layoutId), dataset: { layout: l.id }
    }));
  }
  mostrar($("editorLayout"), Boolean(layoutAtual()));
  $("btnDuplicarLayout").disabled = !layoutAtual();
  $("btnExcluirLayout").disabled = !layoutAtual();
}

const CABECALHOS_CAMPOS = ["Index", "Campo", "Tipo", "Posição inicial", "Posição final", "Tamanho", "Decimal", "Descrição",
  "Exemplo formato", "Valor (exemplo)", "Complemento", "__destino__", "Campo chave", "Conferência", "Ações"];

/** Rótulo (para leitor de tela) de cada coluna editável da tabela de campos. */
const ROTULO_DA_COLUNA = {
  nome: "Nome", tamanho: "Tamanho", decimal: "Decimal", descricao: "Descrição", exemploFormato: "Exemplo formato",
  complemento: "Complemento", destino: "Destino"
};

function renderEditorLayout() {
  const layout = layoutAtual();
  if (!layout) return;
  $("layoutNome").value = layout.nome;
  opcoesDeSelect($("layoutFormato"), L.FORMATOS, layout.formato);
  $("layoutSeparador").value = layout.separador;
  $("linhaExemplo").value = layout.linhaExemplo;
  mostrar($("blocoSeparador"), layout.formato === "delimitado");
  renderRodape(layout);
  renderCampos();
}

function renderRodape(layout) {
  const form = limpar($("formRodape"));
  const itens = [
    ["sistema", "Sistema"], ["nomeSistema", "Nome do sistema"], ["cliente", "Cliente"],
    ["arquivoNome", "Arquivo — Nome"], ["arquivoCodigo", "Arquivo — Código"], ["nomeArquivo", "Arquivo — Nome do arquivo"]
  ];
  for (const [chave, rotulo] of itens) {
    const id = `rodape-${chave}`;
    form.append(el("div", {}, el("label", { for: id, text: rotulo }),
      el("input", { id, type: "text", class: "form-control", autocomplete: "off", value: layout.rodape[chave] ?? "", dataset: { rodape: chave } })));
  }
  const idTam = "rodape-tamanhoRegistro";
  form.append(el("div", { id: "blocoTamanhoRegistro" }, el("label", { for: idTam, text: "Arquivo — Tamanho do registro" }),
    el("input", { id: idTam, type: "number", min: 0, class: "form-control", value: layout.rodape.tamanhoRegistro ?? "", dataset: { rodape: "tamanhoRegistro" } })));
  form.append(el("div", {}, el("label", { text: "Arquivo — Formato" }),
    el("input", { type: "text", class: "form-control", readOnly: true, id: "rodapeFormatoTexto", "aria-label": "Formato do arquivo" })));
  atualizarRodape(layout);
}

function atualizarRodape(layout) {
  const fixo = layout.formato !== "delimitado";
  mostrar($("blocoTamanhoRegistro"), fixo);
  $("rodapeFormatoTexto").value = fixo ? "Fixo" : "Delimitado";
  const aviso = L.avisoTamanhoRegistro(layout);
  const caixa = $("avisoTamanho");
  mostrar(caixa, Boolean(aviso));
  caixa.textContent = aviso ?? "";
}

/** Redesenha a tabela de campos (use quando a estrutura muda; ao digitar, só atualizarDerivados). */
function renderCampos() {
  const layout = layoutAtual();
  if (!layout) return;
  const projeto = projetoAtual();
  const thead = limpar($("tabelaCampos").tHead);
  thead.append(el("tr", {}, CABECALHOS_CAMPOS.map((c) => el("th", { scope: "col", text: c === "__destino__" ? projeto.rotuloDestino || "Destino" : c }))));

  const corpo = limpar($("tabelaCampos").tBodies[0]);
  layout.campos.forEach((campo, i) => {
    const entrada = (prop, classe, extra = {}) =>
      el("input", { class: `form-control campo-tabela ${classe}`, dataset: { prop }, "aria-label": `${ROTULO_DA_COLUNA[prop]} do campo ${i + 1}`, autocomplete: "off", ...extra });
    const nome = entrada("nome", "c-nome", { type: "text", value: campo.nome });
    const tipo = el("select", { class: "form-select campo-tabela c-tipo", dataset: { prop: "tipo" }, "aria-label": `Tipo do campo ${i + 1}` });
    for (const [v, r] of L.TIPOS) tipo.append(el("option", { value: v, text: v, title: r }));
    tipo.value = campo.tipo;
    const regra = el("select", { class: "form-select campo-tabela c-regra", dataset: { prop: "regra" }, "aria-label": `Conferência do campo ${i + 1}` });
    for (const [v, r] of L.REGRAS_DE_CAMPO) regra.append(el("option", { value: v, text: r }));
    regra.value = campo.regra;
    regra.disabled = campo.filler;

    const decimal = entrada("decimal", "c-num", { type: "number", min: 0, value: campo.decimal ?? "" });
    decimal.disabled = campo.tipo !== "N";

    corpo.append(el("tr", { dataset: { id: campo.id }, class: campo.filler ? "filler" : "" },
      el("td", { class: "num", text: String(i + 1) }),
      el("td", {}, nome),
      el("td", {}, tipo),
      el("td", { class: "pos", dataset: { cel: "ini" } }),
      el("td", { class: "pos", dataset: { cel: "fim" } }),
      el("td", {}, entrada("tamanho", "c-num", { type: "number", min: 0, value: campo.tamanho || "" })),
      el("td", {}, decimal),
      el("td", {}, entrada("descricao", "c-desc", { type: "text", value: campo.descricao })),
      el("td", {}, entrada("exemploFormato", "c-fmt", { type: "text", value: campo.exemploFormato })),
      el("td", { class: "valor-exemplo", dataset: { cel: "valor" } }),
      el("td", {}, entrada("complemento", "c-comp", { type: "text", value: campo.complemento })),
      el("td", {}, entrada("destino", "c-dest", { type: "text", value: campo.destino })),
      el("td", { class: "centro" }, el("input", { type: "checkbox", checked: campo.chave, disabled: campo.filler, dataset: { prop: "chave" }, "aria-label": `Campo ${i + 1} é chave` })),
      el("td", {}, regra),
      el("td", { class: "acoes-linha" },
        el("button", { type: "button", class: "btn-icone", dataset: { acao: "subir" }, title: "Subir", "aria-label": `Subir o campo ${i + 1}`, disabled: i === 0, text: "↑" }),
        " ",
        el("button", { type: "button", class: "btn-icone", dataset: { acao: "descer" }, title: "Descer", "aria-label": `Descer o campo ${i + 1}`, disabled: i === layout.campos.length - 1, text: "↓" }),
        " ",
        el("button", { type: "button", class: "btn-icone", dataset: { acao: "remover" }, title: "Remover", "aria-label": `Remover o campo ${i + 1}`, text: "✕" }))));
  });
  mostrar($("semCampos"), layout.campos.length === 0);
  atualizarDerivados();
}

/** O que se calcula a partir do que foi digitado: posições, "Valor (exemplo)" e o aviso do rodapé. Não mexe nos inputs. */
function atualizarDerivados() {
  const layout = layoutAtual();
  if (!layout) return;
  const fixo = layout.formato !== "delimitado";
  const posicoes = L.calcularPosicoes(layout.campos);
  const valores = L.extrairValores(layout, layout.linhaExemplo);
  const temLinha = Boolean(layout.linhaExemplo.trim());

  for (const tr of $("tabelaCampos").tBodies[0].rows) {
    const i = layout.campos.findIndex((c) => c.id === tr.dataset.id);
    if (i === -1) continue;
    const p = posicoes[i];
    tr.querySelector('[data-cel="ini"]').textContent = fixo ? (p.inicial ?? "—") : "—";
    tr.querySelector('[data-cel="fim"]').textContent = fixo ? (p.final ?? "—") : "—";
    const celula = tr.querySelector('[data-cel="valor"]');
    const v = valores[i];
    celula.textContent = v === null ? (temLinha ? "(fora da linha)" : "—") : v;
    celula.title = v ?? "";
    celula.classList.toggle("ausente", v === null);
    tr.classList.toggle("sem-tamanho", p.inicial === null);
  }
  atualizarRodape(layout);
}

function campoDaLinha(tr) {
  return layoutAtual()?.campos.find((c) => c.id === tr.dataset.id);
}

/** Digitou/escolheu algo numa célula da tabela de campos. */
function aoEditarCampo(evento) {
  const alvo = evento.target;
  const prop = alvo.dataset?.prop;
  const tr = alvo.closest("tr");
  if (!prop || !tr) return;
  const campo = campoDaLinha(tr);
  if (!campo) return;

  if (prop === "chave") campo.chave = alvo.checked;
  else if (prop === "tamanho") campo.tamanho = Math.max(0, Math.trunc(Number(alvo.value)) || 0);
  else if (prop === "decimal") campo.decimal = alvo.value === "" ? null : Math.max(0, Math.trunc(Number(alvo.value)) || 0);
  else campo[prop] = alvo.value;

  if (prop === "tipo") {
    const decimal = tr.querySelector('[data-prop="decimal"]');
    decimal.disabled = campo.tipo !== "N";
    if (campo.tipo !== "N") { campo.decimal = null; decimal.value = ""; }
  }
  atualizarDerivados();
  salvarDepois();
}

function aoClicarNaTabela(evento) {
  const botao = evento.target.closest("button[data-acao]");
  if (!botao) return;
  const layout = layoutAtual();
  const tr = botao.closest("tr");
  const i = layout.campos.findIndex((c) => c.id === tr.dataset.id);
  if (i === -1) return;
  const acao = botao.dataset.acao;
  if (acao === "remover") layout.campos.splice(i, 1);
  else if (acao === "subir" && i > 0) [layout.campos[i - 1], layout.campos[i]] = [layout.campos[i], layout.campos[i - 1]];
  else if (acao === "descer" && i < layout.campos.length - 1) [layout.campos[i + 1], layout.campos[i]] = [layout.campos[i], layout.campos[i + 1]];
  renderCampos();
  salvarDepois();
}

function adicionarCampo(filler = false) {
  const layout = layoutAtual();
  if (!layout) return;
  layout.campos.push(filler ? L.novoFiller(1) : L.novoCampo({ nome: `Campo${layout.campos.length + 1}`, tamanho: 10 }));
  renderCampos();
  salvarDepois();
  const ultimo = $("tabelaCampos").tBodies[0].lastElementChild;
  ultimo?.querySelector('[data-prop="nome"]')?.focus();
}

function novoLayout() {
  const projeto = projetoAtual();
  const layout = L.novoLayout({ nome: `Layout ${projeto.layouts.length + 1}` });
  projeto.layouts.push(layout);
  estado.layoutId = layout.id;
  renderLayoutsEValidar();
  salvarDepois();
  $("layoutNome").select();
}

function duplicarLayout() {
  const projeto = projetoAtual();
  const origem = layoutAtual();
  if (!origem) return;
  const copia = L.normalizarProjeto({ layouts: [JSON.parse(JSON.stringify(origem))] }).layouts[0];
  copia.id = L.novoId();
  copia.campos.forEach((c) => { c.id = L.novoId(); });
  copia.nome = `${origem.nome} (cópia)`;
  projeto.layouts.splice(projeto.layouts.indexOf(origem) + 1, 0, copia);
  estado.layoutId = copia.id;
  renderLayoutsEValidar();
  salvarDepois();
}

function excluirLayout() {
  const projeto = projetoAtual();
  const layout = layoutAtual();
  if (!layout) return;
  if (!window.confirm(`Excluir o layout "${layout.nome}" e os ${layout.campos.length} campos dele?`)) return;
  const i = projeto.layouts.indexOf(layout);
  projeto.layouts.splice(i, 1);
  estado.layoutId = projeto.layouts[Math.min(i, projeto.layouts.length - 1)]?.id ?? null;
  renderLayoutsEValidar();
  salvarDepois();
}

function renderLayoutsEValidar() {
  renderAbasLayouts();
  renderEditorLayout();
  renderSelectsDeLayout();
}

/** Os dois <select> de layout (validar e exportar) seguem a lista do projeto. */
function renderSelectsDeLayout() {
  const projeto = projetoAtual();
  const pares = projeto.layouts.map((l) => [l.id, l.nome || "(sem nome)"]);
  for (const id of ["validarLayout", "modeloLayout"]) {
    const sel = $(id);
    const atual = sel.value;
    opcoesDeSelect(sel, pares.length ? pares : [["", "(nenhum layout)"]]);
    sel.value = pares.some(([v]) => v === atual) ? atual : (estado.layoutId ?? pares[0]?.[0] ?? "");
  }
  ajustarControlesDeValidacao();
}

/* ===================================================================== */
/* 6. IMPORTAR sp_help                                                   */
/* ===================================================================== */

let colunasLidas = [];

function abrirDialogSql() {
  if (!layoutAtual()) return;
  $("sqlTexto").value = "";
  $("sqlTabela").value = "";
  colunasLidas = [];
  mostrar($("listaSql"), false);
  mostrar($("msgSql"), false);
  $("btnUsarSql").disabled = true;
  $("dialogSql").showModal();
  $("sqlTexto").focus();
}

function lerSql() {
  const { colunas, avisos } = L.importarSpHelp($("sqlTexto").value);
  colunasLidas = colunas;
  const msg = $("msgSql");
  mostrar(msg, true);
  if (!colunas.length) {
    mensagem("msgSql", avisos[0] || "Nenhuma coluna encontrada.", "erro");
    mostrar($("listaSql"), false);
    $("btnUsarSql").disabled = true;
    return;
  }
  const controle = colunas.filter((c) => c.controle).length;
  mensagem("msgSql", `${colunas.length} colunas lidas${controle ? `; ${controle} de controle/calculadas ficaram desmarcadas` : ""}.`, "ok");

  const corpo = limpar($("tabelaSql").tBodies[0]);
  colunas.forEach((c, i) => {
    const vira = `${c.campo.tipo} · tamanho ${c.campo.tamanho}${c.campo.decimal ? ` · ${c.campo.decimal} casas` : ""}${c.campo.exemploFormato ? ` · ${c.campo.exemploFormato}` : ""}`;
    corpo.append(el("tr", {},
      el("td", {}, el("input", { type: "checkbox", checked: !c.controle, dataset: { coluna: String(i) }, "aria-label": `Incluir ${c.nome}` })),
      el("td", { class: "valor", text: c.nome }),
      el("td", { text: c.tipoSql }),
      el("td", { text: vira }),
      el("td", { text: [c.motivoControle, ...c.avisos].filter(Boolean).join(" — ") })));
  });
  $("sqlTodas").checked = false;
  mostrar($("listaSql"), true);
  atualizarBotaoSql();
}

function atualizarBotaoSql() {
  const marcadas = $("tabelaSql").querySelectorAll("tbody input:checked").length;
  $("btnUsarSql").disabled = marcadas === 0;
  $("btnUsarSql").textContent = marcadas ? `Adicionar ${marcadas} campo${marcadas > 1 ? "s" : ""}` : "Adicionar campos";
}

function usarSql() {
  const layout = layoutAtual();
  const escolhidas = [...$("tabelaSql").querySelectorAll("tbody input:checked")].map((i) => colunasLidas[Number(i.dataset.coluna)]);
  const campos = L.colunasParaCampos(escolhidas, $("sqlTabela").value);
  const substituir = document.querySelector('input[name="sqlModo"]:checked').value === "substituir";
  layout.campos = substituir ? campos : [...layout.campos, ...campos];
  $("dialogSql").close();
  renderCampos();
  salvarDepois();
}

/* ===================================================================== */
/* 7. VALIDAR ARQUIVO                                                    */
/* ===================================================================== */

function ajustarControlesDeValidacao() {
  const layout = layoutPorId($("validarLayout").value);
  if (!layout) return;
  const delimitado = layout.formato === "delimitado";
  // O padrão acompanha o formato: CSV costuma ter cabeçalho; posicional, não. O usuário muda se for diferente.
  $("optCabecalho").checked = delimitado;
  $("optRodape").checked = false;
  const exemplo = arquivoDeExemplo(layout);
  mostrar($("btnArquivoExemplo"), Boolean(exemplo));
  mostrar($("defeitosExemplo"), false);
}

function layoutPorId(id) {
  return projetoAtual()?.layouts.find((l) => l.id === id) || null;
}

function escolherArquivo(arquivo) {
  if (!arquivo) return;
  arquivo.arrayBuffer().then((buffer) => {
    estado.arquivo = { nome: arquivo.name, bytes: new Uint8Array(buffer) };
    $("dropTexto").textContent = `${arquivo.name} — ${(buffer.byteLength / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} KB`;
    $("dropZone").classList.add("tem-arquivo");
    mensagem("msgValidar", "Arquivo carregado. Clique em Validar.");
  }, () => mensagem("msgValidar", "Não consegui ler o arquivo.", "erro"));
}

function usarArquivoDeExemplo() {
  const layout = layoutPorId($("validarLayout").value);
  const exemplo = layout && arquivoDeExemplo(layout);
  if (!exemplo) return;
  estado.arquivo = { nome: layout.formato === "delimitado" ? "exemplo.csv" : "exemplo.txt", bytes: new TextEncoder().encode(exemplo.texto) };
  $("optCabecalho").checked = exemplo.temCabecalho;
  $("optRodape").checked = false;
  $("dropTexto").textContent = `${estado.arquivo.nome} (exemplo, com defeitos de propósito)`;
  $("dropZone").classList.add("tem-arquivo");
  const lista = limpar($("defeitosExemplo"));
  for (const [linha, texto] of exemplo.defeitos) lista.append(el("li", { text: `Linha ${linha}: ${texto}` }));
  mostrar(lista, true);
  mensagem("msgValidar", "Arquivo de exemplo carregado (os defeitos plantados estão listados abaixo). Clique em Validar.");
}

async function validar() {
  const layout = layoutPorId($("validarLayout").value);
  if (!layout) return mensagem("msgValidar", "Escolha o layout.", "erro");
  if (!layout.campos.length) return mensagem("msgValidar", "O layout não tem campos. Monte a tabela na seção 2.", "erro");
  if (!estado.arquivo) return mensagem("msgValidar", "Escolha o arquivo a validar.", "erro");

  const botao = $("btnValidar");
  botao.disabled = true;
  mostrar($("barra"), true);
  atualizarBarra(0, 1);
  mensagem("msgValidar", "Validando…");
  try {
    const { texto, codificacao } = L.decodificarArquivo(estado.arquivo.bytes, $("codificacao").value);
    const resultado = await L.validarArquivo(texto, layout,
      { temCabecalho: $("optCabecalho").checked, temRodape: $("optRodape").checked }, atualizarBarra);
    estado.resultado = { ...resultado, layoutNome: layout.nome, arquivoNome: estado.arquivo.nome, codificacao };
    renderResultado();
    const r = resultado.resumo;
    mensagem("msgValidar", r.erros + r.avisos === 0
      ? `Nenhum problema nos ${r.registros.toLocaleString("pt-BR")} registros.`
      : `${r.registros.toLocaleString("pt-BR")} registros lidos: ${r.registrosOk.toLocaleString("pt-BR")} sem problema, ${r.registrosComErro.toLocaleString("pt-BR")} com erro.`,
    r.erros === 0 ? "ok" : "erro");
  } catch (erro) {
    mensagem("msgValidar", `A validação falhou: ${erro.message}`, "erro");
  } finally {
    botao.disabled = false;
    mostrar($("barra"), false);
  }
}

function atualizarBarra(feitos, total) {
  const pct = total ? Math.round((feitos / total) * 100) : 0;
  $("barraPreenchida").style.width = `${pct}%`;
  $("barra").setAttribute("aria-valuenow", String(pct));
}

function renderResultado() {
  const { resumo, notas, codificacao } = estado.resultado;
  mostrar($("resultado"), true);
  const num = (n) => n.toLocaleString("pt-BR");
  const itens = [
    ["Registros lidos", num(resumo.registros), ""],
    ["Linhas sem problema", num(resumo.registrosOk), resumo.registrosOk === resumo.registros ? "bom" : ""],
    ["Linhas com erro", num(resumo.registrosComErro), resumo.registrosComErro ? "ruim" : "bom"],
    ["Linhas só com aviso", num(resumo.registrosComAviso), resumo.registrosComAviso ? "atencao" : ""],
    ["Erros", num(resumo.erros), resumo.erros ? "ruim" : "bom"],
    ["Avisos", num(resumo.avisos), resumo.avisos ? "atencao" : ""],
    ["Codificação", codificacao, ""]
  ];
  const grade = limpar($("resumo"));
  for (const [rotulo, valor, classe] of itens) grade.append(el("div", { class: "summary-item" }, el("span", { text: rotulo }), el("strong", { class: classe, text: valor })));

  const nota = $("notasValidacao");
  nota.textContent = notas.join(" ");
  mostrar(nota, notas.length > 0);

  const corpo = limpar($("tabelaPorCampo").tBodies[0]);
  if (!resumo.porCampo.length) corpo.append(el("tr", {}, el("td", { colSpan: 3, text: "Nenhum problema por campo." })));
  for (const c of resumo.porCampo) {
    corpo.append(el("tr", {}, el("td", { text: c.campo }), el("td", { class: "num", text: num(c.erros) }), el("td", { class: "num", text: num(c.avisos) })));
  }
  renderDetalhe();
}

function renderDetalhe() {
  const { achados } = estado.resultado;
  const filtro = $("filtroGravidade").value;
  const lista = filtro === "todos" ? achados : achados.filter((a) => a.gravidade === filtro);
  const corpo = limpar($("tabelaDetalhe").tBodies[0]);
  const frag = document.createDocumentFragment();
  for (const a of lista.slice(0, LIMITE_DETALHE)) {
    frag.append(el("tr", { class: a.gravidade },
      el("td", { class: "num", text: String(a.linha) }),
      el("td", { text: a.campo }),
      el("td", { class: "valor", text: a.valor }),
      el("td", {}, el("span", { class: `pill ${a.gravidade === "erro" ? "bad" : "warn"}`, text: a.gravidade === "erro" ? "Erro" : "Aviso" }), a.mensagem)));
  }
  corpo.append(frag);
  $("limiteDetalhe").textContent = lista.length === 0
    ? "Nada a mostrar neste filtro."
    : lista.length > LIMITE_DETALHE
      ? `Mostrando os ${LIMITE_DETALHE} primeiros de ${lista.length.toLocaleString("pt-BR")} problemas. O relatório (.csv) tem todos.`
      : `${lista.length.toLocaleString("pt-BR")} problema${lista.length > 1 ? "s" : ""}.`;
}

function baixarRelatorio() {
  if (!estado.resultado) return;
  const nome = L.nomeDeArquivo(`relatorio_${estado.resultado.arquivoNome.replace(/\.[^.]+$/, "")}`, "csv");
  baixar(nome, L.montarRelatorioCsv(estado.resultado.achados), "text/csv;charset=utf-8");
}

/* ===================================================================== */
/* 8. EXPORTAR                                                           */
/* ===================================================================== */

function baixarXlsx() {
  const projeto = projetoAtual();
  if (typeof window.XLSX === "undefined") {
    return mensagem("msgExportar", "A biblioteca do Excel (SheetJS) não carregou. Verifique a conexão e recarregue a página.", "erro");
  }
  const livro = window.XLSX.utils.book_new();
  for (const aba of L.montarPlanilhas(projeto)) {
    const planilha = window.XLSX.utils.aoa_to_sheet(aba.linhas);
    planilha["!cols"] = aba.larguras.map((wch) => ({ wch }));
    window.XLSX.utils.book_append_sheet(livro, planilha, aba.nome);
  }
  window.XLSX.writeFile(livro, L.nomeDeArquivo(projeto.nome, "xlsx"));
  mensagem("msgExportar", `Excel gerado: a aba REGRAS e ${projeto.layouts.length} aba(s) de layout.`, "ok");
}

function baixarModelo() {
  const layout = layoutPorId($("modeloLayout").value);
  if (!layout) return mensagem("msgExportar", "Escolha o layout.", "erro");
  if (!layout.campos.length) return mensagem("msgExportar", "O layout não tem campos.", "erro");
  const delimitado = layout.formato === "delimitado";
  const texto = delimitado ? L.montarModeloCsv(layout) : L.montarModeloPosicional(layout);
  const bytes = $("modeloCodificacao").value === "iso-8859-1" ? L.codificarIso88591(texto) : new TextEncoder().encode(texto);
  baixar(L.nomeDeArquivo(`modelo_${layout.nome}`, delimitado ? "csv" : "txt"), bytes, "text/plain");
  mensagem("msgExportar", delimitado ? "Modelo CSV (cabeçalho) gerado." : "Linha-modelo posicional gerada.", "ok");
}

function baixarJson() {
  const projeto = projetoAtual();
  baixar(L.nomeDeArquivo(projeto.nome, "json"), L.serializarProjeto(projeto), "application/json");
  mensagem("msgExportar", "Projeto salvo em .json.", "ok");
}

/* ===================================================================== */
/* 9. INÍCIO                                                             */
/* ===================================================================== */

function irParaSecao(nome) {
  estado.secao = nome;
  for (const s of document.querySelectorAll("[data-secao]")) mostrar(s, s.dataset.secao === nome);
  for (const b of document.querySelectorAll(".secao-link")) {
    if (b.dataset.ir === nome) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
  }
}

function renderTudo() {
  renderProjetos();
  renderRegras();
  renderLayoutsEValidar();
  limparResultado();
  irParaSecao(estado.secao);
}

function limparResultado() {
  mostrar($("resultado"), false);
  $("dropTexto").textContent = "Arraste o arquivo (.txt ou .csv) ou clique para escolher";
  $("dropZone").classList.remove("tem-arquivo");
  mensagem("msgValidar", "Escolha o layout e o arquivo.");
  mostrar($("defeitosExemplo"), false);
}

function ligarEventos() {
  // projeto
  $("projetoSelect").addEventListener("change", (e) => abrirProjeto(e.target.value));
  $("btnNovoProjeto").addEventListener("click", novoProjetoVazio);
  $("btnExcluirProjeto").addEventListener("click", excluirProjeto);
  $("btnExemplo").addEventListener("click", () => { adicionarProjeto(projetoExemplo()); irParaSecao("layouts"); });
  $("btnExportarJson").addEventListener("click", baixarJson);
  $("btnImportarJson").addEventListener("click", () => $("jsonInput").click());
  $("jsonInput").addEventListener("change", (e) => { importarJson(e.target.files[0]); e.target.value = ""; });
  for (const b of document.querySelectorAll(".secao-link")) b.addEventListener("click", () => irParaSecao(b.dataset.ir));

  // regras
  $("projetoNome").addEventListener("input", (e) => {
    projetoAtual().nome = e.target.value;
    const opt = $("projetoSelect").selectedOptions[0];
    if (opt) opt.textContent = e.target.value || "(sem nome)";
    salvarDepois();
  });
  $("rotuloDestino").addEventListener("input", (e) => { projetoAtual().rotuloDestino = e.target.value; renderCampos(); salvarDepois(); });
  $("formRegras").addEventListener("input", (e) => {
    const chave = e.target.dataset.regra;
    if (chave) { projetoAtual().regras[chave] = e.target.value; salvarDepois(); }
  });

  // layouts
  $("abasLayouts").addEventListener("click", (e) => {
    const aba = e.target.closest("[data-layout]");
    if (!aba) return;
    estado.layoutId = aba.dataset.layout;
    renderAbasLayouts();
    renderEditorLayout();
  });
  $("btnNovoLayout").addEventListener("click", novoLayout);
  $("btnDuplicarLayout").addEventListener("click", duplicarLayout);
  $("btnExcluirLayout").addEventListener("click", excluirLayout);
  $("layoutNome").addEventListener("input", (e) => {
    layoutAtual().nome = e.target.value;
    const aba = document.querySelector(`.aba[data-layout="${estado.layoutId}"]`);
    if (aba) aba.textContent = e.target.value || "(sem nome)";
    salvarDepois();
  });
  $("layoutNome").addEventListener("change", renderSelectsDeLayout);
  $("layoutFormato").addEventListener("change", (e) => {
    layoutAtual().formato = e.target.value;
    mostrar($("blocoSeparador"), e.target.value === "delimitado");
    renderCampos();
    renderSelectsDeLayout();
    salvarDepois();
  });
  $("layoutSeparador").addEventListener("change", (e) => { layoutAtual().separador = e.target.value; atualizarDerivados(); salvarDepois(); });
  $("btnAddCampo").addEventListener("click", () => adicionarCampo(false));
  $("btnAddFiller").addEventListener("click", () => adicionarCampo(true));
  $("btnImportarSql").addEventListener("click", abrirDialogSql);
  const corpoCampos = $("tabelaCampos").tBodies[0];
  corpoCampos.addEventListener("input", aoEditarCampo);
  corpoCampos.addEventListener("change", aoEditarCampo);
  corpoCampos.addEventListener("click", aoClicarNaTabela);
  $("linhaExemplo").addEventListener("input", (e) => { layoutAtual().linhaExemplo = e.target.value; atualizarDerivados(); salvarDepois(); });
  $("formRodape").addEventListener("input", (e) => {
    const chave = e.target.dataset.rodape;
    if (!chave) return;
    const layout = layoutAtual();
    layout.rodape[chave] = chave === "tamanhoRegistro" ? (Math.max(0, Math.trunc(Number(e.target.value)) || 0) || null) : e.target.value;
    atualizarRodape(layout);
    salvarDepois();
  });

  // sp_help
  $("btnLerSql").addEventListener("click", lerSql);
  $("btnUsarSql").addEventListener("click", usarSql);
  $("btnFecharSql").addEventListener("click", () => $("dialogSql").close());
  $("sqlTodas").addEventListener("change", (e) => {
    for (const i of $("tabelaSql").querySelectorAll("tbody input")) i.checked = e.target.checked;
    atualizarBotaoSql();
  });
  $("tabelaSql").addEventListener("change", (e) => { if (e.target.dataset.coluna !== undefined) atualizarBotaoSql(); });

  // validar
  $("validarLayout").addEventListener("change", () => { ajustarControlesDeValidacao(); mostrar($("resultado"), false); });
  const zona = $("dropZone");
  zona.addEventListener("click", () => $("arquivoInput").click());
  zona.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); $("arquivoInput").click(); } });
  zona.addEventListener("dragover", (e) => { e.preventDefault(); zona.classList.add("drag"); });
  zona.addEventListener("dragleave", () => zona.classList.remove("drag"));
  zona.addEventListener("drop", (e) => { e.preventDefault(); zona.classList.remove("drag"); escolherArquivo(e.dataTransfer.files[0]); });
  $("arquivoInput").addEventListener("change", (e) => escolherArquivo(e.target.files[0]));
  $("btnArquivoExemplo").addEventListener("click", usarArquivoDeExemplo);
  $("btnValidar").addEventListener("click", validar);
  $("filtroGravidade").addEventListener("change", () => estado.resultado && renderDetalhe());
  $("btnRelatorio").addEventListener("click", baixarRelatorio);

  // exportar
  $("btnXlsx").addEventListener("click", baixarXlsx);
  $("btnModelo").addEventListener("click", baixarModelo);
  $("btnJson").addEventListener("click", baixarJson);
}

function iniciar() {
  carregarArmazenado();
  if (!estado.projetos.length) {
    const inicial = L.novoProjeto({ nome: "Meu primeiro projeto" });
    inicial.layouts.push(L.novoLayout({ nome: "Layout 1" }));
    estado.projetos.push(inicial);
  }
  if (!estado.projetos.some((p) => p.id === estado.projetoId)) estado.projetoId = estado.projetos[0].id;
  estado.layoutId = projetoAtual().layouts[0]?.id ?? null;
  ligarEventos();
  renderTudo();
}

iniciar();
