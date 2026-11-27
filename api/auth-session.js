'use strict';
const { verificarToken } = require('./_auth');
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ ok: false, erro: 'Metodo nao permitido' });
  }
  try {
    const authId = await verificarToken(req);
    return res.status(200).json({ ok: true, autenticado: true, usuario_auth_id: authId });
  } catch (error) {
    const status = error?.status === 401 ? 401 : 503;
    return res.status(status).json({
      ok: false,
      erro: status === 401
        ? 'Token invalido ou ausente'
        : 'Autenticacao indisponivel'
    });
  }
};
