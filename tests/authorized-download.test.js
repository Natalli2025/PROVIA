'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createAuthorizedDownloadFlow}=require('../src/server/authorized-download');
const authId='11111111-1111-4111-8111-111111111111';
const institutionId='22222222-2222-4222-8222-222222222222';
const deliveryId='33333333-3333-4333-8333-333333333333';
const userId='44444444-4444-4444-8444-444444444444';
const fileId='55555555-5555-4555-8555-555555555555';
const key=`instituicoes/${institutionId}/entregas/${deliveryId}/66666666-6666-4666-8666-666666666666.pdf`;
test('fluxo autorizado valida token, vinculo e registro antes de assinar',async()=>{
 const calls=[];
 const flow=createAuthorizedDownloadFlow({
  verifyBearer:async h=>{calls.push('auth');assert.equal(h,'Bearer valid');return {authUserId:authId};},
  client:{query:async(sql,params)=>{
   if(sql.includes('AS is_manager')) {calls.push('membership');assert.deepEqual(params,[authId,deliveryId,institutionId]);return {rows:[{user_id:userId,institution_id:institutionId,delivery_id:deliveryId,is_manager:true,is_participant:false,is_author:false}]};}
   calls.push('file');assert.deepEqual(params,[fileId,deliveryId,institutionId,userId]);
   return {rows:[{id:fileId,entrega_id:deliveryId,instituicao_id:institutionId,armazenamento_provedor:'SUPABASE_STORAGE',armazenamento_chave:key}]};
  }},
  storage:{provider:'SUPABASE_STORAGE',presignDownload:async()=>{calls.push('sign');return 'https://example.invalid/signed';}}
 });
 const result=await flow({authorization:'Bearer valid',institutionId,deliveryId,fileId});
 assert.deepEqual(calls,['auth','membership','file','sign']);
 assert.equal(result.expiresInSeconds,120);
});
test('token recusado impede consulta ao banco e assinatura',async()=>{
 const flow=createAuthorizedDownloadFlow({verifyBearer:async()=>{throw Error('NAO_AUTENTICADO');},client:{query:async()=>{throw Error('NAO_DEVE_CONSULTAR');}},storage:{presignDownload:async()=>{throw Error('NAO_DEVE_ASSINAR');}}});
 await assert.rejects(()=>flow({authorization:'Bearer invalid',institutionId,deliveryId,fileId}),/NAO_AUTENTICADO/);
});
test('vinculo recusado impede assinatura',async()=>{
 const flow=createAuthorizedDownloadFlow({verifyBearer:async()=>({authUserId:authId}),client:{query:async()=>({rows:[]})},storage:{presignDownload:async()=>{throw Error('NAO_DEVE_ASSINAR');}}});
 await assert.rejects(()=>flow({authorization:'Bearer valid',institutionId,deliveryId,fileId}),/ACESSO_NEGADO/);
});
test('falha fechada sem dependencias',()=>assert.throws(()=>createAuthorizedDownloadFlow({}),/INTEGRACAO_NAO_CONFIGURADA/));
