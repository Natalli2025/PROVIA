const { Client } = require('pg');

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');

    return res.status(405).json({
      ok: false,
      erro: 'Metodo nao permitido'
    });
  }

  if (!process.env.DATABASE_URL) {
    return res.status(503).json({
      ok: false,
      sistema: 'PROVIA',
      banco: 'Neon PostgreSQL',
      conexao: 'nao configurada'
    });
  }

  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 5000,
    query_timeout: 5000
  });

  try {
    await client.connect();

    await client.query('SELECT 1');

    return res.status(200).json({
      ok: true,
      sistema: 'PROVIA',
      banco: 'Neon PostgreSQL',
      conexao: 'ativa'
    });

  } catch (error) {
    console.error('PROVIA DB Health: falha de conexao');

    return res.status(503).json({
      ok: false,
      sistema: 'PROVIA',
      banco: 'Neon PostgreSQL',
      conexao: 'indisponivel'
    });

  } finally {
    await client.end().catch(() => {});
  }
};
