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
    const maxTokenBytes = 8192;

    if (typeof header !== 'string' ||
        header.length > maxTokenBytes + 7 ||
        !/^Bearer /i.test(header)) {
      throw Object.assign(new Error('NAO_AUTENTICADO'), { status: 401 });
    }

    const token = header.slice(7);

    if (Buffer.byteLength(token, 'utf8') > maxTokenBytes ||
        !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token) ||
        /\s/.test(token)) {
      throw Object.assign(new Error('NAO_AUTENTICADO'), { status: 401 });
    }
    try {
      const { payload } = await verify(token, keyset, {
        issuer: issuers, audience, algorithms: ['EdDSA'], requiredClaims: ['sub', 'exp', 'iss', 'aud']
      });
      if (!payload ||
          typeof payload !== 'object' ||
          Array.isArray(payload)) {
        throw new Error('AUTH_INVALID_VERIFIER_RESULT');
      }

      if (typeof payload.sub !== 'string' ||
          !UUID.test(payload.sub) ||
          !Number.isFinite(payload.exp) ||
          payload.exp <= Date.now() / 1000) {
        throw new Error('TOKEN_INVALIDO');
      }
      return Object.freeze({ authUserId: payload.sub });
    } catch (error) {
      // Fixed metadata only: never log JWT, claim values, cookies or headers.
      const credentialCodes = [
        'ERR_JWT_CLAIM_VALIDATION_FAILED',
        'ERR_JWT_EXPIRED',
        'ERR_JWT_INVALID',
        'ERR_JWS_SIGNATURE_VERIFICATION_FAILED',
        'ERR_JWKS_NO_MATCHING_KEY',
        'ERR_JWS_INVALID',
        'ERR_JOSE_ALG_NOT_ALLOWED'
      ];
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
      const code = error?.code;
      const invalidToken =
        credentialCodes.includes(code) ||
        error?.message === 'TOKEN_INVALIDO';

      if (invalidToken) {
        const claim = ['iss', 'aud', 'exp', 'sub', 'nbf'].includes(error?.claim)
          ? error.claim : 'none';
        console.warn('PROVIA_JWT_REJECTED',
          credentialCodes.includes(code) ? code : 'INVALID_TOKEN', claim);
        throw Object.assign(new Error('NAO_AUTENTICADO'), { status: 401 });
      }

      console.warn('PROVIA_AUTH_UNAVAILABLE',
        providerCodes.includes(code) ? code : 'AUTH_INTERNAL_ERROR');

      throw Object.assign(new Error('AUTENTICACAO_INDISPONIVEL'), { status: 503 });
    }
  };
}
module.exports = { createNeonTokenVerifier };
