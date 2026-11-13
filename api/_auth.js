
const { createRemoteJWKSet, jwtVerify } = require('jose');

let jwks;
let jwksSource;

async function verificarToken(req) {
  const authUrl = process.env.NEON_AUTH_BASE_URL;

  if (!authUrl) {
    const erro = new Error('Autenticação não configurada');
    erro.status = 503;
    throw erro;
  }

  const authorization = req.headers.authorization || '';
  const match = /^Bearer ([^\s]+)$/i.exec(authorization);

  if (!match) {
    const erro = new Error('Token de autenticação ausente');
    erro.status = 401;
    throw erro;
  }

  try {
    const authBase = new URL(authUrl);

    if (authBase.protocol !== 'https:') {
      throw new Error('URL de autenticação inválida');
    }

    const origin = authBase.origin;

    const jwksUrl = new URL(
      authBase.pathname.replace(/\/$/, '') +
        '/.well-known/jwks.json',
      origin
    );

    if (!jwks || jwksSource !== jwksUrl.href) {
      jwks = createRemoteJWKSet(jwksUrl);
      jwksSource = jwksUrl.href;
    }

    const { payload } = await jwtVerify(match[1], jwks, {
      issuer: origin,
      audience: origin,
      algorithms: ['EdDSA'],
      clockTolerance: 5
    });

    if (
      typeof payload.sub !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        payload.sub
      )
    ) {
      const erro = new Error('Identidade inválida');
      erro.status = 401;
      throw erro;
    }

    return payload.sub;

  } catch (error) {
    if (error.status) {
      throw error;
    }

    console.error(
      'PROVIA Auth: falha na validação JWT:',
      error.name
    );

    const erro = new Error('Token inválido ou expirado');
    erro.status = 401;
    throw erro;
  }
}

module.exports = { verificarToken };
