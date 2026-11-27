'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const path = require('node:path');
const fs = require('node:fs');

const {
  HOMOLOG_BRANCH_ID,
  REV34_BRANCH_ID
} = require('../src/server/rev34-profile');

const {
  ROLE_GUARD_SQL
} = require('../src/server/db-role-guard');

const AUTH = '11111111-1111-4111-8111-111111111111';
const ID = '22222222-2222-4222-8222-222222222222';

const BODY = {
  nome: 'Instituicao Teste',
  sigla: 'TESTE',
  cnpj: '11.222.333/0001-81',
  tipo: 'FACULDADE'
};

function setup(options = {}) {
  const filename = path.resolve(
    __dirname,
    '../api/admin-cadastrar-instituicao.js'
  );

  const state = {
    created: 0,
    connected: 0,
    ended: 0,
    authCalls: 0,
    queries: []
  };

  const env = {
    DATABASE_URL: 'postgresql://mock:mock@invalid.example/test',
    PROVIA_ADMIN_WRITE_ENABLED: 'true',
    ...options.env
  };

  class FakeClient {
    constructor() {
      state.created++;
      if (options.constructorError)
        throw new Error('INTERNAL_CONSTRUCTOR_DETAIL');
    }

    async connect() {
      state.connected++;
      if (options.connectionError)
        throw new Error('INTERNAL_CONNECTION_DETAIL');
    }

    async end() {
      state.ended++;
    }

    async query(sql, params) {
      state.queries.push({ sql, params });

      if (sql === ROLE_GUARD_SQL) {
        if (options.guardError)
          throw new Error('INTERNAL_GUARD_DETAIL');

        return {
          rows: [{ seguro: options.secure !== false }]
        };
      }

      if (sql.includes('set_config'))
        return { rows: [] };

      if (sql.includes('usuario_e_admin_global'))
        return {
          rows: [{ autorizado: options.admin !== false }]
        };

      if (sql.includes('admin_cadastrar_instituicao')) {
        if (options.insertError)
          throw Object.assign(
            new Error('INTERNAL_INSERT_DETAIL'),
            { code: options.insertError }
          );

        return {
          rows: options.rows ?? [{ id: ID }]
        };
      }

      if (['BEGIN', 'SET LOCAL ROLE provia_api',
           'COMMIT', 'ROLLBACK'].includes(sql))
        return { rows: [] };

      throw new Error('UNEXPECTED_SQL');
    }
  }

  const stubs = {
    pg: { Client: FakeClient },

    '../src/server/rev34-environment': {
      validateRev34Environment: () => ({
        ok: options.environmentOk !== false,
        branchId: options.branchId ?? HOMOLOG_BRANCH_ID
      })
    },

    './_auth': {
      verificarToken: async () => {
        state.authCalls++;

        if (options.authError)
          throw Object.assign(
            new Error('INTERNAL_AUTH_DETAIL'),
            { status: options.authError }
          );

        return AUTH;
      }
    }
  };

  const mod = new Module(filename, module);
  mod.filename = filename;
  mod.paths = Module._nodeModulePaths(path.dirname(filename));

  const originalLoad = Module._load;

  Module._load = function(request, parent, isMain) {
    if (Object.hasOwn(stubs, request))
      return stubs[request];

    return originalLoad.call(this, request, parent, isMain);
  };

  try {
    const source = fs.readFileSync(filename, 'utf8')
      .replace(/\bprocess\.env\b/g, '__testEnv')
      .replace(
        "'use strict';",
        "'use strict'; const __testEnv = " +
        JSON.stringify(env) + ";"
      );

    mod._compile(source, filename);
  } finally {
    Module._load = originalLoad;
  }

  async function run(overrides = {}) {
    const res = {
      headers: {},
      setHeader(k, v) { this.headers[k] = v; },
      status(n) { this.code = n; return this; },
      json(v) { this.body = v; return this; }
    };

    await mod.exports({
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: { ...BODY },
      ...overrides
    }, res);

    return res;
  }

  return { state, run };
}

function noDatabase(ctx) {
  assert.equal(ctx.state.created, 0);
  assert.equal(ctx.state.connected, 0);
  assert.equal(ctx.state.queries.length, 0);
}

function rolledBack(ctx) {
  const sql = ctx.state.queries.map(q => q.sql);

  assert.ok(sql.includes('ROLLBACK'));
  assert.ok(!sql.includes('COMMIT'));
  assert.equal(ctx.state.ended, 1);
}

function sanitized(res) {
  assert.doesNotMatch(
    JSON.stringify(res.body),
    /INTERNAL_|PROVIA_INVALID_INSERT_RESULT|UNEXPECTED_SQL/
  );
}

for (const [label, value] of [
  ['missing', undefined],
  ['false', 'false'],
  ['uppercase', 'TRUE'],
  ['numeric', '1'],
  ['empty', '']
]) {
  test(`CAD: write flag ${label} fails closed`, async () => {
    const ctx = setup({
      env: { PROVIA_ADMIN_WRITE_ENABLED: value }
    });

    const res = await ctx.run();

    assert.equal(res.code, 503);
    assert.equal(ctx.state.authCalls, 0);
    noDatabase(ctx);
  });
}

test('CAD: development branch rejected', async () => {
  const ctx = setup({ branchId: REV34_BRANCH_ID });
  const res = await ctx.run();

  assert.equal(res.code, 503);
  assert.equal(ctx.state.authCalls, 0);
  noDatabase(ctx);
});

