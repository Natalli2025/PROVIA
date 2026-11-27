'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createNeonTokenVerifier } = require('../src/server/neon-session');
const {
  HOMOLOG_BRANCH_ID,
  getRev34AuthUrl
} = require('../src/server/rev34-profile');

const USER = '11111111-1111-4111-8111-111111111111';
const SECRET = 'SIMULATED_PRIVATE_INTERNAL_DATA';
const HEADER = 'Bearer abc.def.sig';

const profile = {
  PROVIA_ENV: 'develop-rev34',
  PROVIA_NEON_BRANCH_ID: HOMOLOG_BRANCH_ID
};

const BASE = 'https://ep-spring-dew-b5fekedu.neonauth.c-7.us-east-2.aws.neon.tech/neondb/auth';

const env = Object.freeze({
  ...profile,
  NEON_AUTH_BASE_URL: BASE,
  PROVIA_AUTH_ISSUER: BASE,
  PROVIA_AUTH_AUDIENCE: 'provia-test',
  PROVIA_AUTH_JWKS_URL: BASE + '/.well-known/jwks.json'
});

function validPayload() {
  return {
    sub: USER,
    exp: Math.floor(Date.now() / 1000) + 3600
  };
}

function makeVerifier(jwtVerify) {
  return createNeonTokenVerifier(env, {
    keyset: {},
    jwtVerify
  });
}

function captureWarnings(t) {
  const records = [];

  t.mock.method(console, 'warn', (...args) => {
    records.push(args);
  });

  return records;
}

async function expectStatus(verifier, header, status) {
  await assert.rejects(
    () => verifier(header),
    error => {
      assert.equal(error.status, status);
      assert.equal(
        error.message,
        status === 401
          ? 'NAO_AUTENTICADO'
          : 'AUTENTICACAO_INDISPONIVEL'
      );
      assert.equal(error.message.includes(SECRET), false);
      return true;
    }
  );
}

const invalidHeaders = [
  ['undefined', undefined],
  ['null', null],
  ['numeric', 123],
  ['array', [HEADER]],
  ['object', { authorization: HEADER }],
  ['empty', ''],
  ['wrong scheme', 'Basic abc.def.sig'],
  ['missing separator', 'Bearerabc.def.sig'],
  ['double space', 'Bearer  abc.def.sig'],
  ['two segments', 'Bearer abc.def'],
  ['four segments', 'Bearer abc.def.sig.extra'],
  ['empty segment', 'Bearer abc..sig'],
  ['padding', 'Bearer abc.def.sig='],
  ['invalid character', 'Bearer abc.def.s+g'],
  ['embedded whitespace', 'Bearer abc.de f.sig'],
  ['newline', HEADER + '\n'],
  ['non ASCII', 'Bearer abc.def.\u00e9'],
  ['oversized', 'Bearer ' + 'a'.repeat(8189) + '.b.c']
];

for (const [name, header] of invalidHeaders) {
  test('JWT header rejects ' + name, async () => {
    let calls = 0;

    const verifier = makeVerifier(async () => {
      calls++;
      return { payload: validPayload() };
    });

    await expectStatus(verifier, header, 401);
    assert.equal(calls, 0);
  });
}

test('JWT accepts exact 8192 byte structural boundary', async () => {
  const token = 'a'.repeat(8188) + '.b.c';
  let calls = 0;

  assert.equal(Buffer.byteLength(token), 8192);

  const verifier = makeVerifier(async received => {
    calls++;
    assert.equal(received, token);
    return { payload: validPayload() };
  });

  assert.deepEqual(
    await verifier('Bearer ' + token),
    { authUserId: USER }
  );

  assert.equal(calls, 1);
});

test('JWT preserves verifier security options', async () => {
  assert.equal(getRev34AuthUrl(env), BASE);

  const verifier = makeVerifier(async (token, keyset, options) => {
    assert.equal(token, 'abc.def.sig');
    assert.deepEqual(options.issuer, [BASE]);
    assert.equal(options.audience, 'provia-test');
    assert.deepEqual(options.algorithms, ['EdDSA']);
    assert.deepEqual(
      options.requiredClaims,
      ['sub', 'exp', 'iss', 'aud']
    );

    return {
      payload: {
        ...validPayload(),
        admin_global: true,
        perfil: 'ADMIN_GLOBAL'
      }
    };
  });

  const result = await verifier('bEaReR abc.def.sig');

  assert.deepEqual(result, { authUserId: USER });
  assert.equal(Object.isFrozen(result), true);
});

const invalidSubjects = [
  ['undefined', undefined],
  ['null', null],
  ['number', 123],
  ['boolean', true],
  ['array', [USER]],
  ['object', { toString: () => USER }],
  ['boxed string', new String(USER)],
  ['invalid UUID', 'invalid'],
  ['invalid variant', '11111111-1111-4111-1111-111111111111']
];

