# 🐞 Bugs

Defeitos abertos. Formato em [README.md](README.md).


- [ ] Conversor CSV → JSON quebra campo com o separador entre aspas 📅 2026-12-04 🔽 baixa #area/ferramentas #esforco/p 🤖
  - Contexto: `tools/dados/csv-to-json/csv-to-json.js` separa a linha com `split(sep)`, então `"Rua A; 10";Ana` vira três colunas em vez de duas, e a quebra de linha dentro de aspas também parte o registro. O `CLAUDE.md` já avisa para **não** usar `split(";")` no validador de CSV pelo mesmo motivo, e o parser certo (RFC 4180) já existe em `tools/dados/csv-validator/parser.js`
  - Achado ao mover o script para fora do HTML (CSP); o código foi movido **sem** alteração de comportamento
  - Ação: trocar o `parseCsv` do conversor pelo parser do validador (importar o módulo, o que pede `type="module"` na tag) e acrescentar um teste com campo entre aspas e delimitador dentro
  - Issue pública para contribuição: [#62 — CSV to JSON: preserve quoted delimiters and multiline fields](https://github.com/jonathanmesquita/arriba_platform/issues/62)
