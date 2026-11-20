'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { validarCnpj } = require('../api/admin-cadastrar-instituicao');
test('CNPJ opcional e formato válido', () => {
  assert.equal(validarCnpj(''), true);
  assert.equal(validarCnpj('11.222.333/0001-81'), true);
  assert.equal(validarCnpj('11222333000181'), true);
});
test('CNPJ inválido não é aceito', () => {
  for (const value of ['11.222.333/0001-82','00000000000000','12345678901234','11-222-333/0001-81','123','abcdefghijklmn']) {
    assert.equal(validarCnpj(value),false,value);
  }
});
