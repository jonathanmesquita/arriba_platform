/* Código próprio de layout-padrao.html. Fica em arquivo (e não num <script> dentro do HTML) por causa da CSP. */
import { CSV_LAYOUTS, LAYOUT_KEYS } from "../layouts-csv.js";

const el = (tag, props = {}, filhos = []) => {
  const no = document.createElement(tag);
  Object.entries(props).forEach(([k, v]) => {
    if (k === "texto") no.textContent = v; else if (k === "classe") no.className = v; else no.setAttribute(k, v);
  });
  [].concat(filhos).forEach((f) => no.append(f));
  return no;
};

const chaves = LAYOUT_KEYS.filter((k) => CSV_LAYOUTS[k]);
document.getElementById("indice").append(...chaves.map((k) =>
  el("a", { href: `#layout-${k}`, texto: CSV_LAYOUTS[k].label })));

document.getElementById("layouts").append(...chaves.map((k) => {
  const l = CSV_LAYOUTS[k];
  return el("section", { classe: "panel", id: `layout-${k}`, "aria-labelledby": `titulo-${k}` }, [
    el("h2", { id: `titulo-${k}`, texto: l.label }),
    el("p", { classe: "meta" }, [
      el("code", { texto: l.filename }),
      document.createTextNode(` · Tipo_Registro = ${l.tipoRegistro} · ${l.headers.length} colunas`)
    ]),
    el("div", { classe: "tabela-wrap" }, el("table", {}, [
      el("thead", {}, el("tr", {}, [el("th", { scope: "col", texto: "#" }), el("th", { scope: "col", texto: "Coluna" })])),
      el("tbody", {}, l.headers.map((h, i) => el("tr", {}, [el("td", { classe: "pos", texto: String(i + 1) }), el("td", { classe: "col", texto: h })])))
    ]))
  ]);
}));
