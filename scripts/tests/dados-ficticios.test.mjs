/* Gerador de dados fictícios (assets/js/fake-data-br.js), usado pela massa
   de dados e pelos exemplos da tela da API. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { digitoCnpj, digitoRg, formatarDataBr, formatarRg, gerarCelular, gerarCep, gerarCnpj, gerarCnpjAlfanumerico, gerarCpf, gerarDataEntre, gerarEmail, gerarRg, validarRg } from "../../assets/js/fake-data-br.js";
import { cnpjValido, cpfValido } from "../../assets/js/validar-documentos.js";

test("celular: DDD + 9 + 8 dígitos", () => {
  for (let i = 0; i < 200; i += 1) assert.match(gerarCelular(), /^\d{2}9\d{8}$/);
});

test("CEP com 8 dígitos e e-mail sempre no domínio de exemplo", () => {
  for (let i = 0; i < 100; i += 1) assert.match(String(gerarCep()).replace(/\D/g, ""), /^\d{8}$/);
  assert.equal(gerarEmail("José da Silva", 3), "jose.da.silva3@exemplo.com");
});

test("data sorteada dentro do intervalo", () => {
  for (let i = 0; i < 100; i += 1) {
    const d = gerarDataEntre("2020-01-01", "2020-12-31");
    assert.ok(d >= "2020-01-01" && d <= "2020-12-31", d);
  }
  assert.equal(formatarDataBr("2026-11-06"), "06/11/2026");
});

/* O verificador do RG (padrão de São Paulo) conferido por um caminho
   independente do código: com ele no fim valendo peso 100, a soma inteira
   tem de ser múltipla de 11 ("X" vale 10). */
function somaDeConferencia(rg) {
  const valor = (c) => (c === "X" ? 10 : Number(c));
  return [...rg.slice(0, 8)].reduce((acc, d, i) => acc + Number(d) * (i + 2), 0) + valor(rg[8]) * 100;
}

test("RG: dígito calculado à mão, inclusive o X e o zero", () => {
  // 1×2 + 0×3 + ... + 0×9 = 2 -> faltam 9 para 11.
  assert.equal(digitoRg("10000000"), "9");
  // 0×2 + ... + 1×9 = 9 -> faltam 2.
  assert.equal(digitoRg("00000001"), "2");
  // 6×2 + 0... = 12 -> resto 1 -> faltam 10 -> X.
  assert.equal(digitoRg("60000000"), "X");
  // 0... + 1×5 + 1×6 = 11 -> não falta nada -> 0.
  assert.equal(digitoRg("00011000"), "0");
  // Conferido contra um RG saído de um gerador de referência (24.013.068-6).
  assert.equal(digitoRg("24013068"), "6");
  assert.throws(() => digitoRg("123"));
});

test("RG gerado: 8 dígitos + verificador, e a soma fecha em múltiplo de 11", () => {
  let comX = 0;
  for (let i = 0; i < 2000; i += 1) {
    const rg = gerarRg();
    assert.match(rg, /^[1-9]\d{7}[\dX]$/);
    assert.equal(somaDeConferencia(rg) % 11, 0, rg);
    assert.equal(validarRg(rg), true, rg);
    if (rg.endsWith("X")) comX += 1;
  }
  assert.ok(comX > 0, "em 2000 sorteios o X aparece (1 em 11)");
});

test("RG: pontuação e validação", () => {
  assert.equal(formatarRg("600000000"), "60.000.000-0");
  assert.equal(formatarRg("60000000X"), "60.000.000-X");
  assert.equal(validarRg("60.000.000-X"), true);
  assert.equal(validarRg("60.000.000-x"), true);
  assert.equal(validarRg("60.000.000-1"), false);
  assert.equal(validarRg("123"), false);
  assert.equal(validarRg(""), false);
});

/* CEP: o sufixo de 3 dígitos tem de ser preenchido com zeros À DIREITA do prefixo. Antes o sufixo
   saía sem preenchimento e o padStart do fim punha os zeros na frente do CEP inteiro: em ~10% dos
   casos saía "00123455", que não é um CEP. O prefixo vai de 10000 a 99999, então nenhum CEP
   fictício começa por zero. */
test("CEP: 8 dígitos, nunca começa por zero e o sufixo mantém os zeros", () => {
  const sufixos = new Set();
  for (let i = 0; i < 3000; i += 1) {
    const cep = gerarCep();
    assert.match(cep, /^[1-9]\d{7}$/, cep);
    sufixos.add(cep.slice(5));
  }
  assert.ok([...sufixos].some((s) => s.startsWith("0")), "sufixos com zero à esquerda (ex.: 007) deveriam aparecer");
});

test("CPF gerado passa na conferência de CPF do site", () => {
  for (let i = 0; i < 500; i += 1) assert.ok(cpfValido(gerarCpf()), "CPF gerado inválido");
});

test("CNPJ numérico: 14 dígitos, filial 0001 e verificadores que passam na conferência do site", () => {
  for (let i = 0; i < 500; i += 1) {
    const cnpj = gerarCnpj();
    assert.match(cnpj, /^\d{8}0001\d{2}$/, cnpj);
    assert.ok(cnpjValido(cnpj), `CNPJ inválido: ${cnpj}`);
  }
});

/* O exemplo público da Receita para o CNPJ alfanumérico: raiz 12ABC345, filial 01DE, DV 35.
   Conferido assim, e não só pelo próprio gerador, para o cálculo não ser testado contra si. */
test("CNPJ alfanumérico: o exemplo público da Receita dá DV 35", () => {
  const base = "12ABC34501DE";
  assert.equal(digitoCnpj(base), 3);
  assert.equal(digitoCnpj(`${base}3`), 5);
});

test("CNPJ alfanumérico gerado: 12 caracteres + 2 dígitos, filial 0001, verificadores corretos", () => {
  for (let i = 0; i < 500; i += 1) {
    const cnpj = gerarCnpjAlfanumerico();
    assert.match(cnpj, /^[A-Z0-9]{8}0001\d{2}$/, cnpj);
    assert.equal(String(digitoCnpj(cnpj.slice(0, 12))), cnpj[12], cnpj);
    assert.equal(String(digitoCnpj(cnpj.slice(0, 13))), cnpj[13], cnpj);
  }
  assert.throws(() => digitoCnpj("123"), /12 ou 13/);
});

