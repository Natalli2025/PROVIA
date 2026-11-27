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
  } catch (error) {
    const permitidos = new Set(['NEON_AUTH_VERIFICACAO_NAO_CONFIGURADA', 'NEON_AUTH_ORIGEM_INVALIDA', 'AUTH_BRANCH_MISMATCH']);
    console.error('PROVIA Auth: configuracao invalida', {
      etapa: 'configuracao_auth',
      codigo: permitidos.has(error?.message) ? error.message : 'AUTH_CONFIG_INVALIDA'
    });
    throw Object.assign(new Error('Autenticacao nao configurada'), { status: 503 });
  }
  try {
    return (await verifier(req?.headers?.authorization)).authUserId;
  } catch (error) {
    const status = error?.status === 401 ? 401 : 503;
    throw Object.assign(new Error(
      status === 401 ? 'Token invalido ou ausente' : 'Autenticacao indisponivel'
    ), { status });
  }
}
module.exports = { verificarToken };
