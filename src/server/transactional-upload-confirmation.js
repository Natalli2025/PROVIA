'use strict';

const crypto=require('node:crypto');
const {
  assertWriteAuthorized,validateStorageKey,isUuid
}=require('../storage/storage-authorization');
const {validateFile,MIME_TYPES}=require('../storage/file-policy');
const {createVerifiedFileWriter}=require('./verified-file-writer');
const {runStorageTransaction}=require('./storage-transaction');

// Server-only. Never accept ctx or dependencies from an HTTP body.
// Ticket consumption and metadata persistence are atomic.
function createTransactionalUploadConfirmation({pool,storage}) {
  if (!pool || typeof pool.connect!=='function' ||
      !storage || typeof storage.head!=='function' ||
      storage.provider!=='SUPABASE_STORAGE')
    throw new Error('CONFIRMACAO_NAO_CONFIGURADA');

  return async function confirm({
    ctx,institutionId,deliveryId,file,key,ticket
  }) {
    assertWriteAuthorized(ctx,institutionId,deliveryId);

    if (!Object.hasOwn(ctx,'authUserId') ||
        !isUuid(ctx.authUserId))
      throw new Error('IDENTIDADE_SQL_INVALIDA');

    const checked=validateFile(file);
    validateStorageKey(key,institutionId,deliveryId);

    if (!key.endsWith(MIME_TYPES[checked.type]))
      throw new Error('ARQUIVO_DIVERGENTE');

    if (typeof ticket!=='string' ||
        !/^[0-9a-f]{64}$/.test(ticket))
      throw new Error('TICKET_INVALIDO');

    const object=await storage.head({key});

    if (!object ||
        Number(object.ContentLength)!==checked.size ||
        object.ContentType!==checked.type)
      throw new Error('ARQUIVO_DIVERGENTE');

    const tokenHash=crypto.createHash('sha256')
      .update(ticket).digest('hex');

    return runStorageTransaction({
      pool,
      authUserId:ctx.authUserId,
      operation:async client=>{
        return createVerifiedFileWriter(client).saveVerifiedFile({
          deliveryId,
          userId:ctx.userId,
          name:checked.name,
          type:checked.type,
          size:checked.size,
          provider:'SUPABASE_STORAGE',
          key,
          institutionId,
          tokenHash
        });
      }
    });
  };
}

module.exports={createTransactionalUploadConfirmation};
