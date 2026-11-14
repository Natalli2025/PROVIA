'use strict';
const { Client } = require('pg');
const { verificarToken } = require('../../_auth');
const { createApprovalHandler } = require('../../../src/server/aprovacao-organizacoes-handler');
module.exports = createApprovalHandler({
  verifyToken: verificarToken,
  createClient: () => new Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000, query_timeout: 5000 })
});
