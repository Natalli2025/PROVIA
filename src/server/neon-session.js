'use strict';
const {jwtVerify,createRemoteJWKSet}=require('jose');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DEFAULT_AUTH_URL='https://ep-icy-resonance-b5tm0osr.neonauth.c-7.us-east-2.aws.neon.tech/neondb/auth';
/**
 * Server-side JWT verifier. Issuer, audience and JWKS URL MUST be explicitly
 * confirmed against the deployed Neon Auth configuration before enabling routes.
 * Do not trust user identifiers or institutional claims from request bodies.
 */
function createNeonTokenVerifier(env=process.env,dependencies={}) {
  const issuer=env.PROVIA_AUTH_ISSUER;
  const audience=env.PROVIA_AUTH_AUDIENCE;
  const jwksUrl=env.PROVIA_AUTH_JWKS_URL;
  if (typeof issuer!=='string'||!issuer.startsWith('https://')||
      typeof audience!=='string'||!audience.trim()||
      typeof jwksUrl!=='string'||!jwksUrl.startsWith('https://'))
    throw new Error('NEON_AUTH_VERIFICACAO_NAO_CONFIGURADA');
  const issuerUrl=new URL(issuer),jwks=new URL(jwksUrl);
  if (issuerUrl.origin!==new URL(DEFAULT_AUTH_URL).origin || jwks.origin!==issuerUrl.origin ||
      jwks.username || jwks.password || issuerUrl.username || issuerUrl.password)
    throw new Error('NEON_AUTH_ORIGEM_INVALIDA');
  const verify=dependencies.jwtVerify||jwtVerify;
  const keyset=dependencies.keyset||createRemoteJWKSet(jwks);
  return async function verifyBearer(header) {
    if (typeof header!=='string'||!/^Bearer [A-Za-z0-9._~-]+$/.test(header))
      throw new Error('NAO_AUTENTICADO');
    try {
      const {payload}=await verify(header.slice(7),keyset,{issuer,audience,algorithms:['RS256','ES256','EdDSA']});
      if (!UUID.test(payload.sub) || !Number.isFinite(payload.exp) || payload.exp*1000<=Date.now())
        throw new Error('TOKEN_INVALIDO');
      return Object.freeze({authUserId:payload.sub});
    } catch {
      throw new Error('NAO_AUTENTICADO');
    }
  };
}
module.exports={createNeonTokenVerifier};
