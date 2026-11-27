'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const pg = require('pg');

const auth = require('../api/_auth');

const environment = require(
  '../src/server/rev34-environment'
);

const HOMOLOG = environment.HOMOLOG_BRANCH_ID;

const AUTH = 'ec8f949c-5584-4c54-8909-92b222bd262f';

const SECRET = 'INTERNAL_TEST_DETAIL_NOT_PUBLIC';

function response() {
  return {
    statusCode: 0,
    headers: {},

    setHeader(key, value) {
      this.headers[key] = value;
    },

    status(value) {
      this.statusCode = value;
      return this;
    },

    json(value) {
      this.body = value;
      return this;
    }
  };
}

function setup(t, endpoint, options = {}) {
  const calls = [];

  const originalClient = pg.Client;
  const originalAuth = auth.verificarToken;
  const originalEnvironment =
    environment.validateRev34Environment;

  const modulePath = require.resolve(
    '../api/' + endpoint
  );

  const previousModule = require.cache[modulePath];

  t.after(() => {
    pg.Client = originalClient;
    auth.verificarToken = originalAuth;

    environment.validateRev34Environment =
      originalEnvironment;

    delete require.cache[modulePath];

    if (previousModule) {
      require.cache[modulePath] = previousModule;
    }
  });

  pg.Client = class ForbiddenClient {
    constructor() {
      calls.push('database');
      throw new Error('UNEXPECTED_DATABASE_ACCESS');
    }
  };

  environment.validateRev34Environment = () => {
    calls.push('environment');

    return options.environment ?? {
      ok: true,
      branchId: HOMOLOG
    };
  };

  auth.verificarToken = async () => {
    calls.push('auth');

    if (Object.hasOwn(options, 'failure')) {
      throw options.failure;
    }

    return AUTH;
  };

  delete require.cache[modulePath];

  const handler = require(modulePath);

  return { handler, calls };
}

async function execute(t, endpoint, options = {}) {
  const { handler, calls } = setup(
    t, endpoint, options
  );

  const res = response();

  await handler({
    method: options.method ?? 'GET',
    headers: {}
  }, res);

  return { res, calls };
}

function failure(status) {
  const error = new Error(SECRET);
  error.status = status;
  return error;
}

// GRUPOS 01 E 02 - SANITIZACAO: 16 TESTES

for (const endpoint of ['me', 'auth-session']) {
  for (const [name, error, expectedStatus] of [
    ['401', failure(401), 401],
    ['503', failure(503), 503],
    ['500', failure(500), 503],
    ['403 inesperado', failure(403), 503],
    ['status textual', failure('401'), 503],
    ['sem status', new Error(SECRET), 503],
    ['excecao nula', null, 503],
    ['excecao textual', SECRET, 503]
  ]) {
    test(`${endpoint}: sanitiza ${name}`, async t => {
      const { res, calls } = await execute(
        t, endpoint, { failure: error }
      );

      assert.equal(res.statusCode, expectedStatus);

      assert.deepEqual(res.body, {
        ok: false,
        erro: expectedStatus === 401
          ? 'Token invalido ou ausente'
          : 'Autenticacao indisponivel'
      });

      assert.equal(
        JSON.stringify(res.body).includes(SECRET),
        false
      );

      assert.equal(calls.includes('database'), false);
      assert.equal(calls.includes('auth'), true);
      assert.equal(res.headers['Cache-Control'], 'no-store');
    });
  }
}

// GRUPO 03 - ISOLAMENTO DO ME: 4 TESTES

for (const [name, configuration] of [
  ['desenvolvimento', {
    ok: true,
    branchId: 'br-wandering-rain-b555ej81'
  }],
  ['branch desconhecida', {
    ok: true,
    branchId: 'branch-nao-autorizada'
  }],
  ['branch ausente', {
    ok: true
  }],
  ['ambiente invalido', {
    ok: false,
    branchId: HOMOLOG
  }]
]) {
  test(`ME: bloqueia ${name} antes da autenticacao`, async t => {
    const { res, calls } = await execute(t, 'me', {
      environment: configuration
    });

    assert.equal(res.statusCode, 503);

    assert.deepEqual(res.body, {
      ok: false,
      erro: 'Ambiente nao homologado'
    });

    assert.deepEqual(calls, ['environment']);
  });
}

// GRUPO 04 - CONTRATOS HTTP: 4 TESTES

for (const endpoint of ['me', 'auth-session']) {
  test(`${endpoint}: POST bloqueado antes da autenticacao`, async t => {
    const { res, calls } = await execute(
      t, endpoint, { method: 'POST' }
    );

    assert.equal(res.statusCode, 405);
    assert.equal(res.headers.Allow, 'GET');
    assert.equal(res.headers['Cache-Control'], 'no-store');
    assert.deepEqual(calls, []);
  });
}

test('auth-session: preserva resposta de sucesso', async t => {
  const { res, calls } = await execute(
    t, 'auth-session'
  );

  assert.equal(res.statusCode, 200);

  assert.deepEqual(res.body, {
    ok: true,
    autenticado: true,
    usuario_auth_id: AUTH
  });

  assert.equal(res.headers['Cache-Control'], 'no-store');
  assert.deepEqual(calls, ['auth']);
});

test('ME: homologacao prossegue para autenticacao', async t => {
  const { res, calls } = await execute(t, 'me', {
    environment: {
      ok: true,
      branchId: HOMOLOG
    },
    failure: failure(401)
  });

  assert.equal(res.statusCode, 401);
  assert.deepEqual(calls, ['environment', 'auth']);
});