for (const [name, sub] of invalidSubjects) {
  test('JWT subject rejects ' + name, async t => {
    const logs = captureWarnings(t);

    const verifier = makeVerifier(async () => ({
      payload: { ...validPayload(), sub }
    }));

    await expectStatus(verifier, HEADER, 401);

    assert.deepEqual(logs, [
      ['PROVIA_JWT_REJECTED', 'INVALID_TOKEN', 'none']
    ]);
  });
}

const invalidExpirations = [
  ['missing', undefined],
  ['null', null],
  ['string', '9999999999'],
  ['NaN', NaN],
  ['infinity', Infinity],
  ['expired', 1]
];

for (const [name, exp] of invalidExpirations) {
  test('JWT expiration rejects ' + name, async t => {
    captureWarnings(t);

    const verifier = makeVerifier(async () => ({
      payload: { ...validPayload(), exp }
    }));

    await expectStatus(verifier, HEADER, 401);
  });
}

const malformedResults = [
  ['null result', null],
  ['undefined result', undefined],
  ['missing payload', {}],
  ['null payload', { payload: null }],
  ['array payload', { payload: [] }],
  ['string payload', { payload: SECRET }]
];

for (const [name, result] of malformedResults) {
  test('JWT verifier failure: ' + name, async t => {
    const logs = captureWarnings(t);
    const verifier = makeVerifier(async () => result);

    await expectStatus(verifier, HEADER, 503);

    assert.deepEqual(logs, [
      ['PROVIA_AUTH_UNAVAILABLE', 'AUTH_INTERNAL_ERROR']
    ]);
  });
}

const credentialCodes = [
  'ERR_JWT_CLAIM_VALIDATION_FAILED',
  'ERR_JWT_EXPIRED',
  'ERR_JWT_INVALID',
  'ERR_JWS_SIGNATURE_VERIFICATION_FAILED',
  'ERR_JWKS_NO_MATCHING_KEY',
  'ERR_JWS_INVALID',
  'ERR_JOSE_ALG_NOT_ALLOWED'
];

for (const code of credentialCodes) {
  test('JWT credential classification: ' + code, async t => {
    const logs = captureWarnings(t);

    const verifier = makeVerifier(async () => {
      throw Object.assign(new Error(SECRET), {
        code,
        claim: SECRET,
        detail: SECRET,
        payload: SECRET
      });
    });

    await expectStatus(verifier, HEADER, 401);

    assert.deepEqual(logs, [
      ['PROVIA_JWT_REJECTED', code, 'none']
    ]);

    assert.equal(JSON.stringify(logs).includes(SECRET), false);
  });
}

const providerCodes = [
  'ERR_JWKS_TIMEOUT',
  'ERR_JWKS_INVALID',
  'ERR_JWK_INVALID',
  'ERR_JWKS_MULTIPLE_MATCHING_KEYS',
  'ERR_JOSE_GENERIC',
  'ERR_JOSE_NOT_SUPPORTED',
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',
  'ENOTFOUND',
  'EAI_AGAIN'
];

for (const code of providerCodes) {
  test('JWT provider classification: ' + code, async t => {
    const logs = captureWarnings(t);

    const verifier = makeVerifier(async () => {
      throw Object.assign(new Error(SECRET), {
        code,
        claim: SECRET,
        detail: SECRET
      });
    });

    await expectStatus(verifier, HEADER, 503);

    assert.deepEqual(logs, [
      ['PROVIA_AUTH_UNAVAILABLE', code]
    ]);

    assert.equal(JSON.stringify(logs).includes(SECRET), false);
  });
}

const unknownFailures = [
  ['null', null],
  ['undefined', undefined],
  ['string', SECRET],
  ['unknown code', { code: SECRET, message: SECRET }],
  ['array code', { code: ['ERR_JWT_EXPIRED'] }],
  ['object code', { code: { value: SECRET } }]
];

for (const [name, failure] of unknownFailures) {
  test('JWT unknown failure: ' + name, async t => {
    const logs = captureWarnings(t);

    const verifier = makeVerifier(async () => {
      throw failure;
    });

    await expectStatus(verifier, HEADER, 503);

    assert.deepEqual(logs, [
      ['PROVIA_AUTH_UNAVAILABLE', 'AUTH_INTERNAL_ERROR']
    ]);
  });
}

test('JWT permits only controlled claim names in logs', async t => {
  const logs = captureWarnings(t);

  const verifier = makeVerifier(async () => {
    throw Object.assign(new Error(SECRET), {
      code: 'ERR_JWT_CLAIM_VALIDATION_FAILED',
      claim: 'iss',
      payload: SECRET
    });
  });

  await expectStatus(verifier, HEADER, 401);

  assert.deepEqual(logs, [
    ['PROVIA_JWT_REJECTED',
      'ERR_JWT_CLAIM_VALIDATION_FAILED', 'iss']
  ]);
});
