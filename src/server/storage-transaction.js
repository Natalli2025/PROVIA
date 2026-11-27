'use strict';

const {isValidSqlResult}=require('./sql-result-validator');

const {
  assertLeastPrivilegeSession
}=require('./db-role-guard');

const {
  isUuid
}=require('../storage/storage-authorization');

const activeStorageTransactions=new WeakSet();
const busyStorageClients=new WeakSet();

function assertActiveStorageTransaction(transaction) {
  if (!transaction ||
      typeof transaction!=='object' ||
      !activeStorageTransactions.has(transaction))
    throw new Error('TRANSACAO_STORAGE_INATIVA');
}

function createStorageTransactionContext(client) {
  const transaction=Object.freeze({
    async query(...args) {
      assertActiveStorageTransaction(transaction);
      return client.query(...args);
    }
  });

  activeStorageTransactions.add(transaction);
  return transaction;
}

function assertTransactionCommand(result,command) {
  if (!isValidSqlResult(result,{
    command,
    rowCount:null
  }))
    throw new Error(`TRANSACAO_${command}_NAO_CONFIRMADA`);
}

function assertIdentityResult(result,authUserId) {
  if (!isValidSqlResult(result,{
    command:'SELECT',
    rowCount:1,
    requiredFields:['auth_id']
  }))
    throw new Error('IDENTIDADE_SQL_NAO_CONFIRMADA');

  const row=result.rows[0];

  if (!row ||
      typeof row!=='object' ||
      Array.isArray(row) ||
      !Object.hasOwn(row,'auth_id') ||
      row.auth_id!==authUserId)
    throw new Error('IDENTIDADE_SQL_NAO_CONFIRMADA');
}

// Internal server infrastructure only.
// authUserId must originate from a verified session.
// Never accept the callback or pool from an HTTP request.

async function runStorageTransaction({
  pool,authUserId,operation
}) {
  if (!pool ||
      typeof pool.connect!=='function' ||
      typeof operation!=='function')
    throw new Error('TRANSACAO_NAO_CONFIGURADA');

  if (!isUuid(authUserId))
    throw new Error('IDENTIDADE_SQL_INVALIDA');

  const client=await pool.connect();

  if (client && typeof client==='object') {
    if (busyStorageClients.has(client))
      throw new Error('CLIENTE_SQL_EM_USO');

    busyStorageClients.add(client);
  }

  let inTransaction=false;
  let discardConnection=true;
  let operationFailed=false;

  try {
    if (!client ||
        typeof client.query!=='function' ||
        typeof client.release!=='function')
      throw new Error('CLIENTE_SQL_INVALIDO');

    assertTransactionCommand(
      await client.query('BEGIN'),'BEGIN'
    );

    inTransaction=true;
    discardConnection=false;

    assertTransactionCommand(
      await client.query('SET LOCAL ROLE provia_api'),'SET'
    );

    await assertLeastPrivilegeSession(client);

    const identity=await client.query(
      "SELECT set_config('app.usuario_auth_id',$1,true) AS auth_id",
      [authUserId]
    );

    assertIdentityResult(identity,authUserId);

    const transaction=createStorageTransactionContext(client);
    let result;

    try {
      result=await operation(transaction);
    } finally {
      activeStorageTransactions.delete(transaction);
    }

    discardConnection=true;

    assertTransactionCommand(
      await client.query('COMMIT'),'COMMIT'
    );

    inTransaction=false;
    discardConnection=false;

    return result;

  } catch(error) {
    operationFailed=true;

    if (inTransaction) {
      try {
        assertTransactionCommand(
          await client.query('ROLLBACK'),'ROLLBACK'
        );
        inTransaction=false;
      } catch {
        discardConnection=true;
      }
    }

    throw error;

  } finally {
    try {
      if (client && typeof client==='object')
        busyStorageClients.delete(client);

      if (client && typeof client.release==='function') {
        if (discardConnection)
          client.release(true);
        else
          client.release();
      }
    } catch(releaseError) {
      if (!operationFailed)
        throw releaseError;
    }
  }
}

module.exports={
  runStorageTransaction,
  assertTransactionCommand,
  assertActiveStorageTransaction
};