test('CAD: invalid environment rejected', async () => {
  const ctx = setup({ environmentOk: false });
  assert.equal((await ctx.run()).code, 503);
  assert.equal(ctx.state.authCalls, 0);
  noDatabase(ctx);
});

for (const status of [401, 503, 500]) {
  test(`CAD: auth error ${status} sanitized`, async () => {
    const ctx = setup({ authError: status });
    const res = await ctx.run();

    assert.equal(res.code, status === 401 ? 401 : 503);
    sanitized(res);
    noDatabase(ctx);
  });
}

test('CAD: declared payload exceeds 32 KiB', async () => {
  const ctx = setup();
  const res = await ctx.run({
    headers: {
      'content-type': 'application/json',
      'content-length': '32769'
    }
  });

  assert.equal(res.code, 413);
  noDatabase(ctx);
});

test('CAD: effective JSON exceeds 32 KiB', async () => {
  const ctx = setup();
  const res = await ctx.run({
    body: { ...BODY, nome: 'a'.repeat(32769) }
  });

  assert.equal(res.code, 413);
  noDatabase(ctx);
});

test('CAD: invalid content length rejected', async () => {
  const ctx = setup();
  const res = await ctx.run({
    headers: {
      'content-type': 'application/json',
      'content-length': '-1'
    }
  });

  assert.equal(res.code, 400);
  noDatabase(ctx);
});

for (const [label, headers] of [
  ['missing', {}],
  ['invalid', { 'content-type': 'text/plain' }]
]) {
  test(`CAD: content type ${label} rejected`, async () => {
    const ctx = setup();
    assert.equal((await ctx.run({ headers })).code, 415);
    noDatabase(ctx);
  });
}

for (const [label, body] of [
  ['unknown field', { ...BODY, admin_global: true }],
  ['numeric CNPJ', { ...BODY, cnpj: 123 }],
  ['null CNPJ', { ...BODY, cnpj: null }],
  ['invalid type', { ...BODY, tipo: 123 }],
  ['invalid category', { ...BODY, tipo: 'INVALIDO' }],
  ['missing name', { sigla: 'TESTE' }],
  ['array body', []],
  ['null body', null]
]) {
  test(`CAD: ${label} rejected`, async () => {
    const ctx = setup();
    assert.equal((await ctx.run({ body })).code, 400);
    noDatabase(ctx);
  });
}

for (const [label, options] of [
  ['unsafe role', { secure: false }],
  ['guard SQL failure', { guardError: true }]
]) {
  test(`CAD: ${label} blocks identity and insert`, async () => {
    const ctx = setup(options);
    const res = await ctx.run();

    assert.equal(res.code, 503);
    assert.deepEqual(
      ctx.state.queries.map(q => q.sql),
      ['BEGIN', 'SET LOCAL ROLE provia_api',
       ROLE_GUARD_SQL, 'ROLLBACK']
    );

    sanitized(res);
    rolledBack(ctx);
  });
}

for (const [label, rows] of [
  ['empty result', []],
  ['missing UUID', [{}]],
  ['invalid UUID', [{ id: 'invalid' }]],
  ['multiple results', [{ id: ID }, { id: ID }]]
]) {
  test(`CAD: ${label} prevents commit`, async () => {
    const ctx = setup({ rows });
    const res = await ctx.run();

    assert.equal(res.code, 503);
    sanitized(res);
    rolledBack(ctx);
  });
}

test('CAD: constructor failure is controlled', async () => {
  const ctx = setup({ constructorError: true });
  const res = await ctx.run();

  assert.equal(res.code, 503);
  assert.equal(ctx.state.connected, 0);
  assert.equal(ctx.state.queries.length, 0);
  sanitized(res);
});

test('CAD: connection failure closes client', async () => {
  const ctx = setup({ connectionError: true });
  const res = await ctx.run();

  assert.equal(res.code, 503);
  assert.equal(ctx.state.ended, 1);
  assert.equal(ctx.state.queries.length, 0);
  sanitized(res);
});

test('CAD: non-admin cannot insert', async () => {
  const ctx = setup({ admin: false });
  assert.equal((await ctx.run()).code, 403);

  assert.ok(!ctx.state.queries.some(
    q => q.sql.includes('admin_cadastrar_instituicao')
  ));

  rolledBack(ctx);
});

test('CAD: SQL failure hides internal details', async () => {
  const ctx = setup({ insertError: '08006' });
  const res = await ctx.run();

  assert.equal(res.code, 503);
  sanitized(res);
  rolledBack(ctx);
});

test('CAD: authorized insert uses exact secure sequence', async () => {
  const ctx = setup();
  const res = await ctx.run();

  assert.equal(res.code, 201);
  assert.equal(res.body.ok, true);
  assert.equal(res.body.instituicao.id, ID);
  assert.equal(res.headers['Cache-Control'], 'no-store');

  assert.deepEqual(
    ctx.state.queries.map(q => q.sql),
    [
      'BEGIN',
      'SET LOCAL ROLE provia_api',
      ROLE_GUARD_SQL,
      "SELECT set_config('app.usuario_auth_id',$1,true)",
      'SELECT provia.usuario_e_admin_global() AS autorizado',
      'SELECT * FROM provia.admin_cadastrar_instituicao($1,$2,$3,$4)',
      'COMMIT'
    ]
  );

  assert.deepEqual(ctx.state.queries[3].params, [AUTH]);
  assert.deepEqual(
    ctx.state.queries[5].params,
    Object.values(BODY)
  );

  assert.equal(ctx.state.ended, 1);
});