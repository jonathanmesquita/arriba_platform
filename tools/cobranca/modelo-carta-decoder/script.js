const state={html:"",placeholders:[],meta:null};
const exampleHex=`0x1F8B080000000000020385555B6FDB36147ECFAF385330600BAC8BDDC4E8645A409A26E8C3DA06455B604FC191786C11A3488EA463A5867F4C9F0A0CD863D1C700F11F1B28454993659B1E08F1DCBEEFDC24F6C3CBB727EF7F3B3F85DA37B260E104896A398F8C8F5FBC8B0A5613F28235E411AA1AAD233F8F3EBC3F8B9F47900E72AD3C293F8FD682FB7ACEE95254147797110825BC4019BB0A25CDC711286C681E5D0A5A1B6D7D17C50B2FA938B7DA68E711380156DA72CDD25EB3C79CBF9254949A5F6D1AB44BA1F26C669073A19679362BB1FA7D69F54AF17C7F71480B9ACE165AF978818D9057F9B1152847AF485E9217158E1C2A173BB26231ABB4D436DF9F9493E964B24D2AB41EF5A6C1B6A79F4FB3CCB4B3011270E5F543B4EED9265E1BBDF95E511E1E3D9BE010BF37BB633CC94C0B93E7A6ED693AF189F2F1DD754D6259FBBCD4926F934A5BA337778E874F381E99762685A2B8EE1DC7C9D1D663292931682B92E8367D32E32CFB71566ACBC9C69596128DA37C7819921C4F4D0BD9A300E0F9E8B1A4DEF4A1F2B169C1692938ECF35F78563DBBCB3310F5D4FA18A558AA5CD2C27F4FFCD0B4DBC46A8E86EE32ECE01F673831ED50C969399D1CE19085D7E69FF05B96F6E3C2D26E78F758989B827171099544E7E651DFE7E8812CB4302A4E1B63C9219CB6D418A9E1449716D5EE0B3AF8D57364291797C5DE8358A14351C14CF156EE3E8F80396FB55A1637D76742A1AA04727DF046377430B9B90ED43A6DC25253EC31539C5B3268B1D10E560D8219962008C1D27225D18A4F6801C1AD100C29BEFB33444DE044AB85B00858A26835A00B9BC8C5EECBEE2B39E0FA768BF21EAAEBDF407A686354306F0BE6EBE2BC97B0D4D7DDFD23A94A34A4BCBE17A1D4B6BFA5DE8690C1951737D7B7CE17C71DE0C11B7B712BE973F6FC69BB97FE22C05CBCD092BCFE6FDB8FF23EE6C1EBC132F06069975A5FCD5035AC4878B423B0E48C561C819C27A0B8412141AF828173040CA1B6B49847B5F7C6E569BA5EAF13EA1B9F54BA494A9BF6258CA09BA8D0EC6E0AFBED8E8A7F756029DEB7F8D8875A6A87A19C3462A585B438FD63250C856F5D50F3A1D4A67862C4FA1D898AD7A41C2EA9095EB7B023A874031CB976B01095DFFD159012F89F39869B6FF06E85C0D1C171B5FB5C097423186759509C088E9C06D7F4C35910FE341EFF0C875996C55996653DC9E1ECF72BEDFE217F03C9AAFB1E53060000`;
document.addEventListener("DOMContentLoaded",bindEvents);
function bindEvents(){document.querySelectorAll("[data-scroll-to]").forEach(b=>b.addEventListener("click",()=>document.getElementById(b.dataset.scrollTo)?.scrollIntoView({behavior:"smooth",block:"start"})));document.querySelectorAll("[data-tab]").forEach(b=>b.addEventListener("click",()=>activateTab(b.dataset.tab)));document.getElementById("btnDecode")?.addEventListener("click",decodeInput);document.getElementById("btnUseExample")?.addEventListener("click",useExample);document.getElementById("btnClear")?.addEventListener("click",clearAll);document.getElementById("btnCopyHtml")?.addEventListener("click",()=>copyText(state.html||""));document.getElementById("btnDownloadHtml")?.addEventListener("click",downloadHtml);document.getElementById("btnCopyPlaceholders")?.addEventListener("click",copyPlaceholders)}
async function decodeInput(){const raw=document.getElementById("hexInput").value.trim();if(!raw){setMessage("Cole o hexadecimal ou a linha SQL antes de converter.","error");return}try{const hex=extractGzipHex(raw);if(!hex)throw new Error("Não encontrei um bloco hexadecimal GZIP iniciado por 0x1F8B.");const bytes=hexToBytes(hex);const html=await gunzipBytes(bytes);updateDecodedResult({html,hex,compressedBytes:bytes.length,source:"hex-gzip"});setMessage("Código convertido com sucesso. HTML decodificado e placeholders identificados.","ok");document.getElementById("step-result")?.scrollIntoView({behavior:"smooth",block:"start"})}catch(e){console.error(e);setMessage(e.message||"Falha ao converter código.","error")}}
function useExample(){const input=document.getElementById("hexInput");input.value=exampleHex;setMessage("Exemplo carregado. Convertendo Hexadecimal → GZIP → HTML...","warn");decodeInput()}
function updateDecodedResult({html,hex,compressedBytes,source}){state.html=html;state.placeholders=extractPlaceholders(html);state.meta={source,compressedBytes,htmlChars:html.length,gzipSignature:hex?hex.slice(0,4).toUpperCase():"-",placeholderCount:state.placeholders.length,hasPix:/QrCode_Pix|Pix_CopiaCola/i.test(html),hasImage:/<img/i.test(html)};document.getElementById("sourceOutput").textContent=html;renderPreview(html);renderMeta(state.meta);renderPlaceholders(state.placeholders);updateChips(state.meta);activateTab("source")}
function extractGzipHex(raw){const compact=raw.replace(/\s+/g," ");const m1=compact.match(/0x1f8b[0-9a-f]+/i);if(m1)return m1[0].replace(/^0x/i,"").replace(/[^0-9a-f]/gi,"");const m2=compact.match(/\b1f8b[0-9a-f]{20,}\b/i);return m2?m2[0].replace(/[^0-9a-f]/gi,""):""}
function hexToBytes(hex){const clean=hex.replace(/^0x/i,"").replace(/[^0-9a-f]/gi,"");if(!clean||clean.length%2!==0)throw new Error("Hexadecimal inválido. Verifique se não faltou nenhum caractere.");const bytes=new Uint8Array(clean.length/2);for(let i=0;i<clean.length;i+=2)bytes[i/2]=parseInt(clean.slice(i,i+2),16);if(bytes[0]!==0x1f||bytes[1]!==0x8b)throw new Error("O binário não parece GZIP. A assinatura esperada é 1F 8B.");return bytes}
async function gunzipBytes(bytes){if(!("DecompressionStream" in window))throw new Error("Este navegador não suporta DecompressionStream. Use Chrome ou Edge atualizado para converter no front-end.");const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));const buffer=await new Response(stream).arrayBuffer();return decodeText(buffer)}
function decodeText(buffer){for(const enc of ["utf-8","windows-1252","iso-8859-1"]){try{const text=new TextDecoder(enc).decode(buffer);if(text&&/<\s*(p|div|span|table|html|body|img|strong|b)\b|&iquest;|¿/i.test(text))return text}catch{}}return new TextDecoder("utf-8").decode(buffer)}
function renderPreview(html){document.getElementById("previewFrame").srcdoc=`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><style>body{font-family:Arial,sans-serif;padding:24px;color:#111}img{max-width:100%}</style></head><body>${html}</body></html>`}
function renderMeta(meta){const rows=[["Origem",meta.source==="hex-gzip"?"Hexadecimal + GZIP":"Exemplo HTML"],["Assinatura GZIP",meta.gzipSignature],["Tamanho compactado",meta.compressedBytes?`${meta.compressedBytes} bytes`:"-"],["Tamanho HTML",`${meta.htmlChars} caracteres`],["Placeholders",String(meta.placeholderCount)],["Possui PIX",meta.hasPix?"Sim":"Não"],["Possui imagem",meta.hasImage?"Sim":"Não"]];document.getElementById("metaOutput").innerHTML=rows.map(([l,v])=>`<div class="meta-card"><span>${escapeHtml(l)}</span><strong>${escapeHtml(v)}</strong></div>`).join("")}
function extractPlaceholders(html){const normalized=html.replace(/&amp;iquest;/gi,"¿").replace(/&iquest;/gi,"¿").replace(/&#191;/gi,"¿");const regex=/¿([^¿]+?)¿/g;const found=[];let match;while((match=regex.exec(normalized))!==null){const raw=match[1].trim();const parts=raw.split("*");found.push({raw:`¿${raw}¿`,tabela:parts[0]||"",campo:parts[1]||"",indice:parts[2]||""})}const seen=new Set();return found.filter(i=>{if(seen.has(i.raw))return false;seen.add(i.raw);return true})}
function renderPlaceholders(items){const c=document.getElementById("placeholderOutput");if(!items.length){c.innerHTML=`<div class="validation-msg">Nenhum placeholder encontrado.</div>`;return}c.innerHTML=items.map(i=>`<div class="placeholder-item"><div><span>Tabela/Função</span><strong>${escapeHtml(i.tabela||"-")}</strong></div><div><span>Campo</span><strong>${escapeHtml(i.campo||"-")}</strong></div><div><span>Índice</span><strong>${escapeHtml(i.indice||"-")}</strong></div></div>`).join("")}
function updateChips(meta){document.getElementById("chipSignature").textContent=meta.gzipSignature||"-";document.getElementById("chipFormat").textContent=meta.source==="hex-gzip"?"GZIP":"HTML";document.getElementById("chipHtml").textContent=meta.htmlChars?`${meta.htmlChars}`:"-";document.getElementById("chipPlaceholders").textContent=String(meta.placeholderCount||0)}
function activateTab(tab){document.querySelectorAll("[data-tab]").forEach(b=>b.classList.toggle("active",b.dataset.tab===tab));document.getElementById("sourceOutput").classList.toggle("hidden",tab!=="source");document.getElementById("previewFrame").classList.toggle("hidden",tab!=="preview");document.getElementById("metaOutput").classList.toggle("hidden",tab!=="meta")}
function setMessage(text,type="warn"){const b=document.getElementById("messageBox");b.textContent=text;b.classList.toggle("ok",type==="ok");b.classList.toggle("error",type==="error")}
async function copyText(text){if(!text){setMessage("Nada para copiar ainda.","error");return}try{await navigator.clipboard.writeText(text)}catch{const t=document.createElement("textarea");t.value=text;document.body.appendChild(t);t.select();document.execCommand("copy");t.remove()}setMessage("Conteúdo copiado para a área de transferência.","ok")}
function copyPlaceholders(){if(!state.placeholders.length){setMessage("Nenhum placeholder para copiar.","error");return}const text=state.placeholders.map(i=>`${i.raw};${i.tabela};${i.campo};${i.indice}`).join("\n");copyText(`Placeholder;Tabela;Campo;Indice\n${text}`)}
function downloadHtml(){if(!state.html){setMessage("Converta um modelo antes de baixar.","error");return}const blob=new Blob(["\uFEFF"+state.html],{type:"text/html;charset=utf-8;"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="modelo-carta-decodificado.html";a.click();URL.revokeObjectURL(url);setMessage("HTML baixado com sucesso.","ok")}
function clearAll(){document.getElementById("hexInput").value="";document.getElementById("sourceOutput").textContent="Nenhum HTML decodificado ainda.";document.getElementById("previewFrame").srcdoc="";document.getElementById("metaOutput").innerHTML="";document.getElementById("placeholderOutput").innerHTML=`<div class="validation-msg">Nenhum placeholder processado ainda.</div>`;state.html="";state.placeholders=[];state.meta=null;updateChips({gzipSignature:"-",source:"-",htmlChars:"-",placeholderCount:0});setMessage("Aguardando código para conversão.","warn");activateTab("source")}
function escapeHtml(v=""){return String(v).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;")}



/* ===========================
   Criador de Modelo Carta
=========================== */
document.addEventListener("DOMContentLoaded", bindBuilderEvents);

function bindBuilderEvents() {
  document.getElementById("btnLoadDecodedToBuilder")?.addEventListener("click", loadDecodedToBuilder);

  document.querySelectorAll("[data-command]").forEach(button => {
    button.addEventListener("click", () => runEditorCommand(button.dataset.command));
  });

  document.querySelectorAll("[data-insert]").forEach(button => {
    button.addEventListener("click", () => insertIntoBuilderEditor(button.dataset.insert));
  });

  document.getElementById("builderImageFile")?.addEventListener("change", handleBuilderImageUpload);
  document.getElementById("builderFontSize")?.addEventListener("change", applyBuilderFontSize);
  document.getElementById("btnInsertLogo")?.addEventListener("click", insertBuilderLogo);
  document.getElementById("btnInsertLink")?.addEventListener("click", insertLinkIntoBuilder);
  document.getElementById("btnSyncCode")?.addEventListener("click", toggleBuilderCode);
  document.getElementById("btnBuildTemplate")?.addEventListener("click", () => buildDefaultTemplate(true));
  document.getElementById("btnRefreshBuilderPreview")?.addEventListener("click", () => refreshBuilderPreview(true));
  document.getElementById("btnPrintBuilderPdf")?.addEventListener("click", printBuilderPdf);
  document.getElementById("btnDownloadBuilderHtml")?.addEventListener("click", downloadBuilderHtml);
  document.getElementById("btnGenerateBuilderHex")?.addEventListener("click", generateBuilderHex);
  document.getElementById("btnCopyBuilderHex")?.addEventListener("click", () => copyTextLocal(document.getElementById("builderHexOutput").value));

  const editor = document.getElementById("builderEditor");
  editor?.addEventListener("input", () => {
    syncBuilderCodeFromEditor();
    refreshBuilderPreview(false);
  });

  buildDefaultTemplate(false);
}

function buildDefaultTemplate(scroll = true) {
  const logo = getBuilderLogo();
  const fontSize = document.getElementById("builderFontSize").value || "14px";
  const html = `
<div style="font-family: Arial, sans-serif; font-size: ${fontSize}; color: #111;">
  ${logo ? `<p><img alt="Logo" src="${escapeAttributeLocal(logo)}" style="max-width: 180px; height: auto;" /></p>` : ""}
  <p>&nbsp;</p>
  <p><strong>Empresa Exemplo Cobranças Ltda</strong></p>
  <div>
    <div><strong>Rua das Flores, nº 100, 2º andar, Bairro Centro, Cidade Exemplo/UF</strong></div>
    <div><strong>Telefone: (00) 0000-0000</strong></div>
    <div><span style="color: rgb(0, 0, 255);"><strong>www.exemplo.com.br</strong></span></div>
  </div>
  <p>&nbsp;</p>
  <p>
    ¿Financiado*Nome*2¿, boleto do acordo número
    <strong>¿Acordo*Nr_Acordo*2¿</strong>
    referente à empresa <strong>¿Cliente*Nome_Res*2¿</strong>.
  </p>
  <p><strong>Teste Pix QRCODE:</strong></p>
  <p style="background-color:#ffff00;">¿Funcoes_Carta*QrCode_Pix*2¿</p>
  <p><strong>Teste Pix COPIA E COLA:</strong></p>
  <p style="background-color:#ffff00;">¿Funcoes_Carta*Pix_CopiaCola*2¿</p>
  <p style="font-size: 6px;">¿Funcoes_Carta*Pix_CopiaCola*2¿</p>
</div>`.trim();

  setBuilderHtml(html);
  setBuilderMessage("Modelo base carregado. Edite o texto e gere o HTML/Hex quando estiver pronto.", "ok");

  if (scroll) {
    document.getElementById("step-builder")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

function setBuilderHtml(html) {
  const editor = document.getElementById("builderEditor");
  const code = document.getElementById("builderCode");

  if (!editor || !code) return;

  editor.innerHTML = html;
  code.value = html;
  refreshBuilderPreview(false);
}

function getBuilderHtml() {
  const codeWrap = document.getElementById("builderCodeWrap");
  const code = document.getElementById("builderCode");
  const editor = document.getElementById("builderEditor");

  if (!editor || !code || !codeWrap) return "";

  if (!codeWrap.classList.contains("hidden")) {
    editor.innerHTML = code.value;
  }

  return editor.innerHTML.trim();
}

function syncBuilderCodeFromEditor() {
  const code = document.getElementById("builderCode");
  const editor = document.getElementById("builderEditor");

  if (code && editor) {
    code.value = editor.innerHTML.trim();
  }
}

function toggleBuilderCode() {
  const codeWrap = document.getElementById("builderCodeWrap");
  const code = document.getElementById("builderCode");

  if (!codeWrap || !code) return;

  const isHidden = codeWrap.classList.contains("hidden");

  if (isHidden) {
    syncBuilderCodeFromEditor();
    codeWrap.classList.remove("hidden");
    code.focus();
    setBuilderMessage("Código HTML visível. Edite com cuidado: HTML é fofo até quebrar o layout.", "warn");
  } else {
    document.getElementById("builderEditor").innerHTML = code.value;
    codeWrap.classList.add("hidden");
    refreshBuilderPreview(true);
  }
}

function refreshBuilderPreview(showMessage = true) {
  const html = getBuilderHtml();
  const preview = document.getElementById("builderPreview");

  if (preview) {
    preview.innerHTML = html || "<em>Nenhum modelo criado ainda.</em>";
  }

  syncBuilderCodeFromEditor();

  if (showMessage) {
    setBuilderMessage("Prévia atualizada.", "ok");
  }
}

function runEditorCommand(command) {
  document.getElementById("builderEditor")?.focus();
  document.execCommand(command, false, null);
  syncBuilderCodeFromEditor();
  refreshBuilderPreview(false);
}

function insertIntoBuilderEditor(text) {
  document.getElementById("builderEditor")?.focus();
  document.execCommand("insertText", false, text);
  syncBuilderCodeFromEditor();
  refreshBuilderPreview(false);
}

function insertBuilderLogo() {
  const logo = getBuilderLogo();

  if (!logo) {
    setBuilderMessage("Informe uma URL de imagem ou carregue uma imagem local antes de inserir.", "error");
    return;
  }

  insertHtmlIntoBuilder(`<p><img alt="Logo" src="${escapeAttributeLocal(logo)}" style="max-width: 180px; height: auto;" /></p>`);
}

function insertHtmlIntoBuilder(html) {
  document.getElementById("builderEditor")?.focus();
  document.execCommand("insertHTML", false, html);
  syncBuilderCodeFromEditor();
  refreshBuilderPreview(false);
}

function insertLinkIntoBuilder() {
  const url = prompt("Informe a URL do link:");

  if (!url) return;

  document.getElementById("builderEditor")?.focus();
  document.execCommand("createLink", false, url);
  syncBuilderCodeFromEditor();
  refreshBuilderPreview(false);
}

function handleBuilderImageUpload(event) {
  const file = event.target.files?.[0];

  if (!file) return;

  if (!file.type.startsWith("image/")) {
    setBuilderMessage("Selecione um arquivo de imagem válido.", "error");
    return;
  }

  const reader = new FileReader();

  reader.onload = () => {
    state.builderImageDataUrl = String(reader.result || "");
    setBuilderMessage("Imagem local carregada. Clique em Logo para inserir no modelo.", "ok");
  };

  reader.readAsDataURL(file);
}

function getBuilderLogo() {
  return state.builderImageDataUrl || document.getElementById("builderLogoUrl")?.value.trim() || "";
}

function applyBuilderFontSize() {
  const editor = document.getElementById("builderEditor");
  const fontSize = document.getElementById("builderFontSize")?.value || "14px";

  if (!editor) return;

  editor.style.fontSize = fontSize;
  refreshBuilderPreview(false);
  setBuilderMessage(`Fonte base ajustada para ${fontSize}.`, "ok");
}

function loadDecodedToBuilder() {
  if (!state.html) {
    setMessage("Converta um modelo antes de enviar para edição.", "error");
    return;
  }

  setBuilderHtml(state.html);
  setBuilderMessage("HTML decodificado carregado no editor. Agora você pode ajustar e gerar um novo Hex/GZIP.", "ok");
  document.getElementById("step-builder")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function downloadBuilderHtml() {
  const html = getBuilderHtml();

  if (!html) {
    setBuilderMessage("Crie ou edite um modelo antes de baixar.", "error");
    return;
  }

  const filename = slugifyLocal(document.getElementById("builderTitle")?.value || "modelo-carta") + ".html";
  downloadTextFileLocal(filename, "\uFEFF" + html, "text/html;charset=utf-8;");
  setBuilderMessage("HTML do modelo baixado com sucesso.", "ok");
}

function printBuilderPdf() {
  const html = getBuilderHtml();

  if (!html) {
    setBuilderMessage("Crie ou edite um modelo antes de gerar PDF.", "error");
    return;
  }

  const printWindow = window.open("", "_blank", "noopener,noreferrer");

  if (!printWindow) {
    setBuilderMessage("O navegador bloqueou a janela de impressão. Libere pop-ups para esta página.", "error");
    return;
  }

  const title = document.getElementById("builderTitle")?.value || "Modelo Carta";

  printWindow.document.open();
  printWindow.document.write(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>${escapeHtmlLocal(title)}</title><style>body{font-family:Arial,sans-serif;padding:32px;color:#111;line-height:1.6}img{max-width:100%}@page{margin:20mm}</style></head><body>${html}</body></html>`);
  printWindow.document.close();
  printWindow.focus();
  printWindow.print();

  setBuilderMessage("Janela de impressão aberta. Escolha “Salvar como PDF”.", "ok");
}

async function generateBuilderHex() {
  const html = getBuilderHtml();

  if (!html) {
    setBuilderMessage("Crie ou edite um modelo antes de gerar Hex/GZIP.", "error");
    return;
  }

  try {
    const hex = await gzipHtmlToHex(html);
    document.getElementById("builderHexOutput").value = hex;
    setBuilderMessage("Hex/GZIP gerado com sucesso. Use este conteúdo no campo Arquivo quando aplicável.", "ok");
  } catch (error) {
    console.error(error);
    setBuilderMessage(error.message || "Falha ao gerar Hex/GZIP.", "error");
  }
}

async function gzipHtmlToHex(html) {
  if (!("CompressionStream" in window)) {
    throw new Error("Este navegador não suporta CompressionStream. Use Chrome ou Edge atualizado.");
  }

  const bytes = new TextEncoder().encode(html);
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("gzip"));
  const buffer = await new Response(stream).arrayBuffer();
  const hex = Array.from(new Uint8Array(buffer))
    .map(byte => byte.toString(16).padStart(2, "0").toUpperCase())
    .join("");

  return `0x${hex}`;
}

async function copyTextLocal(text) {
  if (!text) {
    setBuilderMessage("Nada para copiar ainda.", "error");
    return;
  }

  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand("copy");
    textarea.remove();
  }

  setBuilderMessage("Conteúdo copiado para a área de transferência.", "ok");
}

function setBuilderMessage(text, type = "ok") {
  const box = document.getElementById("builderMessage");

  if (!box) return;

  box.textContent = text;
  box.classList.toggle("ok", type === "ok");
  box.classList.toggle("error", type === "error");
}

function downloadTextFileLocal(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;
  link.click();

  URL.revokeObjectURL(url);
}

function escapeHtmlLocal(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function escapeAttributeLocal(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;");
}

function slugifyLocal(text) {
  return String(text)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}
