'use strict';

module.exports = function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Allow', 'GET');

  if (req.method !== 'GET') {
    return res.status(405).json({
      ok: false,
      erro: 'Metodo nao permitido'
    });
  }

  // Identificacao informativa: nao autoriza acesso ao Neon nem substitui o guard REV34.
  const ambiente = process.env.VERCEL_ENV === 'production'
    ? 'producao'
    : process.env.VERCEL_ENV === 'preview'
      ? 'preview'
      : 'desenvolvimento';

  return res.status(200).json({
    ok: true,
    sistema: 'PROVIA',
    servico: 'API REST',
    ambiente
  });
};
