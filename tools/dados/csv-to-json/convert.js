import { analisarCsv, detectarDelimitador } from '../csv-validator/parser.js';

// A detecção trabalha por linha física; só para escolher o separador,
// juntamos um cabeçalho que contenha quebras de linha entre aspas.
function logicalHeader(text) {
  const source = text.trimStart();
  let quoted = false;
  let end = 0;
  for (; end < source.length; end += 1) {
    const char = source[end];
    if (char === '"') quoted = !quoted;
    if (!quoted && (char === '\r' || char === '\n')) break;
  }
  return source.slice(0, end).replace(/\r\n|\r|\n/g, ' ');
}

export function parseCsv(text) {
  const counts = detectarDelimitador(logicalHeader(text), 1).contagens;
  const delimiter = counts[';']?.total ? ';' : ',';
  const { cabecalho, linhas } = analisarCsv(text, { delimitador: delimiter });
  return linhas.map(({ campos }) =>
    Object.fromEntries(cabecalho.map((name, index) => [name, campos[index] ?? '']))
  );
}
