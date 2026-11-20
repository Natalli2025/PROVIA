'use strict';
const { Client } = require('pg');
const { validateRev34Environment } = require('../src/server/rev34-environment');

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Allow', 'GET');
  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, erro: 'Metodo nao permitido' });
  }

  // Falhar antes de abrir qualquer conexao fora do ambiente REV34 permitido.
  if (!validateRev34Environment().ok) {
    return res.status(503).json({
      ok: false, sistema: 'PROVIA', banco: 'Neon PostgreSQL', conexao: 'indisponivel'
    });
  }

  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 5000,
    query_timeout: 5000
  });

  try {
    await client.connect();
    await client.query('SELECT 1 AS ok');
    return res.status(200).json({
      ok: true, sistema: 'PROVIA', banco: 'Neon PostgreSQL', conexao: 'ativa'
    });
  } catch {
    console.error('PROVIA DB Health: falha de conexao');
    return res.status(503).json({
      ok: false, sistema: 'PROVIA', banco: 'Neon PostgreSQL', conexao: 'indisponivel'
    });
  } finally {
    await client.end().catch(() => {});
  }
};
