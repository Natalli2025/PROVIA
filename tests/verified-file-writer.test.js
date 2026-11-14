'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createVerifiedFileWriter}=require('../src/server/verified-file-writer');
const institutionId='22222222-2222-4222-8222-222222222222';
const deliveryId='33333333-3333-4333-8333-333333333333';
const userId='44444444-4444-4444-8444-444444444444';
const key=`instituicoes/${institutionId}/entregas/${deliveryId}/66666666-6666-4666-8666-666666666666.pdf`;
const args={deliveryId,userId,institutionId,name:'entrega.pdf',type:'application/pdf',size:123,provider:'SUPABASE_STORAGE',key};
test('persiste somente via INSERT SELECT com vinculo e entrega',async()=>{
 const repo=createVerifiedFileWriter({query:async(sql,values)=>{
  assert.match(sql,/INSERT INTO provia\.entrega_arquivos/);
  assert.match(sql,/p\.instituicao_id=\$3/);
  assert.match(sql,/ui\.status='ATIVO'/);
  assert.match(sql,/NOT EXISTS/);
  assert.deepEqual(values,[deliveryId,userId,institutionId,'entrega.pdf','application/pdf',123,'SUPABASE_STORAGE',key]);
  return {rows:[{id:'ok'}]};
 }});
 assert.equal((await repo.saveVerifiedFile(args)).id,'ok');
});
test('nega registro sem permissao ou duplicado',async()=>{
 const repo=createVerifiedFileWriter({query:async()=>({rows:[]})});
 await assert.rejects(()=>repo.saveVerifiedFile(args),/ACESSO_NEGADO_OU_ARQUIVO_DUPLICADO/);
});
test('nega chave de outra instituicao sem consultar SQL',async()=>{
 const repo=createVerifiedFileWriter({query:async()=>{throw Error('NAO_DEVE_CONSULTAR');}});
 await assert.rejects(()=>repo.saveVerifiedFile({...args,key:key.replace(institutionId,userId)}),/CHAVE_INVALIDA/);
});
test('nega provedor nao autorizado',async()=>{
 const repo=createVerifiedFileWriter({query:async()=>{throw Error('NAO_DEVE_CONSULTAR');}});
 await assert.rejects(()=>repo.saveVerifiedFile({...args,provider:'CLOUDFLARE_R2'}),/PROVEDOR_INVALIDO/);
});
