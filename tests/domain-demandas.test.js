'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { validarTransicao, validarNovaDemanda, transicaoPermitida } = require('../src/domain/demandas');

test('demanda recebida pode iniciar triagem', () => {
  assert.equal(validarTransicao('RECEBIDA', 'EM_TRIAGEM').ok, true);
});
test('demanda recebida nao pode ser convertida diretamente', () => {
  assert.equal(validarTransicao('RECEBIDA', 'CONVERTIDA_PROJETO').codigo, 'TRANSICAO_INVALIDA');
});
test('rejeicao exige justificativa', () => {
  assert.equal(validarTransicao('EM_TRIAGEM', 'REJEITADA').codigo, 'JUSTIFICATIVA_OBRIGATORIA');
  assert.equal(validarTransicao('EM_TRIAGEM', 'REJEITADA', 'Fora do escopo').ok, true);
});
test('status final nao permite novas transicoes', () => {
  assert.equal(transicaoPermitida('CONVERTIDA_PROJETO', 'EM_TRIAGEM'), false);
});
test('demanda valida campos essenciais e origem', () => {
  assert.equal(validarNovaDemanda({titulo:'Problema local',descricao:'Solicitacao comunitaria',origem:'COMUNIDADE'}).ok,true);
  assert.equal(validarNovaDemanda({titulo:'Problema local',descricao:'Solicitacao comunitaria',origem:'DESCONHECIDA'}).codigo,'ORIGEM_INVALIDA');
});
