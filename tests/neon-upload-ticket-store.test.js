'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createNeonUploadTicketStore}=require('../src/server/neon-upload-ticket-store');
const institutionId='22222222-2222-4222-8222-222222222222';
const deliveryId='33333333-3333-4333-8333-333333333333';
const userId='44444444-4444-4444-8444-444444444444';
const key=`instituicoes/${institutionId}/entregas/${deliveryId}/66666666-6666-4666-8666-666666666666.pdf`;
const row={tokenHash:'a'.repeat(64),institutionId,deliveryId,userId,key,name:'a.pdf',type:'application/pdf',size:123,expiresAt:new Date('2030-01-01T00:00:00Z'),now:new Date('2029-01-01T00:00:00Z')};
test('emite ticket persistente usando SQL parametrizado',async()=>{
 let count=0;
 const store=createNeonUploadTicketStore({query:async(sql,values)=>{count++;assert.match(sql,/INSERT INTO provia\.upload_tickets/);assert.equal(values[0],row.tokenHash);assert.equal(values[4],key);return {rowCount:1};}});
 await store.issue(row);assert.equal(count,1);
});
test('consumo atomico com protecao contra repeticao e expiracao',async()=>{
 let count=0;
 const store=createNeonUploadTicketStore({query:async(sql,values)=>{
  assert.match(sql,/UPDATE provia\.upload_tickets/);
  assert.match(sql,/consumido_em IS NULL/);
  assert.match(sql,/expira_em>now\(\)/);
  assert.equal(values[0],row.tokenHash);
  return {rowCount:++count===1?1:0};
 }});
 assert.equal(await store.consumeOnce(row),true);
 assert.equal(await store.consumeOnce(row),false);
});
test('nega chave fora do escopo sem SQL',async()=>{
 const store=createNeonUploadTicketStore({query:async()=>{throw Error('NAO_DEVE_CONSULTAR');}});
 await assert.rejects(()=>store.issue({...row,key:key.replace(institutionId,userId)}),/CHAVE_INVALIDA/);
});
test('nega cliente ausente',()=>assert.throws(()=>createNeonUploadTicketStore({}),/CLIENTE_SQL_INVALIDO/));
