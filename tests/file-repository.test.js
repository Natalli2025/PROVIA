'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {resolveDeliveryAccess,createAuthorizedFileRepository}=require('../src/server/file-repository');
const authUserId='11111111-1111-4111-8111-111111111111';
const institutionId='22222222-2222-4222-8222-222222222222';
const deliveryId='33333333-3333-4333-8333-333333333333';
const userId='44444444-4444-4444-8444-444444444444';
const fileId='55555555-5555-4555-8555-555555555555';
test('resolve contexto de usuario participante no banco',async()=>{
 const client={query:async(sql,params)=>{assert.deepEqual(params,[authUserId,deliveryId,institutionId]);return {rows:[{user_id:userId,is_manager:false,is_participant:true,is_author:false}]};}};
 const ctx=await resolveDeliveryAccess(client,{authUserId,institutionId,deliveryId});
 assert.deepEqual(ctx.allowedDeliveryIds,[deliveryId]);assert.equal(ctx.userId,userId);
});
test('nega usuario sem papel na entrega',async()=>{
 const client={query:async()=>({rows:[{user_id:userId,is_manager:false,is_participant:false,is_author:false}]})};
 await assert.rejects(()=>resolveDeliveryAccess(client,{authUserId,institutionId,deliveryId}),/ACESSO_NEGADO/);
});
test('nega usuario inexistente',async()=>assert.rejects(()=>resolveDeliveryAccess({query:async()=>({rows:[]})},{authUserId,institutionId,deliveryId}),/ACESSO_NEGADO/));
test('rejeita identificadores invalidos antes do SQL',async()=>assert.rejects(()=>resolveDeliveryAccess({query:async()=>{throw new Error('nao deve consultar');}},{authUserId:'invalido',institutionId,deliveryId}),/INVALID_UUID/));
test('consulta arquivo com filtros de escopo e identidade',async()=>{
 const repo=createAuthorizedFileRepository({query:async(sql,params)=>{assert.deepEqual(params,[fileId,deliveryId,institutionId,userId]);assert.match(sql,/p\.instituicao_id=\$3/);return {rows:[{id:fileId,entrega_id:deliveryId,instituicao_id:institutionId}]};}});
 assert.equal((await repo.findAuthorizedFile({fileId,deliveryId,institutionId,userId})).id,fileId);
});
test('retorna null para arquivo sem acesso',async()=>{
 const repo=createAuthorizedFileRepository({query:async()=>({rows:[]})});
 assert.equal(await repo.findAuthorizedFile({fileId,deliveryId,institutionId,userId}),null);
});
