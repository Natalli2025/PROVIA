'use strict';
const { Client } = require('pg');
const { verificarToken } = require('../../_auth');
const { createDemandasWriteHandler } = require('../../../src/server/demandas-write-handler');
module.exports = createDemandasWriteHandler({
  verifyToken: verificarToken,
  action: 'transicionar',
  createClient: () => new Client({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:5000,query_timeout:5000})
});
