
const { Client } = require('pg');
const { verificarToken } = require('./_auth');

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  // Permitir somente GET
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');

    return res.status(405).json({
      ok: false,
      erro: 'Método não permitido'
    });
  }

  // ETAPA 1 - Validar o JWT
  let authId;

  try {
    authId = await verificarToken(req);
  } catch (error) {
    const status =
      error.status === 401 || error.status === 503
        ? error.status
        : 503;

    return res.status(status).json({
      ok: false,
      erro:
        status === 401 || error.status === 503
          ? error.message
          : 'Falha na autenticação'
    });
  }

  // ETAPA 2 - Verificar configuração do Neon
  if (!process.env.DATABASE_URL) {
    return res.status(503).json({
      ok: false,
      erro: 'Banco de dados não configurado'
    });
  }

  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 5000,
    query_timeout: 5000
  });

  let transacaoAberta = false;

  try {
    await client.connect();

    // ETAPA 3 - Iniciar transação
    await client.query('BEGIN');
    transacaoAberta = true;

    // Utilizar o perfil restrito da API
    await client.query('SET LOCAL ROLE provia_api');

    // Identidade obtida do JWT validado
    await client.query(
      `SELECT set_config(
        'app.usuario_auth_id',
        $1,
        true
      )`,
      [authId]
    );

    // ETAPA 4 - Verificar ADMIN_GLOBAL
    const resultado = await client.query(
      `SELECT
        provia.usuario_e_admin_global()
        AS admin_global`
    );

    const adminGlobal =
      resultado.rows[0]?.admin_global === true;

    // Encerrar transação
    await client.query('COMMIT');
    transacaoAberta = false;

    // ETAPA 5 - Bloquear usuários não autorizados
    if (!adminGlobal) {
      return res.status(403).json({
        ok: false,
        erro: 'Acesso restrito ao administrador global'
      });
    }

    // Administrador autorizado.
    // A listagem de instituições será integrada
    // somente após a validação desta etapa.
    return res.status(503).json({
      ok: false,
      sistema: 'PROVIA',
      modulo: 'Administracao Global',
      admin_global: true,
      erro: 'Consulta de instituições em preparação'
    });

  } catch (error) {
    console.error(
      'PROVIA Admin: falha na autorização:',
      error.name
    );

    if (transacaoAberta) {
      await client.query('ROLLBACK').catch(() => {});
    }

    return res.status(503).json({
      ok: false,
      erro: 'Não foi possível verificar a autorização'
    });

  } finally {
    await client.end().catch(() => {});
  }
};
