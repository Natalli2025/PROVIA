'use strict';
const { validateRev34Environment, HOMOLOG_BRANCH_ID } = require('./rev34-environment');
const { assertLeastPrivilegeSession } = require('./db-role-guard');
const { assertUuid, listarDemandasInstituicao, obterDemandaInstituicao } = require('./demandas-repository');

function parseQuery(req) {
  let query = req.query;
  if (!query) {
    query = Object.create(null);
    for (const [key, value] of new URL(req.url, 'http://localhost').searchParams) {
      if (Object.hasOwn(query, key)) throw new TypeError('Repeated parameter');
      query[key] = value;
    }
  }
  const allowed = ['instituicao_id', 'demanda_id', 'limit', 'offset'];
  if (Object.keys(query).some(key => !allowed.includes(key) || typeof query[key] !== 'string')) throw new TypeError('Invalid parameter');
  assertUuid(query.instituicao_id, 'instituicao_id');
  if (query.demanda_id !== undefined) assertUuid(query.demanda_id, 'demanda_id');
  const number = (key, fallback, max, min = 0) => {
    if (query[key] === undefined) return fallback;
    if (!/^\d{1,7}$/.test(query[key])) throw new RangeError('Invalid pagination');
    const value = Number(query[key]);
    if (value < min || value > max) throw new RangeError('Invalid pagination');
    return value;
  };
  return { institutionId: query.instituicao_id, demandId: query.demanda_id,
    limit: number('limit', 25, 100, 1), offset: number('offset', 0, 1000000) };
}

function createDemandasHandler({ verifyToken, createClient, env = process.env }) {
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Allow', 'GET');
    const send = (status, codigo) => res.status(status).json({ ok: false, codigo });
    if (req.method !== 'GET') return send(405, 'METODO_NAO_PERMITIDO');
    const ambiente = validateRev34Environment(env); if (!ambiente.ok || ambiente.branchId !== HOMOLOG_BRANCH_ID || env.PROVIA_DEMANDAS_READ_ENABLED !== 'true') return send(503, 'AMBIENTE_NAO_HOMOLOGADO');
    let authId, query;
    try { authId = await verifyToken(req); assertUuid(authId, 'authId'); }
    catch (error) { return send(error.status === 503 ? 503 : 401, error.status === 503 ? 'AUTH_NAO_CONFIGURADO' : 'NAO_AUTENTICADO'); }
    try { query = parseQuery(req); }
    catch { return send(400, 'PARAMETROS_INVALIDOS'); }
    let client, transaction = false;
    try {
      client = createClient();
      await client.connect();
      await client.query('BEGIN READ ONLY'); transaction = true;
      await client.query('SET LOCAL ROLE provia_api');
      await assertLeastPrivilegeSession(client);
      await client.query("SELECT set_config('app.usuario_auth_id', $1, true)", [authId]);
      const access = await client.query('SELECT (provia.usuario_e_admin_global() OR provia.usuario_pertence_instituicao($1::uuid)) AS permitido', [query.institutionId]);
      if (access.rows[0]?.permitido !== true) {
        await client.query('ROLLBACK'); transaction = false;
        return send(403, 'ACESSO_NEGADO');
      }
      const item = query.demandId
        ? await obterDemandaInstituicao(client, query.institutionId, query.demandId)
        : await listarDemandasInstituicao(client, query.institutionId, query);
      await client.query('COMMIT'); transaction = false;
      if (query.demandId) {
        if (!item) return send(404, 'DEMANDA_NAO_ENCONTRADA');
        return res.status(200).json({ ok: true, demanda: item });
      }
      return res.status(200).json({ ok: true, demandas: item, paginacao: { limit: query.limit, offset: query.offset, retornados: item.length } });
    } catch {
      if (transaction) await client.query('ROLLBACK').catch(() => {});
      return send(503, 'CONSULTA_INDISPONIVEL');
    } finally { if (client) await client.end().catch(() => {}); }
  };
}
module.exports = { createDemandasHandler, parseQuery };
