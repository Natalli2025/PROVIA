'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {applyExternalApproval,executeExternalApproval}=require('../src/server/aprovacao-organizacoes-service');
const id='11111111-1111-4111-8111-111111111111';
const actorId='22222222-2222-4222-8222-222222222222';
function fake({status='PENDENTE_GLOBAL',global_admin=true,institution_admin=false,ator_status='ATIVO',insertFail=false}={}) {
 const calls=[];
 const client={connect:async()=>{},end:async()=>{},query:async(sql,args)=>{calls.push({sql,args});
 if(sql.includes('FOR UPDATE OF s'))return {rows:[{id,status,instituicao_id:id,ator_id:actorId,ator_status,global_admin,institution_admin}]};
 if(sql.includes('UPDATE provia.solicitacoes'))return {rows:[{id,status:args[1]}]};
 if(insertFail&&sql.includes('INSERT INTO provia.solicitacoes_organizacao_historico'))throw Error('INSERT_FAILED');
 return {rows:[]};}};
 return {client,calls};
}
test('admin global aprova e grava historico na mesma transacao',async()=>{
 const f=fake();
 const r=await executeExternalApproval({createClient:()=>f.client,authId:id,requestId:id,action:'APROVAR_GLOBAL'});
 assert.equal(r.status,'PENDENTE_INSTITUICAO');
 assert.equal(f.calls[0].sql,'BEGIN');
 assert.equal(f.calls.at(-1).sql,'COMMIT');
 assert.ok(f.calls.some(c=>c.sql.includes('FOR UPDATE OF s')));
 assert.ok(f.calls.some(c=>c.sql.includes('INSERT INTO provia.solicitacoes_organizacao_historico')));
});
test('instituicao aprova somente na segunda etapa',async()=>{
 const f=fake({status:'PENDENTE_INSTITUICAO',global_admin:false,institution_admin:true});
 const r=await executeExternalApproval({createClient:()=>f.client,authId:id,requestId:id,action:'APROVAR_INSTITUICAO'});
 assert.equal(r.status,'APROVADA');
});
test('nega papel global sem permissao',async()=>{
 const f=fake({global_admin:false});
 await assert.rejects(executeExternalApproval({createClient:()=>f.client,authId:id,requestId:id,action:'APROVAR_GLOBAL'}));
 assert.equal(f.calls.at(-1).sql,'ROLLBACK');
 assert.equal(f.calls.some(c=>c.sql.includes('UPDATE provia.solicitacoes')),false);
});
test('rejeicao exige justificativa',async()=>{
 const f=fake();
 await assert.rejects(executeExternalApproval({createClient:()=>f.client,authId:id,requestId:id,action:'REJEITAR_GLOBAL'}));
 assert.equal(f.calls.at(-1).sql,'ROLLBACK');
});
test('falha ao registrar historico reverte a transacao',async()=>{
 const f=fake({insertFail:true});
 await assert.rejects(executeExternalApproval({createClient:()=>f.client,authId:id,requestId:id,action:'APROVAR_GLOBAL'}));
 assert.equal(f.calls.at(-1).sql,'ROLLBACK');
});
test('ids invalidos nao chegam ao banco',async()=>{
 const f=fake();
 await assert.rejects(applyExternalApproval({client:f.client,authId:'fake',requestId:id,action:'APROVAR_GLOBAL'}));
 assert.equal(f.calls.length,0);
});
