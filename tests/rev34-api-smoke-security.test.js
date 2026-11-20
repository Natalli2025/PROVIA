'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

function response() {
  return {
    headers: {},
    setHeader(k, v) { this.headers[k] = v; },
    status(n) { this.code = n; return this; },
    json(body) { this.body = body; return this; }
  };
}

test('health allows GET and rejects other methods without database', async () => {
  const handler = require('../api/health');
  const ok = response();
  await handler({ method: 'GET' }, ok);
  assert.equal(ok.code, 200);
  assert.equal(ok.body.ok, true);
  assert.equal(ok.headers['Cache-Control'], 'no-store');
  assert.equal(ok.headers.Allow, 'GET');
  const invalid = response();
  await handler({ method: 'POST' }, invalid);
  assert.equal(invalid.code, 405);
  assert.equal(invalid.headers.Allow, 'GET');
});

test('me fails closed without REV34 environment before authentication or database', async () => {
  const handler = require('../api/me');
  const keys = ['PROVIA_ENV', 'PROVIA_NEON_BRANCH_ID', 'DATABASE_URL', 'NEON_AUTH_BASE_URL', 'VERCEL_ENV'];
  const old = Object.fromEntries(keys.map(k => [k, process.env[k]]));
  try {
    for (const key of keys) delete process.env[key];
    const missing = response();
    await handler({ method: 'GET', headers: {} }, missing);
    assert.equal(missing.code, 503);
    assert.equal(missing.body.ok, false);
    assert.equal(missing.headers['Cache-Control'], 'no-store');

    process.env.VERCEL_ENV = 'production';
    const production = response();
    await handler({ method: 'GET', headers: {} }, production);
    assert.equal(production.code, 503);

    const post = response();
    await handler({ method: 'POST', headers: {} }, post);
    assert.equal(post.code, 405);
    assert.equal(post.headers.Allow, 'GET');
  } finally {
    for (const key of keys) {
      if (old[key] === undefined) delete process.env[key];
      else process.env[key] = old[key];
    }
  }
});


test('health reports the actual Vercel environment without exposing secrets', async () => {
  const handler = require('../api/health');
  const original = process.env.VERCEL_ENV;
  try {
    for (const [value, expected] of [['preview', 'preview'], ['production', 'producao'], ['development', 'desenvolvimento']]) {
      process.env.VERCEL_ENV = value;
      const res = response();
      await handler({ method: 'GET' }, res);
      assert.equal(res.code, 200);
      assert.equal(res.body.ambiente, expected);
      assert.deepEqual(Object.keys(res.body).sort(), ['ambiente', 'ok', 'servico', 'sistema']);
    }
  } finally {
    if (original === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = original;
  }
});
