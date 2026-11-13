'use strict';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function assertTrusted(ctx,institutionId,deliveryId) {
  if (!UUID.test(institutionId) || !UUID.test(deliveryId) ||
      !ctx || ctx.verified!==true || ctx.institutionId!==institutionId ||
      typeof ctx.userId!=='string' || !ctx.userId ||
      !Array.isArray(ctx.allowedDeliveryIds) || !ctx.allowedDeliveryIds.includes(deliveryId))
    throw new Error('ACESSO_NEGADO');
}
function validateStorageKey(key,institutionId,deliveryId) {
  const prefix=`instituicoes/${institutionId}/entregas/${deliveryId}/`;
  if (typeof key!=='string' || !key.startsWith(prefix) ||
      !/^instituicoes\/[0-9a-f-]+\/entregas\/[0-9a-f-]+\/[0-9a-f-]+\.[a-z0-9]+$/i.test(key) ||
      key.includes('..')) throw new Error('CHAVE_INVALIDA');
  return key;
}
module.exports={assertTrusted,validateStorageKey};
