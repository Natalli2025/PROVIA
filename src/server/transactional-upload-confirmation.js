'use strict';
const crypto=require('node:crypto');
const {assertTrusted,validateStorageKey}=require('../storage/storage-authorization');
const {validateFile}=require('../storage/file-policy');
const {createVerifiedFileWriter}=require('./verified-file-writer');

/**
 * Atomic ticket consumption + metadata registration.
 * Requires a pg Pool (connect returns a dedicated transactional client).
 * The object must have been verified in Supabase before invoking this function.
 * Never accept ctx from a request body.
 */
function createTransactionalUploadConfirmation({pool,storage}) {
  if(!pool || typeof pool.connect!=='function' ||
     !storage || typeof storage.head!=='function' ||
     storage.provider!=='SUPABASE_STORAGE') throw new Error('CONFIRMACAO_NAO_CONFIGURADA');
  return async function confirm({ctx,institutionId,deliveryId,file,key,ticket}) {
    assertTrusted(ctx,institutionId,deliveryId);
    const checked=validateFile(file);
    validateStorageKey(key,institutionId,deliveryId);
    if(typeof ticket!=='string'||!/^[0-9a-f]{64}$/.test(ticket))
      throw new Error('TICKET_INVALIDO');
    const object=await storage.head({key});
    if(Number(object.ContentLength)!==checked.size || object.ContentType!==checked.type)
      throw new Error('ARQUIVO_DIVERGENTE');
    const tokenHash=crypto.createHash('sha256').update(ticket).digest('hex');
    const client=await pool.connect();
    let inTransaction=false;
    try {
      await client.query('BEGIN');
      inTransaction=true;
      const consumed=await client.query(`
        UPDATE provia.upload_tickets
           SET consumido_em=now()
         WHERE token_hash=$1 AND instituicao_id=$2 AND entrega_id=$3
           AND usuario_id=$4 AND armazenamento_chave=$5
           AND nome_original=$6 AND tipo_mime=$7 AND tamanho_bytes=$8
           AND expira_em>now() AND consumido_em IS NULL
         RETURNING token_hash
      `,[tokenHash,institutionId,deliveryId,ctx.userId,key,checked.name,checked.type,checked.size]);
      if(consumed.rowCount!==1) throw new Error('TICKET_INVALIDO_OU_EXPIRADO');
      const saved=await createVerifiedFileWriter(client).saveVerifiedFile({
        deliveryId,userId:ctx.userId,name:checked.name,type:checked.type,
        size:checked.size,provider:'SUPABASE_STORAGE',key,institutionId
      });
      await client.query('COMMIT');
      inTransaction=false;
      return saved;
    } catch(err) {
      if(inTransaction) {
        try { await client.query('ROLLBACK'); } catch { /* preserve original error */ }
      }
      throw err;
    } finally { client.release(); }
  };
}
module.exports={createTransactionalUploadConfirmation};
