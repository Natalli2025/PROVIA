'use strict';
const crypto=require('node:crypto');
const {assertTrusted,validateStorageKey}=require('../storage/storage-authorization');
const {validateFile}=require('../storage/file-policy');
/**
 * Server-side ticket coordination. A persistent atomic ticket store is required
 * for multi-instance deployment; do not use in-memory state in Vercel.
 * Store must implement issue and consumeOnce atomically.
 */
function createUploadTicketService({ticketStore,clock=()=>Date.now()}) {
  if (!ticketStore || typeof ticketStore.issue!=='function' ||
      typeof ticketStore.consumeOnce!=='function') throw new Error('TICKET_STORE_NAO_CONFIGURADO');
  return {
    async issue({ctx,institutionId,deliveryId,file,key}) {
      assertTrusted(ctx,institutionId,deliveryId);
      const checked=validateFile(file);
      validateStorageKey(key,institutionId,deliveryId);
      const token=crypto.randomBytes(32).toString('hex');
      const expiresAt=new Date(clock()+10*60*1000);
      await ticketStore.issue({tokenHash:crypto.createHash('sha256').update(token).digest('hex'),
        institutionId,deliveryId,userId:ctx.userId,key,
        name:checked.name,type:checked.type,size:checked.size,expiresAt});
      return {ticket:token,expiresAt:expiresAt.toISOString()};
    },
    async consume({ctx,institutionId,deliveryId,file,key,ticket}) {
      assertTrusted(ctx,institutionId,deliveryId);
      const checked=validateFile(file);
      validateStorageKey(key,institutionId,deliveryId);
      if (typeof ticket!=='string'||!/^[0-9a-f]{64}$/.test(ticket)) throw new Error('TICKET_INVALIDO');
      const tokenHash=crypto.createHash('sha256').update(ticket).digest('hex');
      const consumed=await ticketStore.consumeOnce({tokenHash,institutionId,deliveryId,userId:ctx.userId,
        key,name:checked.name,type:checked.type,size:checked.size,now:new Date(clock())});
      if (consumed!==true) throw new Error('TICKET_INVALIDO_OU_EXPIRADO');
      return Object.freeze({verified:true,institutionId,deliveryId,userId:ctx.userId,key});
    }
  };
}
module.exports={createUploadTicketService};
