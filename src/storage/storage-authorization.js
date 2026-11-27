'use strict';

const {MIME_TYPES}=require('./file-policy');

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EXTENSIONS=new Set(Object.values(MIME_TYPES));

function isUuid(value) {
  return typeof value==='string' && UUID.test(value);
}

function hasAuthorizedDelivery(ids,deliveryId) {
  if (!Array.isArray(ids)) return false;

  let found=false;

  for (let i=0;i<ids.length;i++) {
    if (!Object.hasOwn(ids,i) || !isUuid(ids[i]))
      return false;

    if (ids[i]===deliveryId) found=true;
  }

  return found;
}

function assertTrusted(ctx,institutionId,deliveryId) {
  if (!isUuid(institutionId) ||
      !isUuid(deliveryId) ||
      !ctx ||
      typeof ctx!=='object' ||
      Array.isArray(ctx) ||
      ctx.verified!==true ||
      ctx.institutionId!==institutionId ||
      !isUuid(ctx.userId) ||
      !hasAuthorizedDelivery(ctx.allowedDeliveryIds,deliveryId))
    throw new Error('ACESSO_NEGADO');
}

function assertWriteAuthorized(ctx,institutionId,deliveryId) {
  assertTrusted(ctx,institutionId,deliveryId);

  if (!Object.hasOwn(ctx,'operation') ||
      ctx.operation!=='WRITE')
    throw new Error('ACESSO_NEGADO');
}

function validateStorageKey(key,institutionId,deliveryId) {
  if (!isUuid(institutionId) ||
      !isUuid(deliveryId) ||
      typeof key!=='string')
    throw new Error('CHAVE_INVALIDA');

  const prefix=`instituicoes/${institutionId}/entregas/${deliveryId}/`;

  if (!key.startsWith(prefix))
    throw new Error('CHAVE_INVALIDA');

  const objectName=key.slice(prefix.length);
  const dot=objectName.lastIndexOf('.');

  if (dot<0 ||
      !isUuid(objectName.slice(0,dot)) ||
      !EXTENSIONS.has(objectName.slice(dot)))
    throw new Error('CHAVE_INVALIDA');

  return key;
}

module.exports={assertTrusted,assertWriteAuthorized,validateStorageKey,isUuid};
