'use strict';
const {assertUuid}=require('./demandas-repository');
const {validateStorageKey}=require('../storage/storage-authorization');
const {validateFile}=require('../storage/file-policy');
function createNeonUploadTicketStore(client) {
  if(!client || typeof client.query!=='function') throw new TypeError('CLIENTE_SQL_INVALIDO');
  function check(row) {
    for(const [label,id] of Object.entries({institutionId:row.institutionId,deliveryId:row.deliveryId,userId:row.userId})) assertUuid(id,label);
    validateStorageKey(row.key,row.institutionId,row.deliveryId);
    validateFile({name:row.name,type:row.type,size:row.size});
    if(typeof row.tokenHash!=='string'||!/^[a-f0-9]{64}$/.test(row.tokenHash)) throw new Error('TOKEN_HASH_INVALIDO');
  }
  return {
    async issue(row) {
      check(row);
      if(!(row.expiresAt instanceof Date)||!Number.isFinite(row.expiresAt.getTime())) throw new Error('EXPIRACAO_INVALIDA');
      await client.query(`
        INSERT INTO provia.upload_tickets
          (token_hash,instituicao_id,entrega_id,usuario_id,armazenamento_chave,
           nome_original,tipo_mime,tamanho_bytes,expira_em)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
      `,[row.tokenHash,row.institutionId,row.deliveryId,row.userId,row.key,row.name,row.type,row.size,row.expiresAt]);
    },
    async consumeOnce(row) {
      check(row);
      if(!(row.now instanceof Date)||!Number.isFinite(row.now.getTime())) throw new Error('DATA_INVALIDA');
      const result=await client.query(`
        UPDATE provia.upload_tickets
        SET consumido_em=now()
        WHERE token_hash=$1 AND instituicao_id=$2 AND entrega_id=$3
          AND usuario_id=$4 AND armazenamento_chave=$5
          AND nome_original=$6 AND tipo_mime=$7 AND tamanho_bytes=$8
          AND expira_em>now() AND consumido_em IS NULL
        RETURNING token_hash
      `,[row.tokenHash,row.institutionId,row.deliveryId,row.userId,row.key,row.name,row.type,row.size]);
      return result.rowCount===1;
    }
  };
}
module.exports={createNeonUploadTicketStore};
