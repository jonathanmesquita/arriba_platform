import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCsv } from '../../tools/dados/csv-to-json/convert.js';

test('converte CSV simples com vírgula e ponto e vírgula', () => {
  for (const sep of [',', ';']) {
    assert.deepEqual(parseCsv(`nome${sep}cidade\nAna${sep}Recife\n`), [
      { nome: 'Ana', cidade: 'Recife' }
    ]);
  }
  assert.deepEqual(parseCsv(' '), []);
  assert.deepEqual(parseCsv('nome;cidade'), []);
});

test('preserva delimitadores e aspas escapadas dentro de campos', () => {
  assert.deepEqual(parseCsv('address;name\n"Rua A; 10";Ana'), [
    { address: 'Rua A; 10', name: 'Ana' }
  ]);
  assert.deepEqual(parseCsv('address,name\n"Rua A, 10","Ana ""A"""'), [
    { address: 'Rua A, 10', name: 'Ana "A"' }
  ]);
});

test('preserva quebras de linha entre aspas e não cria registros extras', () => {
  for (const sep of [',', ';']) {
    for (const eol of ['\n', '\r\n', '\r']) {
      const text = `nome${sep}nota${eol}Ana${sep}"${eol}linha 1${eol}linha 2${eol}"${eol}Bia${sep}fim${eol}`;
      assert.deepEqual(parseCsv(text), [
        { nome: 'Ana', nota: `${eol}linha 1${eol}linha 2${eol}` },
        { nome: 'Bia', nota: 'fim' }
      ]);
    }
  }
});

test('ignora delimitador entre aspas no cabeçalho e mantém colunas vazias', () => {
  assert.deepEqual(parseCsv('\uFEFF"nome;apelido",cidade,nota\nAna,,"  texto  "\n\nBia,Recife,'), [
    { 'nome;apelido': 'Ana', cidade: '', nota: '  texto  ' },
    { 'nome;apelido': 'Bia', cidade: 'Recife', nota: '' }
  ]);
});

test('detecta o delimitador quando o cabeçalho tem quebra de linha entre aspas', () => {
  assert.deepEqual(parseCsv('"nome\napelido;nome",cidade\nAna,Recife'), [
    { 'nome\napelido;nome': 'Ana', cidade: 'Recife' }
  ]);
});

test('botão de conversão e download usam o mesmo JSON', async () => {
  const elements = {
    csvInput: { value: 'nome;nota\nAna;"a;b\nc"' },
    jsonOutput: { textContent: '[]' },
    convertBtn: {},
    downloadBtn: {}
  };
  const link = { click() { this.clicked = true; } };
  const originalDocument = globalThis.document;
  const originalCreate = URL.createObjectURL;
  const originalRevoke = URL.revokeObjectURL;
  let saved;
  let revoked;
  try {
    globalThis.document = {
      getElementById: (id) => elements[id],
      createElement: () => link
    };
    URL.createObjectURL = (blob) => { saved = blob; return 'blob:example'; };
    URL.revokeObjectURL = (url) => { revoked = url; };
    await import('../../tools/dados/csv-to-json/csv-to-json.js');
    elements.convertBtn.onclick();
    assert.deepEqual(JSON.parse(elements.jsonOutput.textContent), [{ nome: 'Ana', nota: 'a;b\nc' }]);
    elements.downloadBtn.onclick();
    assert.equal(await saved.text(), elements.jsonOutput.textContent);
    assert.equal(link.download, 'csv-convertido.json');
    assert.equal(link.clicked, true);
    assert.equal(revoked, 'blob:example');
  } finally {
    if (originalDocument === undefined) delete globalThis.document;
    else globalThis.document = originalDocument;
    URL.createObjectURL = originalCreate;
    URL.revokeObjectURL = originalRevoke;
  }
});
