'use strict';
const { Client } = require('pg');
const { verificarToken } = require('../_auth');
const { createDemandasHandler } = require('../../src/server/demandas-handler');
module.exports = createDemandasHandler({
  verifyToken: verificarToken,
  createClient: () => new Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000, query_timeout: 5000 })
});
