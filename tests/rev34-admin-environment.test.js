'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

test('admin-instituicoes fails closed before JWT and DB on missing REV34 environment', async () => {
  const handler = require('../api/admin-instituicoes');
  const keys = ['PROVIA_ENV', 'PROVIA_NEON_BRANCH_ID', 'DATABASE_URL', 'NEON_AUTH_BASE_URL', 'VERCEL_ENV'];
  const previous = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  const response = {
    headers: {},
    setHeader(key, value) { this.headers[key] = value; },
    status(code) { this.code = code; return this; },
    json(body) { this.body = body; return this; }
  };
  try {
    for (const key of keys) delete process.env[key];
    await handler({ method: 'GET', headers: {} }, response);
    assert.equal(response.code, 503);
    assert.equal(response.body.ok, false);
    assert.equal(response.headers['Cache-Control'], 'no-store');
    process.env.VERCEL_ENV = 'production';
    await handler({ method: 'GET', headers: {} }, response);
    assert.equal(response.code, 503);
  } finally {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
});
