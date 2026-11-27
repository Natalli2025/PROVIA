'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const session = require('../src/server/neon-session');
const adapterPath = require.resolve('../api/_auth');

const USER = '11111111-1111-4111-8111-111111111111';
const SECRET = 'SIMULATED_PRIVATE_INTERNAL_DATA';
const HEADER = 'Bearer abc.def.sig';

function setup(t, options = {}) {
  const originalFactory = session.createNeonTokenVerifier;
  const originalCache = require.cache[adapterPath];

  const envKeys = [
    'VERCEL_ENV',
    'PROVIA_ENV',
    'PROVIA_NEON_BRANCH_ID',
    'NEON_AUTH_BASE_URL',
    'PROVIA_AUTH_ISSUER',
    'PROVIA_AUTH_ISSUER_ALT',
    'PROVIA_AUTH_AUDIENCE',
    'PROVIA_AUTH_JWKS_URL'
  ];

  const originalEnv = Object.fromEntries(
    envKeys.map(key => [key, process.env[key]])
  );

  const state = {
    factories: 0,
    headers: [],
    logs: []
  };

  t.after(() => {
    session.createNeonTokenVerifier = originalFactory;

    delete require.cache[adapterPath];

    if (originalCache) {
      require.cache[adapterPath] = originalCache;
    }

    for (const key of envKeys) {
      if (originalEnv[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = originalEnv[key];
      }
    }
  });

  t.mock.method(console, 'error', (...args) => {
    state.logs.push(args);
  });

  session.createNeonTokenVerifier = () => {
    state.factories++;

    if (Object.hasOwn(options, 'configFailure')) {
      throw options.configFailure;
    }

    return async header => {
      state.headers.push(header);

      if (Object.hasOwn(options, 'failure')) {
        throw options.failure;
      }

      return { authUserId: USER };
    };
  };

  delete require.cache[adapterPath];

  const { verificarToken } = require('../api/_auth');

  return { verificarToken, state };
}

async function expectFailure(fn, status, message) {
  await assert.rejects(fn, error => {
    assert.equal(error.status, status);
    assert.equal(error.message, message);
    assert.equal(error.message.includes(SECRET), false);
    return true;
  });
}

const failures = [
  ['401', { status: 401, message: SECRET }, 401],
  ['503', { status: 503, message: SECRET }, 503],
  ['500', { status: 500, message: SECRET }, 503],
  ['403', { status: 403, message: SECRET }, 503],
  ['text status', { status: '401', message: SECRET }, 503],
  ['missing status', new Error(SECRET), 503],
  ['null', null, 503],
  ['undefined', undefined, 503],
  ['string', SECRET, 503]
];

for (const [name, failure, status] of failures) {
  test('Auth adapter normalizes ' + name, async t => {
    const { verificarToken, state } = setup(t, { failure });

    await expectFailure(
      () => verificarToken({
        headers: { authorization: HEADER }
      }),
      status,
      status === 401
        ? 'Token invalido ou ausente'
        : 'Autenticacao indisponivel'
    );

    assert.deepEqual(state.headers, [HEADER]);
    assert.equal(state.factories, 1);
    assert.equal(
      JSON.stringify(state.logs).includes(SECRET),
      false
    );
  });
}

const configFailures = [
  [
    'missing configuration',
    new Error('NEON_AUTH_VERIFICACAO_NAO_CONFIGURADA'),
    'NEON_AUTH_VERIFICACAO_NAO_CONFIGURADA'
  ],
  [
    'invalid origin',
    new Error('NEON_AUTH_ORIGEM_INVALIDA'),
    'NEON_AUTH_ORIGEM_INVALIDA'
  ],
  [
    'unknown internal message',
    new Error(SECRET),
    'AUTH_CONFIG_INVALIDA'
  ],
  [
    'null exception',
    null,
    'AUTH_CONFIG_INVALIDA'
  ],
  [
    'string exception',
    SECRET,
    'AUTH_CONFIG_INVALIDA'
  ]
];

for (const [name, configFailure, code] of configFailures) {
  test('Auth adapter config failure: ' + name, async t => {
    const { verificarToken, state } = setup(t, {
      configFailure
    });

    await expectFailure(
      () => verificarToken({
        headers: { authorization: HEADER }
      }),
      503,
      'Autenticacao nao configurada'
    );

    assert.equal(state.headers.length, 0);

    assert.deepEqual(state.logs, [[
      'PROVIA Auth: configuracao invalida',
      {
        etapa: 'configuracao_auth',
        codigo: code
      }
    ]]);

    assert.equal(
      JSON.stringify(state.logs).includes(SECRET),
      false
    );
  });
}

test('Auth adapter returns verified identity only', async t => {
  const { verificarToken, state } = setup(t);

  const result = await verificarToken({
    headers: {
      authorization: HEADER,
      'x-user-id': SECRET
    },
    body: {
      usuario_auth_id: SECRET
    }
  });

  assert.equal(result, USER);
  assert.deepEqual(state.headers, [HEADER]);
});

test('Auth adapter reuses verifier for unchanged config', async t => {
  const { verificarToken, state } = setup(t);

  const req = {
    headers: { authorization: HEADER }
  };

  await verificarToken(req);
  await verificarToken(req);
  await verificarToken(req);

  assert.equal(state.factories, 1);
  assert.equal(state.headers.length, 3);
});

test('Auth adapter rebuilds verifier after config change', async t => {
  const { verificarToken, state } = setup(t);

  const req = {
    headers: { authorization: HEADER }
  };

  process.env.PROVIA_AUTH_AUDIENCE = 'synthetic-audience-a';

  await verificarToken(req);

  process.env.PROVIA_AUTH_AUDIENCE = 'synthetic-audience-b';

  await verificarToken(req);
  await verificarToken(req);

  assert.equal(state.factories, 2);
  assert.equal(state.headers.length, 3);
});

test('Auth adapter retries failed initialization', async t => {
  const { verificarToken, state } = setup(t, {
    configFailure: new Error(SECRET)
  });

  const req = {
    headers: { authorization: HEADER }
  };

  for (let i = 0; i < 2; i++) {
    await expectFailure(
      () => verificarToken(req),
      503,
      'Autenticacao nao configurada'
    );
  }

  assert.equal(state.factories, 2);
  assert.equal(state.headers.length, 0);
});

test('Auth adapter forwards absent header to verifier', async t => {
  const { verificarToken, state } = setup(t, {
    failure: { status: 401 }
  });

  await expectFailure(
    () => verificarToken(undefined),
    401,
    'Token invalido ou ausente'
  );

  assert.deepEqual(state.headers, [undefined]);
});
