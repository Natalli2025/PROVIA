'use strict';

const {validateFile,makeObjectKey,MIME_TYPES}=require('./file-policy');
const {assertWriteAuthorized,validateStorageKey,isUuid}=require('./storage-authorization');
const {runStorageTransaction}=require('../server/storage-transaction');
const {createUploadTicketService}=require('../server/upload-tickets');
const {createNeonUploadTicketStore}=require('../server/neon-upload-ticket-store');
const {createTransactionalUploadConfirmation}=require('../server/transactional-upload-confirmation');

// Server-only. Never accept dependencies or ctx from a request body.
// HTTP exposure remains blocked until database permissions are approved.

async function prepareUpload({
  storage,pool,ctx,institutionId,deliveryId,file
}) {
  assertWriteAuthorized(ctx,institutionId,deliveryId);

  const checked=validateFile(file);

  if (!storage ||
      storage.provider!=='SUPABASE_STORAGE' ||
      typeof storage.presignUpload!=='function')
    throw new Error('STORAGE_NAO_CONFIGURADO');

  if (!pool || typeof pool.connect!=='function')
    throw new Error('TICKET_STORE_NAO_CONFIGURADO');

  if (!Object.hasOwn(ctx,'authUserId') ||
      !isUuid(ctx.authUserId))
    throw new Error('IDENTIDADE_SQL_INVALIDA');

  const key=makeObjectKey({
    institutionId,deliveryId,type:checked.type
  });

  const issued=await runStorageTransaction({
    pool,
    authUserId:ctx.authUserId,
    operation:async client=>{
      const ticketService=createUploadTicketService({
        ticketStore:createNeonUploadTicketStore(client)
      });

      return ticketService.issue({
        ctx,institutionId,deliveryId,file:checked,key
      });
    }
  });

  const url=await storage.presignUpload({
    key,type:checked.type,size:checked.size
  });

  if (typeof url!=='string' || !url.startsWith('https://'))
    throw new Error('STORAGE_ASSINATURA_UPLOAD_FALHOU');

  return {
    key,
    url,
    ticket:issued.ticket,
    ticketExpiresAt:issued.expiresAt,
    expiresInSeconds:null
  };
}

async function confirmUpload({
  storage,pool,ctx,institutionId,deliveryId,file,key,ticket
}) {
  assertWriteAuthorized(ctx,institutionId,deliveryId);

  const checked=validateFile(file);
  validateStorageKey(key,institutionId,deliveryId);

  if (!key.endsWith(MIME_TYPES[checked.type]))
    throw new Error('ARQUIVO_DIVERGENTE');

  if (typeof ticket!=='string' || !/^[0-9a-f]{64}$/.test(ticket))
    throw new Error('TICKET_INVALIDO');

  const confirm=createTransactionalUploadConfirmation({
    pool,storage
  });

  return confirm({
    ctx,institutionId,deliveryId,
    file:checked,key,ticket
  });
}

module.exports={prepareUpload,confirmUpload};
