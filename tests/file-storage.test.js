'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {validateFile,makeObjectKey}=require('../src/storage/file-policy');
const {prepareUpload,confirmUpload}=require('../src/storage/file-service');
const institutionId='11111111-1111-4111-8111-111111111111',deliveryId='22222222-2222-4222-8222-222222222222';
const ctx={verified:true,userId:'u1',institutionId,allowedDeliveryIds:[deliveryId]};
const file={name:'relatorio.pdf',type:'application/pdf',size:123};
test('aceita PDF de tamanho permitido',()=>assert.equal(validateFile(file).type,'application/pdf'));
test('rejeita executavel',()=>assert.throws(()=>validateFile({...file,type:'application/x-msdownload'}),/TIPO/));
test('rejeita arquivo acima de 20 MB',()=>assert.throws(()=>validateFile({...file,size:21*1024*1024}),/TAMANHO/));
test('gera chave isolada por instituicao e entrega',()=>assert.match(makeObjectKey({institutionId,deliveryId,type:file.type}),/^instituicoes\/.*\/entregas\/.*\.pdf$/));
test('nega contexto nao autenticado',async()=>assert.rejects(()=>prepareUpload({storage:{},ctx:{...ctx,verified:false},institutionId,deliveryId,file}),/ACESSO/));
test('prepara URL assinada com storage simulado',async()=>{
 const storage={presignUpload:async x=>{assert.equal(x.size,123);return 'https://example.invalid/upload';}};
 const result=await prepareUpload({storage,ctx,institutionId,deliveryId,file});
 assert.equal(result.expiresInSeconds,300);assert.ok(result.key.startsWith('instituicoes/'));
});
test('confirma somente apos HEAD e persistencia autorizada',async()=>{
 const key=makeObjectKey({institutionId,deliveryId,type:file.type});
 const storage={head:async()=>({ContentLength:123,ContentType:'application/pdf'})};
 const db={saveVerifiedFile:async x=>({id:'record-1',...x})};
 const result=await confirmUpload({storage,db,ctx,institutionId,deliveryId,file,key});
 assert.equal(result.provider,'CLOUDFLARE_R2');
});
test('rejeita tamanho divergente no storage',async()=>{
 const key=makeObjectKey({institutionId,deliveryId,type:file.type});
 await assert.rejects(()=>confirmUpload({storage:{head:async()=>({ContentLength:10,ContentType:'application/pdf'})},db:{},ctx,institutionId,deliveryId,file,key}),/DIVERGENTE/);
});

test('persiste provedor Supabase quando adaptador o informa',async()=>{
 const key=makeObjectKey({institutionId,deliveryId,type:file.type});
 const storage={provider:'SUPABASE_STORAGE',head:async()=>({ContentLength:123,ContentType:'application/pdf'})};
 const db={saveVerifiedFile:async x=>x};
 const result=await confirmUpload({storage,db,ctx,institutionId,deliveryId,file,key});
 assert.equal(result.provider,'SUPABASE_STORAGE');
});
test('nega confirmacao sem adaptador transacional',async()=>{
 const key=makeObjectKey({institutionId,deliveryId,type:file.type});
 const storage={provider:'SUPABASE_STORAGE',head:async()=>({ContentLength:123,ContentType:'application/pdf'})};
 await assert.rejects(()=>confirmUpload({storage,db:{},ctx,institutionId,deliveryId,file,key}),/PERSISTENCIA_NAO_CONFIGURADA/);
});
