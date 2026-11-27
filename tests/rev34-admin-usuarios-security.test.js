'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const pg = require('pg');
const auth = require('../api/_auth');
const environment = require('../src/server/rev34-environment');
const { HOMOLOG_BRANCH_ID, REV34_BRANCH_ID } =
  require('../src/server/rev34-profile');
const { ROLE_GUARD_SQL } =
  require('../src/server/db-role-guard');

const AUTH_ID = '11111111-1111-4111-8111-111111111111';

function setup(t, options = {}) {
  const originalClient = pg.Client;
  const originalAuth = auth.verificarToken;
  const originalEnvironment = environment.validateRev34Environment;
  const originalDatabaseUrl = process.env.DATABASE_URL;
  const handlerPath = require.resolve('../api/admin-usuarios-vinculos');

  const state = {
    created: 0,
    connected: 0,
    ended: 0,
    authCalls: 0,
    queries: []
  };

  t.after(() => {
    pg.Client = originalClient;
    auth.verificarToken = originalAuth;
    environment.validateRev34Environment = originalEnvironment;

    if (originalDatabaseUrl === undefined) {
      delete process.env.DATABASE_URL;
    } else {
      process.env.DATABASE_URL = originalDatabaseUrl;
    }

    delete require.cache[handlerPath];
  });

  class MockClient {
    constructor() {
      state.created++;
    }

    async connect() {
      state.connected++;
      if (options.connectError) {
        throw new Error('INTERNAL_CONNECTION_DETAIL');
      }
    }

    async query(sql, params) {
      state.queries.push({ sql, params });

      if (sql === ROLE_GUARD_SQL) {
        if (options.guardError) {
          throw new Error('INTERNAL_ROLE_DETAIL');
        }
        return { rows: [{ seguro: options.secure !== false }] };
      }

      if (sql.includes('set_config')) {
        return { rows: [] };
      }

      if (sql.includes('usuario_e_admin_global')) {
        return {
          rows: [{ admin_global: options.admin !== false }]
        };
      }

      if (sql.includes('admin_listar_usuarios_vinculos')) {
        if (options.queryError) {
          throw new Error('INTERNAL_DATABASE_DETAIL');
        }
        return {
          rows: [{ nome: 'USUARIO TESTE', status: 'ATIVO', perfil: 'PROFESSOR' }]
        };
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
      state.ended++;
    }
  }

  pg.Client = MockClient;

  auth.verificarToken = async () => {
    state.authCalls++;

    if (options.authError !== undefined) {
      const error = new Error('INTERNAL_AUTH_DETAIL');
      error.status = options.authError;
      throw error;
    }

    return AUTH_ID;
  };

  environment.validateRev34Environment = () => ({
    ok: options.environmentOk !== false,
    branchId: options.branchId || HOMOLOG_BRANCH_ID
  });

  process.env.DATABASE_URL =
    'postgresql://mock:mock@invalid.example/test';

  delete require.cache[handlerPath];
  const handler = require(handlerPath);

  const response = {
    headers: {},
    setHeader(key, value) {
      this.headers[key] = value;
    },
    status(code) {
      this.code = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    }
  };

  return {
    state,
    response,
    async run(method = 'GET') {
      await handler({ method, headers: {} }, response);
      return response;
    }
  };
}

test('USR-01: authorized administrator uses secure read-only transaction', async t => {
  const ctx = setup(t);
  const res = await ctx.run();
  const q = ctx.state.queries;

  assert.equal(res.code, 200);
  assert.equal(res.body.ok, true);
  assert.equal(res.body.admin_global, true);
  assert.equal(res.body.total_registros, 1);
  assert.equal(res.body.usuarios[0].nome, 'USUARIO TESTE');
  assert.equal(res.headers['Cache-Control'], 'no-store');

  assert.equal(q.length, 7);
  assert.equal(q[0].sql, 'BEGIN READ ONLY');
  assert.equal(q[1].sql, 'SET LOCAL ROLE provia_api');
  assert.equal(q[2].sql, ROLE_GUARD_SQL);
  assert.match(q[3].sql, /set_config/);
  assert.deepEqual(q[3].params, [AUTH_ID]);
  assert.match(q[4].sql, /usuario_e_admin_global/);
  assert.match(q[5].sql, /admin_listar_usuarios_vinculos/);
  assert.equal(q[6].sql, 'COMMIT');
  assert.equal(ctx.state.ended, 1);
});

test('USR-02: non-admin cannot list users and memberships', async t => {
  const ctx = setup(t, { admin: false });
  const res = await ctx.run();

  assert.equal(res.code, 403);
  assert.equal(res.body.ok, false);
  assert.equal(ctx.state.queries.at(-1).sql, 'ROLLBACK');
  assert.ok(!ctx.state.queries.some(
    q => q.sql.includes('admin_listar_usuarios_vinculos')
  ));
  assert.equal(ctx.state.ended, 1);
});

test('USR-03: development branch is rejected before authentication', async t => {
  const ctx = setup(t, { branchId: REV34_BRANCH_ID });
  assert.equal((await ctx.run()).code, 503);
  assert.equal(ctx.state.authCalls, 0);
  assert.equal(ctx.state.created, 0);
});

test('USR-04: invalid environment fails closed', async t => {
  const ctx = setup(t, { environmentOk: false });
  assert.equal((await ctx.run()).code, 503);
  assert.equal(ctx.state.authCalls, 0);
  assert.equal(ctx.state.created, 0);
});

test('USR-05: invalid authentication returns controlled 401', async t => {
  const ctx = setup(t, { authError: 401 });
  const res = await ctx.run();

  assert.equal(res.code, 401);
  assert.equal(res.body.erro, 'Sessão inválida');
  assert.equal(ctx.state.created, 0);
});

test('USR-06: authentication service failure returns controlled 503', async t => {
  const ctx = setup(t, { authError: 503 });
  const res = await ctx.run();

  assert.equal(res.code, 503);
  assert.equal(res.body.erro, 'Autenticação indisponível');
  assert.equal(ctx.state.created, 0);
});

test('USR-07: unsafe role blocks identity and data access', async t => {
  const ctx = setup(t, { secure: false });
  assert.equal((await ctx.run()).code, 503);

  assert.deepEqual(ctx.state.queries.map(q => q.sql), [
    'BEGIN READ ONLY',
    'SET LOCAL ROLE provia_api',
    ROLE_GUARD_SQL,
    'ROLLBACK'
  ]);

  assert.equal(ctx.state.ended, 1);
});

test('USR-08: query failure rolls back without exposing details', async t => {
  const ctx = setup(t, { queryError: true });
  const res = await ctx.run();

  assert.equal(res.code, 503);
  assert.equal(ctx.state.queries.at(-1).sql, 'ROLLBACK');
  assert.ok(!ctx.state.queries.some(q => q.sql === 'COMMIT'));
  assert.doesNotMatch(JSON.stringify(res.body), /INTERNAL_/);
  assert.equal(ctx.state.ended, 1);
});

test('USR-09: role guard failure blocks transaction', async t => {
  const ctx = setup(t, { guardError: true });
  assert.equal((await ctx.run()).code, 503);

  assert.deepEqual(ctx.state.queries.map(q => q.sql), [
    'BEGIN READ ONLY',
    'SET LOCAL ROLE provia_api',
    ROLE_GUARD_SQL,
    'ROLLBACK'
  ]);

  assert.equal(ctx.state.ended, 1);
});

test('USR-10: connection failure closes client', async t => {
  const ctx = setup(t, { connectError: true });
  assert.equal((await ctx.run()).code, 503);
  assert.equal(ctx.state.queries.length, 0);
  assert.equal(ctx.state.ended, 1);
});

test('USR-11: POST is rejected before authentication and database', async t => {
  const ctx = setup(t);
  const res = await ctx.run('POST');

  assert.equal(res.code, 405);
  assert.equal(res.headers.Allow, 'GET');
  assert.equal(ctx.state.authCalls, 0);
  assert.equal(ctx.state.created, 0);
});

test('USR-12: unexpected authentication error is sanitized', async t => {
  const ctx = setup(t, { authError: 500 });
  const res = await ctx.run();

  assert.equal(res.code, 503);
  assert.equal(res.body.erro, 'Autenticação indisponível');
  assert.doesNotMatch(JSON.stringify(res.body), /INTERNAL_/);
  assert.equal(ctx.state.created, 0);
});