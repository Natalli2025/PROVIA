
const { createRemoteJWKSet, jwtVerify } = require('jose');

const AUTH_URL = process.env.NEON_AUTH_BASE_URL;

let jwks;

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ ok: false, erro: 'Método não permitido' });
  }

  if (!AUTH_URL) {
    return res.status(503).json({
      ok: false,
      erro: 'Autenticação não configurada'
    });
  }

  const authorization = req.headers.authorization || '';
  const match = /^Bearer ([^\s]+)$/i.exec(authorization);

  if (!match) {
    return res.status(401).json({
      ok: false,
      erro: 'Token de autenticação ausente'
    });
  }

  try {
    const authBase = new URL(AUTH_URL);
    if (authBase.protocol !== 'https:') {
      throw new Error('URL de autenticação inválida');
    }

    const origin = authBase.origin;

    if (!jwks) {
      const jwksUrl = new URL(
        authBase.pathname.replace(/\/$/, '') + '/.well-known/jwks.json',
        origin
      );

      jwks = createRemoteJWKSet(jwksUrl);
    }

    const { payload } = await jwtVerify(match[1], jwks, {
      issuer: origin,
      audience: origin,
      algorithms: ['EdDSA'],
      clockTolerance: 5
    });

    if (
      typeof payload.sub !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(payload.sub)
    ) {
      return res.status(401).json({
        ok: false,
        erro: 'Identidade inválida'
      });
    }

    return res.status(200).json({
      ok: true,
      autenticado: true,
      usuario_auth_id: payload.sub
    });

  } catch (error) {
    console.error('Falha na validação da autenticação:', error.name);

    return res.status(401).json({
      ok: false,
      erro: 'Token inválido ou expirado'
    });
  }
};
