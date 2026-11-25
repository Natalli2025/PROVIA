'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '../js/rev34-admin-global.js'), 'utf8');
const match = source.match(/  function cnpjValido\(value\) \{[\s\S]*?\n  \}\r?\n  function buildInstitutions/);
assert.ok(match, 'Validador do formulário precisa existir');
const fn = match[0].replace(/\n  function buildInstitutions$/, '');
const validar = vm.runInNewContext('(' + fn.trim() + ')');

test('formulário aceita CNPJ vazio e com dígitos verificadores válidos', () => {
  for (const value of ['', '11.222.333/0001-81', '11222333000181']) {
    assert.equal(validar(value), true, value);
  }
});
test('formulário rejeita CNPJ inválido antes de enviar à API', () => {
  for (const value of ['11.222.333/0001-82', '00000000000000', '12345678901234', '123', 'abcdefghijklmn']) {
    assert.equal(validar(value), false, value);
  }
});
