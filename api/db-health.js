const { Client } = require('pg');

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  // Permitir somente requisicoes GET
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');

    return res.status(405).json({
      ok: false,
      erro: 'Metodo nao permitido'
    });
  }

  // Verificar se a conexao com o Neon esta configurada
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
    // Conectar ao Neon PostgreSQL
    await client.connect();

    // Identificar o banco e o usuario da conexao
    const resultado = await client.query(`
      SELECT
        current_database() AS banco,
        current_user AS usuario_atual,
        session_user AS usuario_conexao,
        current_setting('role') AS papel_ativo
    `);

    const identidade = resultado.rows[0];

    // Registrar informacoes somente nos logs da Vercel
    console.log('PROVIA DB Health - Identidade da conexao:', {
      banco: identidade.banco,
      usuario_atual: identidade.usuario_atual,
      usuario_conexao: identidade.usuario_conexao,
      papel_ativo: identidade.papel_ativo
    });

    // Resposta publica sem expor dados internos
    return res.status(200).json({
      ok: true,
      sistema: 'PROVIA',
      banco: 'Neon PostgreSQL',
      conexao: 'ativa'
    });

  } catch (error) {
    // Nao divulgar detalhes internos da conexao
    console.error('PROVIA DB Health: falha de conexao');

    return res.status(503).json({
      ok: false,
      sistema: 'PROVIA',
      banco: 'Neon PostgreSQL',
      conexao: 'indisponivel'
    });

  } finally {
    // Encerrar a conexao
    await client.end().catch(() => {});
  }
};
