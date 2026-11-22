'use strict';
const { Client } = require('pg');
const { verificarToken } = require('./_auth');
const { validateRev34Environment } = require('../src/server/rev34-environment');
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ ok: false, erro: 'Metodo nao permitido' });
  }
  const ambiente = validateRev34Environment();
  if (!ambiente.ok) {
    console.error('PROVIA Me: ambiente invalido', { etapa: 'ambiente', codigo: ambiente.code });
    return res.status(503).json({ ok: false, erro: 'Ambiente nao homologado' });
  }
  let authId;
  try { authId = await verificarToken(req); }
  catch (error) {
    console.error('PROVIA Me: autenticacao falhou', { etapa: 'token', status: error.status || 503 });
    return res.status(error.status || 503).json({ ok: false, erro: error.message });
  }
  // ETAPA 2 - Conectar ao Neon PostgreSQL
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 5000,
    query_timeout: 5000
  });

  let transacaoAberta = false;
  let etapa = 'conexao';

  try {
    await client.connect();
    etapa = 'transacao';

    // Iniciar transação isolada
    await client.query('BEGIN');
    transacaoAberta = true;

    // Assumir temporariamente o papel restrito
    etapa = 'papel_restrito';
    await client.query(
      'SET LOCAL ROLE provia_api'
    );

    // Identidade obtida exclusivamente do JWT validado
    etapa = 'identidade';
    await client.query(
      `SELECT set_config(
        'app.usuario_auth_id',
        $1,
        true
      )`,
      [authId]
    );

    // Verificar autorização do administrador global
    etapa = 'admin_global';
    const resultado = await client.query(
      `SELECT
        provia.usuario_e_admin_global()
        AS admin_global`
    );

    const adminGlobal =
      resultado.rows[0]?.admin_global === true;

    // Consultar perfis acadêmicos autorizados
    etapa = 'perfis_academicos';
    const resultadoPerfis = await client.query(
      `SELECT
        instituicao_id,
        perfil
      FROM provia.meus_perfis_academicos()`
    );

    const perfisAcademicos = resultadoPerfis.rows;

    etapa = 'commit';
    await client.query('COMMIT');
    transacaoAberta = false;

    // Retornar autorização
    return res.status(200).json({
      ok: true,
      autenticado: true,
      admin_global: adminGlobal,
      perfis_academicos: perfisAcademicos
    });

  } catch (error) {
    console.error('PROVIA Me: falha na autorizacao', {
      etapa,
      codigo: typeof error.code === 'string' ? error.code : 'UNCLASSIFIED',
      tipo: error.name || 'Error',
      // Nunca registrar JWT, identificadores de usuario, SQL ou credenciais.
    });

    if (transacaoAberta) {
      await client.query('ROLLBACK').catch(() => {});
    }

    return res.status(503).json({
      ok: false,
      erro: 'Não foi possível verificar a autorização'
    });

  } finally {
    // Encerrar conexão com o Neon
    await client.end().catch(() => {});
  }
};
