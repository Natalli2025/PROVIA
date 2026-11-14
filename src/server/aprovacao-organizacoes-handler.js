'use strict';
const { validateRev34Environment } = require('./rev34-environment');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ACTIONS = new Set(['APROVAR_GLOBAL','REJEITAR_GLOBAL','APROVAR_INSTITUICAO','REJEITAR_INSTITUICAO']);
function parseDecision(req) {
  if (Number(req.headers?.['content-length'] || 0) > 8192) throw new TypeError('body too large');
  const raw = req.body;
  if (typeof raw === 'string' && Buffer.byteLength(raw) > 8192) throw new TypeError('body too large');
  const body = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new TypeError('invalid body');
  if (Object.keys(body).some(k => !['solicitacao_id','acao','justificativa'].includes(k))) throw new TypeError('unexpected field');
  if (typeof body.solicitacao_id !== 'string' || !UUID.test(body.solicitacao_id) || !ACTIONS.has(body.acao)) throw new TypeError('invalid decision');
  if (body.justificativa !== undefined && body.justificativa !== null && typeof body.justificativa !== 'string') throw new TypeError('invalid justification');
  const justification = typeof body.justificativa === 'string' ? body.justificativa.trim() : null;
  if (justification && justification.length > 2000) throw new TypeError('justification too long');
  if (body.acao.startsWith('REJEITAR_') && !justification) throw new TypeError('justification required');
  return { id: body.solicitacao_id, action: body.acao, justification };
}
function createApprovalHandler({ verifyToken, createClient, env = process.env }) {
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Allow', 'POST');
    const send = (status, codigo) => res.status(status).json({ ok: false, codigo });
    if (req.method !== 'POST') return send(405, 'METODO_NAO_PERMITIDO');
    if (!validateRev34Environment(env).ok || env.PROVIA_ORGANIZACOES_APROVACAO_ENABLED !== 'true') return send(503, 'AMBIENTE_NAO_HOMOLOGADO');
    let authId;
    try {
      authId = await verifyToken(req);
      if (typeof authId !== 'string' || !UUID.test(authId)) throw new TypeError('invalid auth');
    } catch (e) { return send(e.status === 503 ? 503 : 401, e.status === 503 ? 'AUTH_NAO_CONFIGURADO' : 'NAO_AUTENTICADO'); }
    let decision;
    try { decision = parseDecision(req); }
    catch { return send(400, 'PARAMETROS_INVALIDOS'); }
    let client, transaction = false;
    try {
      client = createClient();
      await client.connect();
      await client.query('BEGIN'); transaction = true;
      await client.query('SET LOCAL ROLE provia_api');
      await client.query("SELECT set_config('app.usuario_auth_id', $1, true)", [authId]);
      const result = await client.query('SELECT solicitacao_id, novo_status FROM provia.rev34_decidir_solicitacao_externa($1::uuid,$2::text,$3::text)', [decision.id, decision.action, decision.justification]);
      if (!result.rows?.[0]) throw new Error('empty result');
      await client.query('COMMIT'); transaction = false;
      return res.status(200).json({ ok: true, solicitacao: result.rows[0] });
    } catch (e) {
      if (transaction) await client.query('ROLLBACK').catch(() => {});
      const codes = { '28000': [401,'NAO_AUTENTICADO'], '42501': [403,'ACESSO_NEGADO'], 'P0002': [404,'SOLICITACAO_NAO_ENCONTRADA'], '22023': [400,'PARAMETROS_INVALIDOS'] };
      const mapped = codes[e.code] || [503,'APROVACAO_INDISPONIVEL'];
      return send(...mapped);
    } finally { if (client) await client.end().catch(() => {}); }
  };
}
module.exports = { createApprovalHandler, parseDecision };
