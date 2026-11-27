const { validateRev34Environment } = require('../src/server/rev34-environment');
const { HOMOLOG_BRANCH_ID } = require('../src/server/rev34-profile');

const { Client } = require('pg');
const { safeErrorCode } = require('../src/server/safe-error-code');
const { assertLeastPrivilegeSession } = require('../src/server/db-role-guard');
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

  // Bloquear ambientes fora da branch Neon homologada antes de qualquer acesso ao banco.
  const ambiente = validateRev34Environment();
  if (!ambiente.ok || ambiente.branchId !== HOMOLOG_BRANCH_ID) {
    return res.status(503).json({ ok: false, erro: 'Ambiente de homologacao nao configurado' });
  }

  // ETAPA 1 - Validar o JWT
  let authId;

  try {
    authId = await verificarToken(req);
  } catch (error) {
    const status =
      error?.status === 401 || error?.status === 503
        ? error.status
        : 503;

    return res.status(status).json({
      ok: false,
      erro: status === 401
          ? 'Nao autenticado'
          : 'Falha na autenticacao'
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
    await client.query('BEGIN READ ONLY');
    transacaoAberta = true;

    // Utilizar o perfil restrito da API
    await client.query('SET LOCAL ROLE provia_api');

    await assertLeastPrivilegeSession(client);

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



    // ETAPA 5 - Bloquear usuários não autorizados
    if (!adminGlobal) {
  await client.query('ROLLBACK');
  transacaoAberta = false;

  return res.status(403).json({
    ok: false,
    erro: 'Acesso restrito ao administrador global'
  });
}

    // ETAPA 6 - Consultar instituições no Neon
const resultadoInstituicoes = await client.query(
  `SELECT *
   FROM provia.admin_listar_instituicoes()`
);

// Encerrar a transação após a consulta
await client.query('COMMIT');
transacaoAberta = false;

// ETAPA 7 - Retornar instituições
return res.status(200).json({
  ok: true,
  sistema: 'PROVIA',
  modulo: 'Administracao Global',
  admin_global: true,
  total: resultadoInstituicoes.rows.length,
  instituicoes: resultadoInstituicoes.rows
});

  } catch (error) {
    console.error(
      'PROVIA Admin: falha na autorização:',
      safeErrorCode(error)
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
