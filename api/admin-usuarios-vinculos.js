'use strict';
const { validateRev34Environment } = require('../src/server/rev34-environment');
const { Client } = require('pg');
const { verificarToken } = require('./_auth');

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ ok: false, erro: 'Método não permitido' });
  }
  if (!validateRev34Environment().ok) return res.status(503).json({ ok: false, erro: 'Ambiente de homologação não configurado' });
  let authId;
  try { authId = await verificarToken(req); }
  catch (error) {
    const status = error.status === 401 ? 401 : 503;
    return res.status(status).json({ ok: false, erro: status === 401 ? 'Sessão inválida' : 'Autenticação indisponível' });
  }
  if (!process.env.DATABASE_URL) return res.status(503).json({ ok: false, erro: 'Banco não configurado' });
  const client = new Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000, query_timeout: 5000 });
  let tx = false;
  try {
    await client.connect();
    await client.query('BEGIN READ ONLY');
    tx = true;
    await client.query('SET LOCAL ROLE provia_api');
    await client.query("SELECT set_config('app.usuario_auth_id', $1, true)", [authId]);
    const permission = await client.query('SELECT provia.usuario_e_admin_global() AS admin_global');
    if (permission.rows[0]?.admin_global !== true) {
      await client.query('ROLLBACK'); tx = false;
      return res.status(403).json({ ok: false, erro: 'Acesso restrito ao administrador global' });
    }
    // Não elevar privilégios: acesso somente quando provia_api tiver SELECT e RLS apropriada.
    const data = await client.query(`
      SELECT u.id, u.nome, u.email, u.status,
             ui.instituicao_id, i.nome AS instituicao_nome,
             ui.perfil, ui.status AS vinculo_status
        FROM provia.usuarios AS u
        LEFT JOIN provia.usuario_instituicoes AS ui ON ui.usuario_id = u.id
        LEFT JOIN provia.instituicoes AS i ON i.id = ui.instituicao_id
       ORDER BY u.nome, i.nome, ui.perfil
       LIMIT 500
    `);
    await client.query('COMMIT'); tx = false;
    return res.status(200).json({ ok: true, admin_global: true, usuarios: data.rows, total_registros: data.rows.length });
  } catch (error) {
    if (tx) await client.query('ROLLBACK').catch(() => {});
    console.error('PROVIA Admin usuários:', error.code || error.name);
    return res.status(503).json({ ok: false, erro: 'Consulta indisponível ou permissão de leitura pendente' });
  } finally { await client.end().catch(() => {}); }
};
