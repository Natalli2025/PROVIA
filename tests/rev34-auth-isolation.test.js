'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { generateKeyPair, SignJWT } = require('jose');
const { createNeonTokenVerifier } = require('../src/server/neon-session');
const { validateRev34Environment } = require('../src/server/rev34-environment');
const { getRev34AuthUrl } = require('../src/server/rev34-profile');
const base = 'https://ep-spring-dew-b5fekedu.neonauth.c-7.us-east-2.aws.neon.tech/neondb/auth';
const env = { PROVIA_ENV: 'develop-rev34', PROVIA_NEON_BRANCH_ID: 'br-lively-cloud-b53hds9q',
  NEON_AUTH_BASE_URL: base, PROVIA_AUTH_ISSUER: base, PROVIA_AUTH_AUDIENCE: 'provia-test',
  PROVIA_AUTH_JWKS_URL: base + '/.well-known/jwks.json',
  DATABASE_URL: 'postgresql://provia_backend:p@ep-spring-dew-b5fekedu.c-7.us-east-2.aws.neon.tech/neondb?sslmode=require' };

test('homologation requires paired branch, database, role and Auth; production denied', () => {
  assert.equal(validateRev34Environment(env).ok, true);
  for (const changed of [
    { DATABASE_URL: env.DATABASE_URL.replace('ep-spring-dew-b5fekedu', 'ep-empty-resonance-b5awk4c8') },
    { DATABASE_URL: env.DATABASE_URL.replace('provia_backend:', 'provia_backend_login:') },
    { DATABASE_URL: env.DATABASE_URL + '&host=other.neon.tech' },
    { DATABASE_URL: env.DATABASE_URL.replace('sslmode=require', 'sslmode=disable') },
    { NEON_AUTH_BASE_URL: 'https://other.neonauth.neon.tech/neondb/auth' },
    { VERCEL_ENV: 'production' }
  ]) assert.equal(validateRev34Environment({ ...env, ...changed }).ok, false);
  assert.throws(() => getRev34AuthUrl({ ...env, VERCEL_ENV: 'production' }));
});

test('real Ed25519 signatures reject other issuer/audience, expired, missing expiry and forged key', async () => {
  const keys = await generateKeyPair('EdDSA');
  const other = await generateKeyPair('EdDSA');
  const verify = createNeonTokenVerifier(env, { keyset: keys.publicKey });
  const sign = (changes = {}, key = keys.privateKey) => new SignJWT({
    sub: '11111111-1111-4111-8111-111111111111', iss: base, aud: env.PROVIA_AUTH_AUDIENCE,
    exp: Math.floor(Date.now() / 1000) + 60, ...changes
  }).setProtectedHeader({ alg: 'EdDSA' }).sign(key);
  const valid = await sign();
  assert.equal((await verify('Bearer ' + valid)).authUserId, '11111111-1111-4111-8111-111111111111');
  for (const changes of [{ iss: 'https://rev33.invalid' }, { aud: 'another-app' }, { exp: 1 }, { exp: undefined }]) {
    await assert.rejects(() => sign(changes).then(token => verify('Bearer ' + token)), /NAO_AUTENTICADO/);
  }
  await assert.rejects(() => sign({}, other.privateKey).then(token => verify('Bearer ' + token)), /NAO_AUTENTICADO/);
});

test('configuration cannot fetch another JWKS or accept REV33 issuer', () => {
  for (const changed of [{ PROVIA_AUTH_ISSUER: 'https://ep-icy-resonance-b5tm0osr.neonauth.c-7.us-east-2.aws.neon.tech' },
    { PROVIA_AUTH_JWKS_URL: base + '/jwks' }, { NEON_AUTH_BASE_URL: base + '/' }]) {
    assert.throws(() => createNeonTokenVerifier({ ...env, ...changed }), /ORIGEM_INVALIDA/);
  }
});

test('alternate issuer is explicit and restricted to same homologation branch', async () => {
  const keys = await generateKeyPair('EdDSA');
  const origin = new URL(base).origin;
  const token = await new SignJWT({ sub: '11111111-1111-4111-8111-111111111111',
    iss: origin, aud: env.PROVIA_AUTH_AUDIENCE, exp: Math.floor(Date.now()/1000)+60 })
    .setProtectedHeader({ alg: 'EdDSA' }).sign(keys.privateKey);
  await assert.rejects(() => createNeonTokenVerifier(env, { keyset: keys.publicKey })('Bearer '+token));
  const verifier = createNeonTokenVerifier({ ...env, PROVIA_AUTH_ISSUER_ALT: origin }, { keyset: keys.publicKey });
  assert.equal((await verifier('Bearer '+token)).authUserId, '11111111-1111-4111-8111-111111111111');
  assert.throws(() => createNeonTokenVerifier({ ...env, PROVIA_AUTH_ISSUER_ALT: 'https://rev33.invalid' }));
});

test('API rejects missing configuration or token without accessing database', async () => {
  const keys = Object.keys(env).concat('VERCEL_ENV');
  const before = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  const response = () => ({ setHeader() {}, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } });
  try {
    for (const key of keys) delete process.env[key];
    const handler = require('../api/auth-session');
    let res = response();
    await handler({ method: 'GET', headers: {} }, res);
    assert.equal(res.code, 503);
    Object.assign(process.env, env);
    res = response();
    await handler({ method: 'GET', headers: {} }, res);
    assert.equal(res.code, 401);
    const me = require('../api/me');
    res = response();
    await me({ method: 'GET', headers: {} }, res);
    assert.equal(res.code, 401);
    process.env.VERCEL_ENV = 'production';
    res = response();
    await me({ method: 'GET', headers: {} }, res);
    assert.equal(res.code, 503);
  } finally {
    for (const key of keys) { if (before[key] === undefined) delete process.env[key]; else process.env[key] = before[key]; }
  }
});
