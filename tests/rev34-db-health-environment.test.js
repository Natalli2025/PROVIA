'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { validateRev34Environment } = require('../src/server/rev34-environment');

function response() {
  return {
    headers: {},
    setHeader(k, v) { this.headers[k] = v; },
    status(n) { this.code = n; return this; },
    json(value) { this.body = value; return this; }
  };
}

test('db-health rejects missing or production environment before connecting', async () => {
  const handler = require('../api/db-health');
  const keys = ['PROVIA_ENV', 'PROVIA_NEON_BRANCH_ID', 'DATABASE_URL', 'NEON_AUTH_BASE_URL', 'VERCEL_ENV'];
  const previous = Object.fromEntries(keys.map(k => [k, process.env[k]]));
  try {
    for (const key of keys) delete process.env[key];
    const missing = response();
    await handler({ method: 'GET' }, missing);
    assert.equal(missing.code, 503);
    assert.equal(missing.body.ok, false);
    assert.equal(missing.headers['Cache-Control'], 'no-store');
    process.env.VERCEL_ENV = 'production';
    const production = response();
    await handler({ method: 'GET' }, production);
    assert.equal(production.code, 503);
    assert.equal(production.body.ok, false);
    const post = response();
    await handler({ method: 'POST' }, post);
    assert.equal(post.code, 405);
    assert.equal(post.headers.Allow, 'GET');
  } finally {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
});
