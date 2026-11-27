'use strict';
const { assertTrusted, validateStorageKey, isUuid } = require('./storage-authorization');

/**
 * Only call from a server endpoint after validating a session and querying
 * delivery permissions in Neon. Never accept a trusted context from the client.
 * The metadata lookup must be institution-scoped; a file ID alone is not authorization.
 */
async function prepareDownload({storage,db,ctx,institutionId,deliveryId,fileId}) {
  assertTrusted(ctx,institutionId,deliveryId);
  if (!db || typeof db.findAuthorizedFile !== 'function') throw new Error('PERSISTENCIA_NAO_CONFIGURADA');
  if (!storage || typeof storage.presignDownload !== 'function') throw new Error('STORAGE_NAO_CONFIGURADO');
  if (!isUuid(fileId)) throw new Error('ARQUIVO_INVALIDO');
  const record=await db.findAuthorizedFile({fileId,deliveryId,institutionId,userId:ctx.userId});
  if (!record || record.id!==fileId || record.entrega_id!==deliveryId || record.instituicao_id!==institutionId ||
      record.armazenamento_provedor!==storage.provider) throw new Error('ACESSO_NEGADO');
  validateStorageKey(record.armazenamento_chave,institutionId,deliveryId);
  return {url:await storage.presignDownload({key:record.armazenamento_chave}),expiresInSeconds:120};
}
module.exports={prepareDownload};
