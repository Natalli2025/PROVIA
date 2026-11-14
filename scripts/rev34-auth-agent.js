'use strict';
// Agente de diagnostico REV.34: somente leitura, sem credenciais em logs.
// Execucao: NEON_AUTH_BASE_URL=https://... node scripts/rev34-auth-agent.js
const assert = require('node:assert/strict');
const base = process.env.NEON_AUTH_BASE_URL;
async function main() {
  if (!base) throw new Error('NEON_AUTH_BASE_URL ausente');
  const url = new URL(base);
  assert.equal(url.protocol, 'https:', 'Auth requer HTTPS');
  assert.ok(url.hostname.endsWith('.neon.tech'), 'URL nao pertence ao Neon');
  const jwks = new URL(url.pathname.replace(/\/$/, '') + '/.well-known/jwks.json', url.origin);
  const response = await fetch(jwks, { signal: AbortSignal.timeout(12000), redirect: 'error' });
  if (!response.ok) throw new Error('JWKS HTTP ' + response.status);
  const payload = await response.json();
  if (!Array.isArray(payload.keys)) throw new Error('JWKS invalido: keys ausente');
  console.log(JSON.stringify({ status: 'OK', auth_host: url.hostname, jwks_keys: payload.keys.length }));
}
main().catch(error => { console.error('REV34_AUTH_DIAGNOSTICO:', error.message); process.exitCode = 1; });
