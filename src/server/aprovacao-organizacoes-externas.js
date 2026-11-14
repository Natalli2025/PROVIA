'use strict';
// REV.34: politica pura de aprovacao; nao escreve no banco nem habilita rotas.
const STAGES = Object.freeze({
  PENDENTE_GLOBAL: 'PENDENTE_GLOBAL',
  PENDENTE_INSTITUICAO: 'PENDENTE_INSTITUICAO',
  APROVADA: 'APROVADA',
  REJEITADA_GLOBAL: 'REJEITADA_GLOBAL',
  REJEITADA_INSTITUICAO: 'REJEITADA_INSTITUICAO'
});
const ACTIONS = Object.freeze({
  APROVAR_GLOBAL: 'APROVAR_GLOBAL',
  REJEITAR_GLOBAL: 'REJEITAR_GLOBAL',
  APROVAR_INSTITUICAO: 'APROVAR_INSTITUICAO',
  REJEITAR_INSTITUICAO: 'REJEITAR_INSTITUICAO'
});
function transitionExternalApproval(current, action, actor) {
  if (!Object.values(STAGES).includes(current)) throw new TypeError('ETAPA_INVALIDA');
  if (!actor || actor.active !== true) throw new Error('ATOR_INATIVO');
  if (current === STAGES.PENDENTE_GLOBAL && [ACTIONS.APROVAR_GLOBAL, ACTIONS.REJEITAR_GLOBAL].includes(action)) {
    if (actor.role !== 'ADMIN_GLOBAL') throw new Error('ACESSO_NEGADO');
    return action === ACTIONS.APROVAR_GLOBAL ? STAGES.PENDENTE_INSTITUICAO : STAGES.REJEITADA_GLOBAL;
  }
  if (current === STAGES.PENDENTE_INSTITUICAO && [ACTIONS.APROVAR_INSTITUICAO, ACTIONS.REJEITAR_INSTITUICAO].includes(action)) {
    if (actor.role !== 'ADMIN_INSTITUCIONAL' || actor.institutionId !== actor.targetInstitutionId || !actor.institutionId)
      throw new Error('ACESSO_NEGADO');
    return action === ACTIONS.APROVAR_INSTITUICAO ? STAGES.APROVADA : STAGES.REJEITADA_INSTITUICAO;
  }
  throw new Error('TRANSICAO_NAO_PERMITIDA');
}
module.exports = { STAGES, ACTIONS, transitionExternalApproval };
