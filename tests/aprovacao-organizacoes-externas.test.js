'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { STAGES, ACTIONS, transitionExternalApproval: transition } = require('../src/server/aprovacao-organizacoes-externas');
const globalAdmin = {role:'ADMIN_GLOBAL',active:true};
const institutionalAdmin = {role:'ADMIN_INSTITUCIONAL',active:true,institutionId:'inst-a',targetInstitutionId:'inst-a'};
test('global aprova primeira etapa, instituicao aprova segunda', () => {
  const stage = transition(STAGES.PENDENTE_GLOBAL,ACTIONS.APROVAR_GLOBAL,globalAdmin);
  assert.equal(stage,STAGES.PENDENTE_INSTITUICAO);
  assert.equal(transition(stage,ACTIONS.APROVAR_INSTITUICAO,institutionalAdmin),STAGES.APROVADA);
});
test('rejeicao em qualquer etapa e terminal', () => {
  const rejectedGlobal=transition(STAGES.PENDENTE_GLOBAL,ACTIONS.REJEITAR_GLOBAL,globalAdmin);
  const rejectedInstitution=transition(STAGES.PENDENTE_INSTITUICAO,ACTIONS.REJEITAR_INSTITUICAO,institutionalAdmin);
  assert.equal(rejectedGlobal,STAGES.REJEITADA_GLOBAL);
  assert.equal(rejectedInstitution,STAGES.REJEITADA_INSTITUICAO);
  assert.throws(()=>transition(rejectedGlobal,ACTIONS.APROVAR_INSTITUICAO,institutionalAdmin));
  assert.throws(()=>transition(rejectedInstitution,ACTIONS.APROVAR_GLOBAL,globalAdmin));
});
test('nao permite pular etapa global', () => {
  assert.throws(()=>transition(STAGES.PENDENTE_GLOBAL,ACTIONS.APROVAR_INSTITUICAO,institutionalAdmin));
  assert.throws(()=>transition(STAGES.PENDENTE_INSTITUICAO,ACTIONS.APROVAR_GLOBAL,globalAdmin));
});
test('nao permite instituicao diferente', () => {
  assert.throws(()=>transition(STAGES.PENDENTE_INSTITUICAO,ACTIONS.APROVAR_INSTITUICAO,{...institutionalAdmin,institutionId:'inst-b'}));
});
test('nao permite usuario inativo ou papel incorreto', () => {
  assert.throws(()=>transition(STAGES.PENDENTE_GLOBAL,ACTIONS.APROVAR_GLOBAL,{...globalAdmin,active:false}));
  assert.throws(()=>transition(STAGES.PENDENTE_GLOBAL,ACTIONS.APROVAR_GLOBAL,institutionalAdmin));
  assert.throws(()=>transition(STAGES.PENDENTE_INSTITUICAO,ACTIONS.APROVAR_INSTITUICAO,globalAdmin));
});
test('nao permite reaprovar ou alterar decisao final', () => {
  assert.throws(()=>transition(STAGES.APROVADA,ACTIONS.APROVAR_INSTITUICAO,institutionalAdmin));
  assert.throws(()=>transition(STAGES.APROVADA,ACTIONS.REJEITAR_GLOBAL,globalAdmin));
});
