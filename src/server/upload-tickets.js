'use strict';
const crypto=require('node:crypto');
const {assertWriteAuthorized,validateStorageKey}=require('../storage/storage-authorization');
const {validateFile,MIME_TYPES}=require('../storage/file-policy');

const TICKET_TTL_MS=600000;

function readTicketTime(clock) {
  const value=clock();

  if (!Number.isSafeInteger(value) ||
      value<0 ||
      value>8640000000000000-TICKET_TTL_MS)
    throw new Error('RELOGIO_TICKET_INVALIDO');

  return value;
}

function validateTicketFile(file,key,institutionId,deliveryId) {
  const checked=validateFile(file);
  validateStorageKey(key,institutionId,deliveryId);

  if (!key.endsWith(MIME_TYPES[checked.type]))
    throw new Error('ARQUIVO_DIVERGENTE');

  return checked;
}
/**
 * Server-side ticket coordination. A persistent atomic ticket store is required
 * for multi-instance deployment; do not use in-memory state in Vercel.
 * Store must implement issue and consumeOnce atomically.
 */
function createUploadTicketService({ticketStore,clock=()=>Date.now()}) {
  if (typeof clock!=='function')
    throw new Error('RELOGIO_TICKET_INVALIDO');

  if (!ticketStore || typeof ticketStore.issue!=='function' ||
      typeof ticketStore.consumeOnce!=='function') throw new Error('TICKET_STORE_NAO_CONFIGURADO');
  return {
    async issue({ctx,institutionId,deliveryId,file,key}) {
      assertWriteAuthorized(ctx,institutionId,deliveryId);
      const checked=validateTicketFile(
        file,key,institutionId,deliveryId
      );

      const now=readTicketTime(clock);
      const expiresAt=new Date(now+TICKET_TTL_MS);
      const material=crypto.randomBytes(32);

      if (!Buffer.isBuffer(material) || material.length!==32)
        throw new Error('MATERIAL_TICKET_INVALIDO');

      const token=material.toString('hex');
      await ticketStore.issue({tokenHash:crypto.createHash('sha256').update(token).digest('hex'),
        institutionId,deliveryId,userId:ctx.userId,key,
        name:checked.name,type:checked.type,size:checked.size,expiresAt});
      return {ticket:token,expiresAt:expiresAt.toISOString()};
    },
    async consume({ctx,institutionId,deliveryId,file,key,ticket}) {
      assertWriteAuthorized(ctx,institutionId,deliveryId);
      const checked=validateTicketFile(
        file,key,institutionId,deliveryId
      );
      if (typeof ticket!=='string'||!/^[0-9a-f]{64}$/.test(ticket)) throw new Error('TICKET_INVALIDO');
      const tokenHash=crypto.createHash('sha256').update(ticket).digest('hex');
      const consumed=await ticketStore.consumeOnce({tokenHash,institutionId,deliveryId,userId:ctx.userId,
        key,name:checked.name,type:checked.type,size:checked.size,now:new Date(readTicketTime(clock))});
      if (consumed!==true) throw new Error('TICKET_INVALIDO_OU_EXPIRADO');
      return Object.freeze({verified:true,institutionId,deliveryId,userId:ctx.userId,key});
    }
  };
}
module.exports={createUploadTicketService};
