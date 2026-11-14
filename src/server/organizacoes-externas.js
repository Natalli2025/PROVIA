'use strict';
const { assertUuid } = require('./demandas-repository');

function assertExternalScope(orgId) { assertUuid(orgId, 'organizacaoId'); }
function parseExternalQuery(query = {}) {
  if (!query || Array.isArray(query) || typeof query !== 'object') throw new TypeError('PARAMETROS_INVALIDOS');
  if (Object.keys(query).some(k => !['organizacao_id','demanda_id','limit','offset'].includes(k))) throw new TypeError('PARAMETROS_INVALIDOS');
  assertExternalScope(query.organizacao_id);
  if (query.demanda_id !== undefined) assertUuid(query.demanda_id, 'demandaId');
  const page = (key, fallback, min, max) => {
    if (query[key] === undefined) return fallback;
    if (typeof query[key] !== 'string' || !/^\d{1,7}$/.test(query[key])) throw new TypeError('PAGINACAO_INVALIDA');
    const value = Number(query[key]);
    if (value < min || value > max) throw new RangeError('PAGINACAO_INVALIDA');
    return value;
  };
  return { organizationId: query.organizacao_id, demandId: query.demanda_id, limit: page('limit',25,1,100), offset: page('offset',0,0,1000000) };
}
async function getActiveExternalMembership(client, authUserId, organizationId) {
  assertUuid(authUserId, 'authUserId'); assertExternalScope(organizationId);
  const result = await client.query(
    `SELECT o.id AS organizacao_id, u.id AS usuario_id, uo.papel
       FROM provia.usuarios u
       JOIN provia.usuario_organizacoes uo ON uo.usuario_id = u.id
       JOIN provia.organizacoes_externas o ON o.id = uo.organizacao_id
      WHERE u.auth_id = $1::uuid AND u.status = 'ATIVO'
        AND uo.organizacao_id = $2::uuid AND uo.status = 'ATIVO'
        AND o.status = 'ATIVA'
        AND uo.papel IN ('ADMIN_ORGANIZACAO','REPRESENTANTE')
      LIMIT 1`, [authUserId, organizationId]
  );
  return result.rows[0] || null;
}
async function listOwnExternalDemands(client, membership, query) {
  if (!membership || membership.organizacao_id !== query.organizationId) throw new Error('ACESSO_NEGADO');
  const values = [membership.organizacao_id, membership.usuario_id];
  let sql = `SELECT id, codigo, titulo, origem, status, prioridade, criado_em, atualizado_em
    FROM provia.demandas
    WHERE organizacao_origem_id = $1::uuid AND usuario_solicitante_id = $2::uuid`;
  if (query.demandId) { values.push(query.demandId); sql += ' AND id = $3::uuid'; }
  sql += ' ORDER BY criado_em DESC, id DESC';
  if (!query.demandId) { values.push(query.limit,query.offset); sql += ` LIMIT $3 OFFSET $4`; }
  const result = await client.query(sql, values);
  return query.demandId ? result.rows[0] || null : result.rows;
}
module.exports = { parseExternalQuery, getActiveExternalMembership, listOwnExternalDemands };
