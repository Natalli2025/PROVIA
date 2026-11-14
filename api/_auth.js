'use strict';
const { createNeonTokenVerifier } = require('../src/server/neon-session');
let verifier, configKey;
async function verificarToken(req) {
  const keys = ['VERCEL_ENV', 'PROVIA_ENV', 'PROVIA_NEON_BRANCH_ID', 'NEON_AUTH_BASE_URL',
    'PROVIA_AUTH_ISSUER', 'PROVIA_AUTH_ISSUER_ALT', 'PROVIA_AUTH_AUDIENCE', 'PROVIA_AUTH_JWKS_URL'];
  const nextKey = JSON.stringify(keys.map(key => process.env[key]));
  try {
    if (!verifier || nextKey !== configKey) {
      verifier = createNeonTokenVerifier();
      configKey = nextKey;
    }
  } catch { throw Object.assign(new Error('Autenticacao nao configurada'), { status: 503 }); }
  try { return (await verifier(req.headers.authorization)).authUserId; }
  catch { throw Object.assign(new Error('Token invalido ou ausente'), { status: 401 }); }
}
module.exports = { verificarToken };
