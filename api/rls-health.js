'use strict';

const { Client } = require('pg');
const { safeErrorCode } = require('../src/server/safe-error-code');
const {
  validateRev34Environment,
  HOMOLOG_BRANCH_ID
} = require('../src/server/rev34-environment');
const {
  assertLeastPrivilegeSession
} = require('../src/server/db-role-guard');

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');

    return res.status(405).json({
      ok: false,
      erro: 'Metodo nao permitido'
    });
  }

  // Endpoint de diagnostico interno.
  // Nao disponibilizar publicamente sem autenticacao.
  const tokenEsperado = process.env.PROVIA_DIAGNOSTIC_TOKEN;
  const autorizacao =
    typeof req.headers?.authorization === 'string'
      ? req.headers.authorization
      : '';

  if (!tokenEsperado) {
    return res.status(503).json({
      ok: false,
      erro: 'Diagnostico nao configurado'
    });
  }

  const crypto = require('crypto');

  const tokenRecebido = autorizacao.startsWith('Bearer ')
    ? autorizacao.slice(7)
    : '';

  const esperado = Buffer.from(tokenEsperado);
  const recebido = Buffer.from(tokenRecebido);

  if (
    esperado.length !== recebido.length ||
    !crypto.timingSafeEqual(esperado, recebido)
  ) {
    return res.status(401).json({
      ok: false,
      erro: 'Nao autorizado'
    });
  }

  const ambiente = validateRev34Environment();

  if (
    !ambiente.ok ||
    ambiente.branchId !== HOMOLOG_BRANCH_ID
  ) {
    return res.status(503).json({
      ok: false,
      erro: 'Ambiente nao autorizado'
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

    // Transacao somente de leitura.
    await client.query('BEGIN READ ONLY');
    transacaoAberta = true;

    // Executa o teste com as permissoes da API.
    await client.query('SET LOCAL ROLE provia_api');
    await assertLeastPrivilegeSession(client);

    const resultado = await client.query(`
      SELECT
        current_user AS perfil_ativo,
        pg_catalog.row_security_active(
          'provia.instituicoes'::regclass
        ) AS rls_ativo,
        provia.auth_usuario_id() AS usuario_autenticado,
        COUNT(*)::integer AS instituicoes_visiveis
      FROM provia.instituicoes
    `);

    // Encerra a transacao e desfaz o SET LOCAL ROLE.
    await client.query('ROLLBACK');
    transacaoAberta = false;

    const dados = resultado.rows[0];

    const aprovado =
      dados.perfil_ativo === 'provia_api' &&
      dados.rls_ativo === true &&
      dados.usuario_autenticado === null &&
      dados.instituicoes_visiveis === 0;

    console.log('PROVIA API-10 - Teste RLS:', {
      aprovado,
      perfil_restrito: dados.perfil_ativo === 'provia_api',
      rls_ativo: dados.rls_ativo === true,
      sem_autenticacao: dados.usuario_autenticado === null,
      isolamento_confirmado: dados.instituicoes_visiveis === 0
    });

    return res.status(aprovado ? 200 : 409).json({
      ok: aprovado,
      sistema: 'PROVIA',
      teste: 'RLS sem autenticacao',
      perfil_ativo: dados.perfil_ativo,
      rls_ativo: dados.rls_ativo === true,
      usuario_autenticado: dados.usuario_autenticado !== null,
      instituicoes_visiveis: dados.instituicoes_visiveis,
      resultado: aprovado ? 'PASSOU' : 'NAO PASSOU'
    });

  } catch (error) {
    console.error('PROVIA API-10 - Falha no teste RLS:', {
      codigo: safeErrorCode(error)
    });

    return res.status(503).json({
      ok: false,
      sistema: 'PROVIA',
      teste: 'RLS sem autenticacao',
      resultado: 'ERRO_NA_EXECUCAO'
    });

  } finally {
    if (transacaoAberta) {
      try {
        await client.query('ROLLBACK');
      } catch (_) {
        // A conexao sera encerrada.
      }
    }

    try {
      await client.end();
    } catch (_) {
      // Evita expor detalhes internos.
    }
  }
};
