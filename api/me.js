
const { Client } = require('pg');
const { createRemoteJWKSet, jwtVerify } = require('jose');

let jwks;
let jwksSource;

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

  // Verificar configurações obrigatórias
  if (
    !process.env.NEON_AUTH_BASE_URL ||
    !process.env.DATABASE_URL
  ) {
    return res.status(503).json({
      ok: false,
      erro: 'Serviço não configurado'
    });
  }

  // Exigir token Bearer
  const authorization = req.headers.authorization || '';
  const match = /^Bearer ([^\s]+)$/i.exec(authorization);

  if (!match) {
    return res.status(401).json({
      ok: false,
      erro: 'Token de autenticação ausente'
    });
  }

  let authId;

  // ETAPA 1 - Validar JWT do Neon Auth
  try {
    const authBase = new URL(
      process.env.NEON_AUTH_BASE_URL
    );

    if (authBase.protocol !== 'https:') {
      throw new Error('URL de autenticação inválida');
    }

    const origin = authBase.origin;

    const jwksUrl = new URL(
      authBase.pathname.replace(/\/$/, '') +
        '/.well-known/jwks.json',
      origin
    );

    if (!jwks || jwksSource !== jwksUrl.href) {
      jwks = createRemoteJWKSet(jwksUrl);
      jwksSource = jwksUrl.href;
    }

    const { payload } = await jwtVerify(
      match[1],
      jwks,
      {
        issuer: origin,
        audience: origin,
        algorithms: ['EdDSA'],
        clockTolerance: 5
      }
    );

    // Validar identidade UUID
    if (
      typeof payload.sub !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        payload.sub
      )
    ) {
      return res.status(401).json({
        ok: false,
        erro: 'Identidade inválida'
      });
    }

    authId = payload.sub;

  } catch (error) {
    console.error(
      'PROVIA Auth: falha na validação JWT:',
      error.name
    );

    return res.status(401).json({
      ok: false,
      erro: 'Token inválido ou expirado'
    });
  }

  // ETAPA 2 - Conectar ao Neon PostgreSQL
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 5000,
    query_timeout: 5000
  });

  let transacaoAberta = false;

  try {
    await client.connect();

    // Iniciar transação isolada
    await client.query('BEGIN');
    transacaoAberta = true;

    // Assumir temporariamente o papel restrito
    await client.query(
      'SET LOCAL ROLE provia_api'
    );

    // Identidade obtida exclusivamente do JWT validado
    await client.query(
      `SELECT set_config(
        'app.usuario_auth_id',
        $1,
        true
      )`,
      [authId]
    );

    // Verificar autorização do administrador global
    const resultado = await client.query(
      `SELECT
        provia.usuario_e_admin_global()
        AS admin_global`
    );

    const adminGlobal =
      resultado.rows[0]?.admin_global === true;

    // Consultar perfis acadêmicos autorizados
    const resultadoPerfis = await client.query(
      `SELECT
        instituicao_id,
        perfil
      FROM provia.meus_perfis_academicos()`
    );

    const perfisAcademicos = resultadoPerfis.rows;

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
    console.error(
      'PROVIA Me: falha na autorização:',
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
    // Encerrar conexão com o Neon
    await client.end().catch(() => {});
  }
};
