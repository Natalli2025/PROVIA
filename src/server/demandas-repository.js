'use strict';

// REV.34 — consultas parametrizadas. Uso somente após autenticação server-side
// e autorização do escopo institucional. Não expor este módulo diretamente ao navegador.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function assertUuid(value, field) {
  if (typeof value !== 'string' || !UUID.test(value)) {
    const error = new TypeError(field + ' deve ser UUID valido');
    error.code = 'INVALID_UUID';
    throw error;
  }
}

async function listarDemandasInstituicao(client, instituicaoId, options = {}) {
  assertUuid(instituicaoId, 'instituicaoId');
  if (!client || typeof client.query !== 'function') throw new TypeError('Cliente SQL invalido');
  const limit = Number.isInteger(options.limit) ? options.limit : 25;
  const offset = Number.isInteger(options.offset) ? options.offset : 0;
  if (limit < 1 || limit > 100 || offset < 0) throw new RangeError('Paginacao invalida');
  const result = await client.query(
    `SELECT id, codigo, titulo, origem, status, prioridade, criado_em, atualizado_em
       FROM provia.demandas
      WHERE instituicao_responsavel_id = $1
      ORDER BY criado_em DESC, id DESC
      LIMIT $2 OFFSET $3`,
    [instituicaoId, limit, offset]
  );
  return result.rows;
}

async function obterDemandaInstituicao(client, instituicaoId, demandaId) {
  assertUuid(instituicaoId, 'instituicaoId');
  assertUuid(demandaId, 'demandaId');
  if (!client || typeof client.query !== 'function') throw new TypeError('Cliente SQL invalido');
  const result = await client.query(
    `SELECT id, codigo, titulo, descricao, categoria, origem, status, prioridade,
            usuario_solicitante_id, instituicao_origem_id, organizacao_origem_id,
            instituicao_responsavel_id, criado_em, atualizado_em
       FROM provia.demandas
      WHERE instituicao_responsavel_id = $1 AND id = $2`,
    [instituicaoId, demandaId]
  );
  return result.rows[0] || null;
}

module.exports = { listarDemandasInstituicao, obterDemandaInstituicao, assertUuid };
