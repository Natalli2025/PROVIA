'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const pg = require('pg');
const auth = require('../api/_auth');
const environment = require('../src/server/rev34-environment');
const { ROLE_GUARD_SQL } = require('../src/server/db-role-guard');

const AUTH_ID = '11111111-1111-4111-8111-111111111111';
const INST_ID = '22222222-2222-4222-8222-222222222222';

function setup(t, options = {}) {
  const calls = [];
  const originalClient = pg.Client;
  const originalAuth = auth.verificarToken;
  const originalEnvironment = environment.validateRev34Environment;
  const handlerPath = require.resolve('../api/me');

  let created = 0;
  let closed = 0;

  class MockClient {
    constructor() {
      created++;
    }

    async connect() {
      if (options.connectError) {
        throw new Error('SIMULATED_CONNECTION_ERROR');
      }
    }

    async query(sql, params) {
      calls.push({ sql, params });

      if (sql === ROLE_GUARD_SQL) {
        if (options.guardError) {
          throw new Error('SIMULATED_GUARD_ERROR');
        }

        return {
          rows: [{ seguro: options.secure !== false }]
        };
      }

      if (sql.includes('set_config')) {
        return { rows: [] };
      }

      if (sql.includes('usuario_e_admin_global')) {
        if (options.queryError) {
          throw new Error('SIMULATED_QUERY_ERROR');
        }

        return {
          rows: [{ admin_global: options.admin === true }]
        };
      }

      if (sql.includes('meus_perfis_academicos')) {
        return { rows: options.profiles || [] };
      }

      if ([
        'BEGIN READ ONLY',
        'SET LOCAL ROLE provia_api',
        'COMMIT',
        'ROLLBACK'
      ].includes(sql)) {
        return { rows: [] };
      }

      throw new Error('UNEXPECTED_SQL');
    }

    async end() {
      closed++;
    }
  }

  t.after(() => {
    pg.Client = originalClient;
    auth.verificarToken = originalAuth;
    environment.validateRev34Environment = originalEnvironment;
    delete require.cache[handlerPath];
  });

  pg.Client = MockClient;

  auth.verificarToken = async () => {
    if (options.authError) {
      throw Object.assign(
        new Error('Token invalido ou ausente'),
        { status: 401 }
      );
    }

    return AUTH_ID;
  };

  environment.validateRev34Environment = () => ({
    ok: options.environmentOk !== false,
    branchId: 'br-lively-cloud-b53hds9q'
  });

  delete require.cache[handlerPath];

  const handler = require(handlerPath);

  const res = {
    headers: {},
    setHeader(k, v) {
      this.headers[k] = v;
    },
    status(n) {
      this.code = n;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    }
  };

  return {
    calls,
    res,
    run: (method = 'GET') => handler(
      { method, headers: {} },
      res
    ),
    created: () => created,
    closed: () => closed
  };
}

test('ME: transacao segura preserva administrador global', async t => {
  const s = setup(t, { admin: true });

  await s.run();

  assert.equal(s.res.code, 200);
  assert.equal(s.res.body.admin_global, true);
  assert.equal(s.res.body.autenticado, true);
  assert.equal(s.res.headers['Cache-Control'], 'no-store');

  assert.equal(s.calls.length, 7);
  assert.equal(s.calls[0].sql, 'BEGIN READ ONLY');
  assert.equal(s.calls[1].sql, 'SET LOCAL ROLE provia_api');
  assert.equal(s.calls[2].sql, ROLE_GUARD_SQL);
  assert.match(s.calls[3].sql, /set_config/);
  assert.deepEqual(s.calls[3].params, [AUTH_ID]);
  assert.match(s.calls[4].sql, /usuario_e_admin_global/);
  assert.match(s.calls[5].sql, /meus_perfis_academicos/);
  assert.equal(s.calls[6].sql, 'COMMIT');

  assert.equal(s.created(), 1);
  assert.equal(s.closed(), 1);
});

test('ME: preserva perfis academicos autorizados', async t => {
  const profiles = [
    { instituicao_id: INST_ID, perfil: 'PROFESSOR' },
    { instituicao_id: INST_ID, perfil: 'COORDENADOR' }
  ];

  const s = setup(t, { profiles });

  await s.run();

  assert.equal(s.res.code, 200);
  assert.equal(s.res.body.admin_global, false);
  assert.deepEqual(s.res.body.perfis_academicos, profiles);
  assert.equal(s.closed(), 1);
});

test('ME: usuario sem vinculo nao recebe privilegios', async t => {
  const s = setup(t);

  await s.run();

  assert.equal(s.res.code, 200);
  assert.equal(s.res.body.admin_global, false);
  assert.deepEqual(s.res.body.perfis_academicos, []);
});

test('ME: sessao privilegiada bloqueia identidade e consultas', async t => {
  const s = setup(t, { secure: false });

  await s.run();

  assert.equal(s.res.code, 503);
  assert.equal(s.res.body.ok, false);

  assert.deepEqual(s.calls.map(c => c.sql), [
    'BEGIN READ ONLY',
    'SET LOCAL ROLE provia_api',
    ROLE_GUARD_SQL,
    'ROLLBACK'
  ]);

  assert.equal(s.closed(), 1);
});

test('ME: falha SQL no role guard reverte transacao', async t => {
  const s = setup(t, { guardError: true });

  await s.run();

  assert.equal(s.res.code, 503);

  assert.deepEqual(s.calls.map(c => c.sql), [
    'BEGIN READ ONLY',
    'SET LOCAL ROLE provia_api',
    ROLE_GUARD_SQL,
    'ROLLBACK'
  ]);

  assert.equal(s.closed(), 1);
});

test('ME: falha na consulta impede commit e protege detalhes', async t => {
  const s = setup(t, { queryError: true });

  await s.run();

  assert.equal(s.res.code, 503);
  assert.equal(s.calls.at(-1).sql, 'ROLLBACK');
  assert.equal(s.calls.some(c => c.sql === 'COMMIT'), false);
  assert.equal(s.calls.some(c => c.sql.includes('meus_perfis_academicos')), false);
  assert.equal(JSON.stringify(s.res.body).includes('SIMULATED_QUERY_ERROR'), false);
  assert.equal(s.closed(), 1);
});

test('ME: falha de conexao encerra cliente sem executar SQL', async t => {
  const s = setup(t, { connectError: true });

  await s.run();

  assert.equal(s.res.code, 503);
  assert.equal(s.calls.length, 0);
  assert.equal(s.closed(), 1);
});

test('ME: token recusado impede criacao de conexao', async t => {
  const s = setup(t, { authError: true });

  await s.run();

  assert.equal(s.res.code, 401);
  assert.equal(s.created(), 0);
  assert.equal(s.calls.length, 0);
});

test('ME: ambiente recusado impede criacao de conexao', async t => {
  const s = setup(t, { environmentOk: false });

  await s.run();

  assert.equal(s.res.code, 503);
  assert.equal(s.created(), 0);
  assert.equal(s.calls.length, 0);
});

test('ME: metodo POST recusado sem conexao', async t => {
  const s = setup(t);

  await s.run('POST');

  assert.equal(s.res.code, 405);
  assert.equal(s.res.headers.Allow, 'GET');
  assert.equal(s.created(), 0);
  assert.equal(s.calls.length, 0);
});