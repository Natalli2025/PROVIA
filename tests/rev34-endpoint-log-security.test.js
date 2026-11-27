'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const pg = require('pg');
const auth = require('../api/_auth');
const environment = require('../src/server/rev34-environment');
const { HOMOLOG_BRANCH_ID } = require('../src/server/rev34-profile');
const { ROLE_GUARD_SQL } = require('../src/server/db-role-guard');

const SECRET = 'PRIVATE_SIMULATED_DETAIL_92841';
const AUTH = '11111111-1111-4111-8111-111111111111';
const FIXTURE = 'token-exclusivo-de-teste';

const endpoints = {
  CAD: 'admin-cadastrar-instituicao',
  INS: 'admin-instituicoes',
  USR: 'admin-usuarios-vinculos',
  ME: 'me',
  RLS: 'rls-health'
};

async function execute(t, endpoint, options = {}) {
  const originalClient = pg.Client;
  const originalAuth = auth.verificarToken;
  const originalEnvironment = environment.validateRev34Environment;

  const env = {
    DATABASE_URL: 'postgresql://mock:mock@invalid.example/test',
    PROVIA_ADMIN_WRITE_ENABLED: 'true',
    PROVIA_DIAGNOSTIC_TOKEN: FIXTURE
  };

  const previousEnv = {};
  const logs = [];
  const queries = [];
  let created = 0;
  let closed = 0;

  const handlerPath = require.resolve(
    '../api/' + endpoints[endpoint]
  );

  const previousModule = require.cache[handlerPath];

  const consoleMethods = ['log', 'error', 'warn', 'info'];
  const originalConsole = {};

  for (const method of consoleMethods) {
    originalConsole[method] = console[method];
  }

  for (const key of Object.keys(env)) {
    previousEnv[key] = process.env[key];
  }

  t.after(() => {
    pg.Client = originalClient;
    auth.verificarToken = originalAuth;
    environment.validateRev34Environment = originalEnvironment;

    for (const method of consoleMethods) {
      console[method] = originalConsole[method];
    }

    for (const key of Object.keys(env)) {
      if (previousEnv[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = previousEnv[key];
      }
    }

    if (previousModule) {
      require.cache[handlerPath] = previousModule;
    } else {
      delete require.cache[handlerPath];
    }
  });

  for (const method of consoleMethods) {
    console[method] = (...args) => {
      logs.push({ method, args });
    };
  }

  for (const [key, value] of Object.entries(env)) {
    process.env[key] = value;
  }

  class MockClient {
    constructor() {
      created++;
    }

    async connect() {}

    async end() {
      closed++;
    }

    async query(sql) {
      queries.push(sql);

      if (sql === ROLE_GUARD_SQL) {
        return { rows: [{ seguro: true }] };
      }

      if ([
        'BEGIN',
        'BEGIN READ ONLY',
        'SET LOCAL ROLE provia_api',
        'COMMIT',
        'ROLLBACK'
      ].includes(sql)) {
        return { rows: [] };
      }

      if (sql.includes('set_config')) {
        return { rows: [] };
      }

      if (sql.includes('usuario_e_admin_global') &&
          endpoint !== 'ME') {
        return {
          rows: [{
            autorizado: true,
            admin_global: true
          }]
        };
      }

      const targets = {
        CAD: 'admin_cadastrar_instituicao',
        INS: 'admin_listar_instituicoes',
        USR: 'admin_listar_usuarios_vinculos',
        ME: 'usuario_e_admin_global',
        RLS: 'AS instituicoes_visiveis'
      };

      if (sql.includes(targets[endpoint])) {
        if (Object.hasOwn(options, 'failure')) {
          throw options.failure;
        }

        if (endpoint === 'RLS') {
          return {
            rows: [{
              perfil_ativo: 'provia_api',
              rls_ativo: true,
              usuario_autenticado: null,
              instituicoes_visiveis: 0,
              ...options.data
            }]
          };
        }
      }

      throw new Error('UNEXPECTED_TEST_SQL');
    }
  }

  pg.Client = MockClient;

  environment.validateRev34Environment = () => ({
    ok: true,
    branchId: HOMOLOG_BRANCH_ID,
    ...options.environment
  });

  auth.verificarToken = async () => {
    if (Object.hasOwn(options, 'authFailure')) {
      throw options.authFailure;
    }

    return AUTH;
  };

  delete require.cache[handlerPath];

  const handler = require(handlerPath);

  const req = {
    method: endpoint === 'CAD' ? 'POST' : 'GET',
    headers: {
      'content-type': 'application/json',
      authorization: 'Bearer ' + FIXTURE
    },
    body: {
      nome: 'Instituicao Teste',
      sigla: 'TESTE',
      tipo: 'FACULDADE'
    }
  };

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

  await handler(req, res);

  return { res, logs, queries, created, closed };
}

function privateError(code) {
  return Object.assign(new Error(SECRET), {
    code,
    name: SECRET,
    detail: SECRET,
    stack: SECRET,
    query: SECRET
  });
}

function assertNoLeak(result) {
  const serialized = JSON.stringify(result.logs);

  assert.ok(!serialized.includes(SECRET));
  assert.ok(!serialized.includes(AUTH));
  assert.ok(!serialized.includes(FIXTURE));
  assert.ok(!serialized.includes('invalid.example'));
  assert.ok(!serialized.includes('UNEXPECTED_TEST_SQL'));
}

function assertFailure(result, endpoint, expectedCode) {
  assert.equal(result.res.code, 503);
  assert.equal(result.res.body.ok, false);
  assert.equal(result.closed, 1);
  assert.equal(result.created, 1);
  assert.ok(result.queries.includes('ROLLBACK'));
  assert.ok(!result.queries.includes('COMMIT'));

  assertNoLeak(result);

  const messages = {
    CAD: 'PROVIA cadastro',
    INS: 'PROVIA Admin:',
    USR: 'PROVIA Admin',
    ME: 'PROVIA Me: falha na autorizacao',
    RLS: 'PROVIA API-10 - Falha no teste RLS:'
  };

  const errors = result.logs.filter(
    item => item.method === 'error' &&
      String(item.args[0]).startsWith(messages[endpoint])
  );

  assert.equal(errors.length, 1);

  const args = errors[0].args;

  assert.equal(args.length, 2);

  if (endpoint === 'ME') {
    assert.deepEqual(args[1], {
      etapa: 'admin_global',
      codigo: expectedCode
    });
  } else if (endpoint === 'RLS') {
    assert.deepEqual(args[1], {
      codigo: expectedCode
    });
  } else {
    assert.equal(args[1], expectedCode);
  }

  assert.ok(!JSON.stringify(result.res.body).includes(SECRET));
}

for (const endpoint of Object.keys(endpoints)) {
  for (const [label, failure, code] of [
    ['known code', privateError('08006'), '08006'],
    ['unknown code', privateError(SECRET), 'UNCLASSIFIED'],
    ['null exception', null, 'UNCLASSIFIED']
  ]) {
    test(`LOG-${endpoint}: ${label}`, async t => {
      const result = await execute(t, endpoint, { failure });
      assertFailure(result, endpoint, code);
    });
  }
}

test('LOG-ME: environment metadata is fixed', async t => {
  const result = await execute(t, 'ME', {
    environment: { ok: false, code: SECRET }
  });

  assert.equal(result.res.code, 503);
  assert.equal(result.created, 0);
  assertNoLeak(result);

  assert.deepEqual(result.logs, [{
    method: 'error',
    args: [
      'PROVIA Me: ambiente invalido',
      {
        etapa: 'ambiente',
        codigo: 'ENVIRONMENT_REJECTED'
      }
    ]
  }]);
});

for (const status of [401, 503]) {
  test(`LOG-ME: authentication status ${status}`, async t => {
    const result = await execute(t, 'ME', {
      authFailure: Object.assign(privateError(SECRET), { status })
    });

    assert.equal(result.res.code, status);
    assert.equal(result.created, 0);
    assertNoLeak(result);

    assert.deepEqual(result.logs, [{
      method: 'error',
      args: [
        'PROVIA Me: autenticacao falhou',
        { etapa: 'token', status }
      ]
    }]);
  });
}

test('LOG-RLS: safe result logs only booleans', async t => {
  const result = await execute(t, 'RLS');

  assert.equal(result.res.code, 200);
  assert.equal(result.closed, 1);
  assert.equal(result.queries.at(-1), 'ROLLBACK');
  assertNoLeak(result);

  assert.deepEqual(result.logs, [{
    method: 'log',
    args: [
      'PROVIA API-10 - Teste RLS:',
      {
        aprovado: true,
        perfil_restrito: true,
        rls_ativo: true,
        sem_autenticacao: true,
        isolamento_confirmado: true
      }
    ]
  }]);
});

test('LOG-RLS: unsafe result hides raw diagnostic values', async t => {
  const result = await execute(t, 'RLS', {
    data: {
      perfil_ativo: SECRET,
      rls_ativo: false,
      usuario_autenticado: AUTH,
      instituicoes_visiveis: 987654
    }
  });

  assert.equal(result.res.code, 409);
  assert.equal(result.closed, 1);
  assert.equal(result.queries.at(-1), 'ROLLBACK');
  assertNoLeak(result);

  assert.ok(!JSON.stringify(result.logs).includes('987654'));

  assert.deepEqual(result.logs, [{
    method: 'log',
    args: [
      'PROVIA API-10 - Teste RLS:',
      {
        aprovado: false,
        perfil_restrito: false,
        rls_ativo: false,
        sem_autenticacao: false,
        isolamento_confirmado: false
      }
    ]
  }]);
});
