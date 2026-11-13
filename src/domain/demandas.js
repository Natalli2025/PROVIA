'use strict';

// PROVIA REV.34 — Regras puras de domínio. Não acessa banco nem autoriza usuários.
// A API deve validar autenticação, vínculo institucional e permissões ANTES de usar estas regras.
const ESTADOS = Object.freeze([
  'RECEBIDA', 'EM_TRIAGEM', 'EM_ANALISE', 'APROVADA',
  'REJEITADA', 'CONVERTIDA_PROJETO', 'ARQUIVADA'
]);

const TRANSICOES = Object.freeze({
  RECEBIDA: ['EM_TRIAGEM', 'ARQUIVADA'],
  EM_TRIAGEM: ['EM_ANALISE', 'APROVADA', 'REJEITADA', 'ARQUIVADA'],
  EM_ANALISE: ['APROVADA', 'REJEITADA', 'EM_TRIAGEM'],
  APROVADA: ['CONVERTIDA_PROJETO', 'ARQUIVADA'],
  REJEITADA: ['EM_TRIAGEM', 'ARQUIVADA'],
  CONVERTIDA_PROJETO: [],
  ARQUIVADA: []
});

const ORIGENS = Object.freeze(['COMUNIDADE', 'EMPRESA', 'ORGAO_PUBLICO', 'INSTITUICAO']);
const PRIORIDADES = Object.freeze(['BAIXA', 'NORMAL', 'ALTA', 'URGENTE']);

function transicaoPermitida(atual, proximo) {
  return Object.hasOwn(TRANSICOES, atual) && TRANSICOES[atual].includes(proximo);
}

function validarTransicao(atual, proximo, justificativa) {
  if (!ESTADOS.includes(atual) || !ESTADOS.includes(proximo)) {
    return { ok: false, codigo: 'STATUS_DESCONHECIDO' };
  }
  if (!transicaoPermitida(atual, proximo)) {
    return { ok: false, codigo: 'TRANSICAO_INVALIDA' };
  }
  if (['REJEITADA', 'ARQUIVADA'].includes(proximo) &&
      (typeof justificativa !== 'string' || !justificativa.trim())) {
    return { ok: false, codigo: 'JUSTIFICATIVA_OBRIGATORIA' };
  }
  return { ok: true };
}

function validarNovaDemanda(dados) {
  if (!dados || typeof dados !== 'object' || Array.isArray(dados)) {
    return { ok: false, codigo: 'DADOS_INVALIDOS' };
  }
  if (typeof dados.titulo !== 'string' || !dados.titulo.trim() || dados.titulo.length > 200) {
    return { ok: false, codigo: 'TITULO_INVALIDO' };
  }
  if (typeof dados.descricao !== 'string' || !dados.descricao.trim()) {
    return { ok: false, codigo: 'DESCRICAO_INVALIDA' };
  }
  if (!ORIGENS.includes(dados.origem)) {
    return { ok: false, codigo: 'ORIGEM_INVALIDA' };
  }
  if (dados.prioridade !== undefined && !PRIORIDADES.includes(dados.prioridade)) {
    return { ok: false, codigo: 'PRIORIDADE_INVALIDA' };
  }
  return { ok: true };
}

module.exports = {
  ESTADOS, TRANSICOES, ORIGENS, PRIORIDADES,
  transicaoPermitida, validarTransicao, validarNovaDemanda
};
