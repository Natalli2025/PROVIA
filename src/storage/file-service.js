'use strict';
const {validateFile,makeObjectKey}=require('./file-policy');
// trustedContext SOMENTE pode ser produzido após validar JWT e vínculo no servidor.
// Este serviço não deve ser exposto como endpoint até a autenticação estar pronta.
function assertTrusted(ctx, institutionId, deliveryId) {
  if (!ctx || ctx.verified !== true || ctx.institutionId!==institutionId ||
      typeof ctx.userId!=='string' || !ctx.userId ||
      !Array.isArray(ctx.allowedDeliveryIds) || !ctx.allowedDeliveryIds.includes(deliveryId))
    throw new Error('ACESSO_NEGADO');
}
async function prepareUpload({storage,ctx,institutionId,deliveryId,file}) {
  assertTrusted(ctx,institutionId,deliveryId);
  const checked=validateFile(file);
  const key=makeObjectKey({institutionId,deliveryId,type:checked.type});
  return {key,url:await storage.presignUpload({key,type:checked.type,size:checked.size}),expiresInSeconds:Object.hasOwn(storage,'uploadExpiresInSeconds') ? storage.uploadExpiresInSeconds : 300};
}
async function confirmUpload({storage,db,ctx,institutionId,deliveryId,file,key}) {
  assertTrusted(ctx,institutionId,deliveryId);
  const checked=validateFile(file);
  const prefix=`instituicoes/${institutionId}/entregas/${deliveryId}/`;
  if (typeof key!=='string' || !key.startsWith(prefix) || key.includes('..')) throw new Error('CHAVE_INVALIDA');
  const object=await storage.head({key});
  if (Number(object.ContentLength)!==checked.size || object.ContentType!==checked.type) throw new Error('ARQUIVO_DIVERGENTE');
  // A autorização e a validade da entrega devem ser rechecadas na transação do servidor.
  // Este método não grava metadados sem uma integração transacional autorizada.
  if (!db || typeof db.saveVerifiedFile!=='function') throw new Error('PERSISTENCIA_NAO_CONFIGURADA');
  return db.saveVerifiedFile({deliveryId,userId:ctx.userId,name:checked.name,type:checked.type,size:checked.size,provider:storage.provider || 'CLOUDFLARE_R2',key,institutionId});
}
module.exports={prepareUpload,confirmUpload};
