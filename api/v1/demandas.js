'use strict';
const { validateRev34Environment } = require('../../src/server/rev34-environment');

// REV.34: endpoint reservado. Sem autenticacao e autorizacao server-side
// verificadas, NAO consultar nem escrever no banco.
module.exports = function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Allow','GET, POST');
  if (!['GET','POST'].includes(req.method)) {
    return res.status(405).json({ok:false,codigo:'METODO_NAO_PERMITIDO'});
  }
  const isolation=validateRev34Environment();
  if (!isolation.ok) {
    return res.status(503).json({ok:false,codigo:'AMBIENTE_NAO_HOMOLOGADO'});
  }
  return res.status(503).json({
    ok:false,
    codigo:'AUTENTICACAO_SERVIDOR_PENDENTE',
    mensagem:'Endpoint desativado ate homologacao de sessao, vinculos e RLS.'
  });
};
