/* Sandbox SQL: roda, contra o AlaSQL de verdade, todas as consultas que o site oferece.
 *
 * Por que existe: o simulador tem limites que o T-SQL não tem (`SELECT * INTO` estoura, `AS Total` quebra
 * o parser) e o AlaSQL vem de CDN — o Dependabot não o enxerga. Antes, subir a versão pedia rodar as
 * lições à mão. Agora a conferência é este arquivo, e ele também trava a versão: o AlaSQL daqui (devDependency)
 * tem de ser o MESMO que as duas telas carregam do CDN, senão o teste prova uma coisa e o site roda outra.
 *
 * Para subir o AlaSQL: trocar a versão no `package.json` (e `npm install`), nas duas tags do HTML, gerar o
 * hash SRI do pacote npm — e rodar este teste. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const require = createRequire(import.meta.url);
const alasql = require("alasql");
globalThis.alasql = alasql; // o módulo do sandbox usa o global, como no navegador

const { semearTabelas, executarQuery } = await import("../../assets/js/sql-sandbox.js");
const { SANDBOX_SCHEMA, CONSULTAS_EXEMPLO } = await import("../../assets/data/sandbox-schema.js");
const { TRACK_7_LICOES } = await import("../../assets/data/tracks/track-7-sql.js");

const TELAS = [
  "tools/cobranca/sql-playground/sql-playground.html",
  "tools/cobranca/treinamento-sql/treinamento-sql.html"
];

test("o AlaSQL do teste é o mesmo que as telas carregam do CDN", () => {
  const instalada = JSON.parse(readFileSync(join(raiz, "scripts/node_modules/alasql/package.json"), "utf8")).version;
  for (const tela of TELAS) {
    const html = readFileSync(join(raiz, tela), "utf8");
    const m = html.match(/cdn\.jsdelivr\.net\/npm\/alasql@([0-9.]+)\/dist\/alasql\.min\.js/);
    assert.ok(m, `${tela}: não achei a tag do AlaSQL`);
    assert.equal(m[1], instalada, `${tela} carrega a ${m[1]} e o teste roda a ${instalada}`);
  }
});

test("as tabelas do sandbox são semeadas sem falha, com a contagem declarada", () => {
  const { ok, falhas } = semearTabelas(SANDBOX_SCHEMA);
  assert.deepEqual(falhas, []);
  assert.equal(ok.length, SANDBOX_SCHEMA.length);
  for (const t of SANDBOX_SCHEMA) {
    const [{ n }] = alasql(`SELECT COUNT(*) AS n FROM ${t.tabela}`);
    assert.equal(n, t.dados.length, `tabela ${t.tabela}`);
  }
});

test("semear duas vezes não duplica linha (idempotente, como o reload da página)", () => {
  semearTabelas(SANDBOX_SCHEMA);
  semearTabelas(SANDBOX_SCHEMA);
  const t = SANDBOX_SCHEMA[0];
  assert.equal(alasql(`SELECT COUNT(*) AS n FROM ${t.tabela}`)[0].n, t.dados.length);
});

/* Cada consulta que a tela oferece tem de rodar sem erro e devolver linhas: uma consulta de exemplo que
 * volta vazia é uma lição que parece quebrada. */
function consultas() {
  const lista = [];
  for (const c of CONSULTAS_EXEMPLO) lista.push({ onde: `playground · ${c.id}`, sql: c.sql });
  for (const l of TRACK_7_LICOES) {
    if (l.tryIt?.query) lista.push({ onde: `lição ${l.id} · try it`, sql: l.tryIt.query });
    (l.exercicios || []).forEach((e, i) => {
      if (e.solucao) lista.push({ onde: `lição ${l.id} · exercício ${i + 1}`, sql: e.solucao });
    });
  }
  return lista;
}

for (const { onde, sql } of consultas()) {
  test(`roda: ${onde}`, () => {
    semearTabelas(SANDBOX_SCHEMA);
    const r = executarQuery(sql);
    assert.equal(r.erro, null, `erro: ${r.erro}\n${sql}`);
    assert.ok(Array.isArray(r.linhas), "não devolveu linhas");
    assert.ok(r.linhas.length > 0, `voltou vazia:\n${sql}`);
  });
}
