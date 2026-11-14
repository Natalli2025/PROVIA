'use strict';
const { jwtVerify, createRemoteJWKSet } = require('jose');
const { getRev34AuthUrl } = require('./rev34-profile');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function createNeonTokenVerifier(env = process.env, dependencies = {}) {
  const issuer = env.PROVIA_AUTH_ISSUER, audience = env.PROVIA_AUTH_AUDIENCE, jwksUrl = env.PROVIA_AUTH_JWKS_URL;
  if (typeof issuer !== 'string' || !issuer.startsWith('https://') ||
      typeof audience !== 'string' || !audience.trim() || typeof jwksUrl !== 'string')
    throw new Error('NEON_AUTH_VERIFICACAO_NAO_CONFIGURADA');
  const authUrl = getRev34AuthUrl(env);
  // Confirm actual issuer/audience with a real test login before enabling Preview.
  if (![authUrl, new URL(authUrl).origin].includes(issuer) || jwksUrl !== authUrl + '/.well-known/jwks.json')
    throw new Error('NEON_AUTH_ORIGEM_INVALIDA');
  const issuers = [issuer];
  if (env.PROVIA_AUTH_ISSUER_ALT) {
    if (![authUrl, new URL(authUrl).origin].includes(env.PROVIA_AUTH_ISSUER_ALT))
      throw new Error('NEON_AUTH_ORIGEM_INVALIDA');
    issuers.push(env.PROVIA_AUTH_ISSUER_ALT);
  }
  const verify = dependencies.jwtVerify || jwtVerify;
  const keyset = dependencies.keyset || createRemoteJWKSet(new URL(jwksUrl));
  return async function verifyBearer(header) {
    if (typeof header !== 'string' || !/^Bearer [A-Za-z0-9._~-]+$/i.test(header)) throw new Error('NAO_AUTENTICADO');
    try {
      const { payload } = await verify(header.slice(7), keyset, {
        issuer: issuers, audience, algorithms: ['EdDSA'], requiredClaims: ['sub', 'exp', 'iss', 'aud']
      });
      if (!UUID.test(payload.sub) || !Number.isFinite(payload.exp) || payload.exp * 1000 <= Date.now()) throw new Error('TOKEN_INVALIDO');
      return Object.freeze({ authUserId: payload.sub });
    } catch (error) {
      // Fixed metadata only: never log JWT, claim values, cookies or headers.
      const codes = ['ERR_JWT_CLAIM_VALIDATION_FAILED', 'ERR_JWT_EXPIRED',
        'ERR_JWS_SIGNATURE_VERIFICATION_FAILED', 'ERR_JWKS_NO_MATCHING_KEY', 'ERR_JWS_INVALID'];
      const claim = ['iss', 'aud', 'exp', 'sub', 'nbf'].includes(error.claim) ? error.claim : 'none';
      console.warn('PROVIA_JWT_REJECTED', codes.includes(error.code) ? error.code : 'INVALID_TOKEN', claim);
      throw new Error('NAO_AUTENTICADO');
    }
  };
}
module.exports = { createNeonTokenVerifier };
