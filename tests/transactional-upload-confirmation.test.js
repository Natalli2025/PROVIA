'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createTransactionalUploadConfirmation}=require('../src/server/transactional-upload-confirmation');
const institutionId='22222222-2222-4222-8222-222222222222';
const deliveryId='33333333-3333-4333-8333-333333333333';
const userId='44444444-4444-4444-8444-444444444444';
const key=`instituicoes/${institutionId}/entregas/${deliveryId}/66666666-6666-4666-8666-666666666666.pdf`;
const args={ctx:{verified:true,institutionId,userId,allowedDeliveryIds:[deliveryId]},institutionId,deliveryId,key,file:{name:'trabalho.pdf',type:'application/pdf',size:123},ticket:'a'.repeat(64)};
function fixture({ticketRows=1,fileRows=1,head={ContentLength:123,ContentType:'application/pdf'}}={}) {
 const queries=[];let released=false;
 const client={query:async(sql,values)=>{
  queries.push({sql,values});
  if(sql.includes('UPDATE provia.upload_tickets')) return {rowCount:ticketRows};
  if(sql.includes('INSERT INTO provia.entrega_arquivos')) return {rows:fileRows?[{id:'file'}]:[]};
  return {rows:[],rowCount:0};
 },release:()=>{released=true;}};
 const flow=createTransactionalUploadConfirmation({pool:{connect:async()=>client},storage:{provider:'SUPABASE_STORAGE',head:async()=>head}});
 return {flow,queries,isReleased:()=>released};
}
test('confirma arquivo e consome ticket na mesma transacao',async()=>{
 const f=fixture();const result=await f.flow(args);
 assert.equal(result.id,'file');
 assert.deepEqual(f.queries.map(q=>q.sql.trim().split(/\s+/)[0]),['BEGIN','UPDATE','INSERT','COMMIT']);
 assert.equal(f.isReleased(),true);
});
test('ticket ausente reverte sem inserir metadados',async()=>{
 const f=fixture({ticketRows:0});
 await assert.rejects(()=>f.flow(args),/TICKET_INVALIDO_OU_EXPIRADO/);
 assert.deepEqual(f.queries.map(q=>q.sql.trim().split(/\s+/)[0]),['BEGIN','UPDATE','ROLLBACK']);
 assert.equal(f.isReleased(),true);
});
test('falha ao gravar arquivo desfaz consumo do ticket',async()=>{
 const f=fixture({fileRows:0});
 await assert.rejects(()=>f.flow(args),/ACESSO_NEGADO_OU_ARQUIVO_DUPLICADO/);
 assert.equal(f.queries.at(-1).sql,'ROLLBACK');
 assert.equal(f.isReleased(),true);
});
test('objeto divergente bloqueia antes de abrir transacao',async()=>{
 const f=fixture({head:{ContentLength:1,ContentType:'application/pdf'}});
 await assert.rejects(()=>f.flow(args),/ARQUIVO_DIVERGENTE/);
 assert.equal(f.queries.length,0);
});
test('contexto nao confiavel bloqueia',async()=>{
 const f=fixture();
 await assert.rejects(()=>f.flow({...args,ctx:{...args.ctx,verified:false}}),/ACESSO_NEGADO/);
 assert.equal(f.queries.length,0);
});
