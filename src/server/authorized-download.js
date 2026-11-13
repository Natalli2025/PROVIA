'use strict';
const {resolveDeliveryAccess,createAuthorizedFileRepository}=require('./file-repository');
const {prepareDownload}=require('../storage/download-service');
/**
 * Server-only composition root. No route is enabled here.
 * Authentication MUST return a validated authUserId from a signed token.
 * Never pass client-supplied ctx or userId to the repository.
 */
function createAuthorizedDownloadFlow({verifyBearer,client,storage}) {
  if (typeof verifyBearer!=='function' || !client || typeof client.query!=='function' ||
      !storage || typeof storage.presignDownload!=='function')
    throw new Error('INTEGRACAO_NAO_CONFIGURADA');
  const db=createAuthorizedFileRepository(client);
  return async function authorizedDownload({authorization,institutionId,deliveryId,fileId}) {
    const {authUserId}=await verifyBearer(authorization);
    const ctx=await resolveDeliveryAccess(client,{authUserId,institutionId,deliveryId});
    return prepareDownload({storage,db,ctx,institutionId,deliveryId,fileId});
  };
}
module.exports={createAuthorizedDownloadFlow};
