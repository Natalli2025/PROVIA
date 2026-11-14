'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createUploadTicketService}=require('../src/server/upload-tickets');
const institutionId='22222222-2222-4222-8222-222222222222';
const deliveryId='33333333-3333-4333-8333-333333333333';
const userId='44444444-4444-4444-8444-444444444444';
const key=`instituicoes/${institutionId}/entregas/${deliveryId}/66666666-6666-4666-8666-666666666666.pdf`;
const ctx={verified:true,institutionId,userId,allowedDeliveryIds:[deliveryId]};
const file={name:'trabalho.pdf',type:'application/pdf',size:123};
const args={ctx,institutionId,deliveryId,file,key};
test('ticket aleatorio e hash armazenado; uso unico',async()=>{
 let saved,used=false;
 const store={issue:async row=>{saved=row;},consumeOnce:async row=>{
  if(used||row.tokenHash!==saved.tokenHash||row.institutionId!==saved.institutionId||
     row.deliveryId!==saved.deliveryId||row.userId!==saved.userId||row.key!==saved.key||
     row.name!==saved.name||row.type!==saved.type||row.size!==saved.size||
     row.now>=saved.expiresAt)return false;
  used=true;return true;
 }};
 const service=createUploadTicketService({ticketStore:store,clock:()=>100000});
 const issued=await service.issue(args);
 assert.match(issued.ticket,/^[a-f0-9]{64}$/);
 assert.notEqual(issued.ticket,saved.tokenHash);
 assert.equal((await service.consume({...args,ticket:issued.ticket})).verified,true);
 await assert.rejects(()=>service.consume({...args,ticket:issued.ticket}),/TICKET_INVALIDO/);
});
test('nega contexto nao confiavel antes de criar ticket',async()=>{
 const service=createUploadTicketService({ticketStore:{issue:async()=>{throw Error('unexpected');},consumeOnce:async()=>false}});
 await assert.rejects(()=>service.issue({...args,ctx:{...ctx,verified:false}}),/ACESSO_NEGADO/);
});
test('nega ticket malformado',async()=>{
 const service=createUploadTicketService({ticketStore:{issue:async()=>{},consumeOnce:async()=>{throw Error('unexpected');}}});
 await assert.rejects(()=>service.consume({...args,ticket:'abc'}),/TICKET_INVALIDO/);
});
test('exige armazenamento persistente injetado',()=>assert.throws(()=>createUploadTicketService({}),/TICKET_STORE_NAO_CONFIGURADO/));
