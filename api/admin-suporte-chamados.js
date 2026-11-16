'use strict';
const { Client } = require('pg');
const { verificarToken } = require('./_auth');
const { validateRev34Environment } = require('../src/server/rev34-environment');

// REV.34: consulta global de chamados, preparada para ativacao apos migracao/RLS.
// Nao habilitar escrita ou acesso por instituicao sem homologacao especifica.
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Allow', 'GET');
  const fail = (status, codigo) => res.status(status).json({ ok: false, codigo });
  if (req.method !== 'GET') return fail(405, 'METODO_NAO_PERMITIDO');
  if (!validateRev34Environment().ok || process.env.PROVIA_SUPORTE_READ_ENABLED !== 'true') {
    return fail(503, 'SUPORTE_NAO_HOMOLOGADO');
  }
  let authId;
  try { authId = await verificarToken(req); }
  catch (error) { return fail(error.status === 503 ? 503 : 401, 'NAO_AUTENTICADO'); }
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 5000, query_timeout: 5000
  });
  let tx = false;
  try {
    await client.connect();
    await client.query('BEGIN READ ONLY');
    tx = true;
    await client.query('SET LOCAL ROLE provia_api');
    await client.query("SELECT set_config('app.usuario_auth_id',$1,true)", [authId]);
    const access = await client.query('SELECT provia.usuario_e_admin_global() AS permitido');
    if (access.rows[0]?.permitido !== true) {
      await client.query('ROLLBACK'); tx = false;
      return fail(403, 'ACESSO_NEGADO');
    }
    // RLS da tabela precisa estar homologada para o papel provia_api.
    const result = await client.query(
      `SELECT id, protocolo, instituicao_id, assunto, categoria, prioridade,
              status, criado_em, atualizado_em
         FROM provia.suporte_chamados
        ORDER BY atualizado_em DESC LIMIT 100`
    );
    await client.query('COMMIT'); tx = false;
    return res.status(200).json({ ok: true, chamados: result.rows });
  } catch (error) {
    if (tx) await client.query('ROLLBACK').catch(() => {});
    return fail(503, 'CONSULTA_INDISPONIVEL');
  } finally { await client.end().catch(() => {}); }
};
