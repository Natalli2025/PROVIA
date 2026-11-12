
const { verificarToken } = require('./_auth');

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  // Permitir somente GET
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');

    return res.status(405).json({
      ok: false,
      erro: 'Método não permitido'
    });
  }

  try {
    // Validar identidade pelo Neon Auth
    await verificarToken(req);

    // Consulta administrativa ainda desabilitada
    // A autorização ADMIN_GLOBAL será integrada
    // antes de liberar os dados do Neon.

    return res.status(503).json({
      ok: false,
      sistema: 'PROVIA',
      modulo: 'Administracao Global',
      erro: 'Consulta de instituições em preparação'
    });

  } catch (error) {
    const status =
      error.status === 401 || error.status === 503
        ? error.status
        : 503;

    return res.status(status).json({
      ok: false,
      erro:
        error.status === 401 || error.status === 503
          ? error.message
          : 'Falha na autenticação'
    });
  }
};
