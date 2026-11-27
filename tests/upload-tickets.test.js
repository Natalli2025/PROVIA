'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createUploadTicketService}=require('../src/server/upload-tickets');
const crypto=require('node:crypto');
const institutionId='22222222-2222-4222-8222-222222222222';
const deliveryId='33333333-3333-4333-8333-333333333333';
const userId='44444444-4444-4444-8444-444444444444';
const key=`instituicoes/${institutionId}/entregas/${deliveryId}/66666666-6666-4666-8666-666666666666.pdf`;
const ctx={verified:true,operation:'WRITE',institutionId,userId,allowedDeliveryIds:[deliveryId]};
const file={name:'trabalho.pdf',type:'application/pdf',size:123};
const args={ctx,institutionId,deliveryId,file,key};
test('ticket simulado e hash armazenado; uso unico',async t=>{
 t.mock.method(crypto,'randomBytes',()=>Buffer.alloc(32,170));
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
 assert.equal(issued.ticket,'a'.repeat(64));
 assert.equal(saved.tokenHash,
   crypto.createHash('sha256').update(issued.ticket).digest('hex'));
 assert.equal(issued.expiresAt,new Date(700000).toISOString());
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


function emissionFixture(t,{clock=()=>100000,material=Buffer.alloc(32,170)}={}) {
  const calls=[];
  let saved;

  t.mock.method(crypto,'randomBytes',size=>{
    calls.push('RANDOM');
    assert.equal(size,32);
    return material;
  });

  const service=createUploadTicketService({
    clock,
    ticketStore:{
      issue:async row=>{
        calls.push('INSERT');
        saved=row;
      },
      consumeOnce:async()=>{
        calls.push('CONSUME');
        return true;
      }
    }
  });

  return {service,calls,saved:()=>saved};
}

test('emissao valida possui exatamente 600 segundos',async t=>{
  const f=emissionFixture(t);
  const result=await f.service.issue(args);

  assert.deepEqual(f.calls,['RANDOM','INSERT']);
  assert.equal(result.ticket,'a'.repeat(64));
  assert.equal(f.saved().expiresAt.getTime(),700000);
  assert.equal(result.expiresAt,new Date(700000).toISOString());
  assert.equal(f.saved().institutionId,institutionId);
  assert.equal(f.saved().deliveryId,deliveryId);
  assert.equal(f.saved().userId,userId);
  assert.equal(f.saved().key,key);
  assert.equal(f.saved().name,file.name);
  assert.equal(f.saved().type,file.type);
  assert.equal(f.saved().size,file.size);
  assert.equal(Object.hasOwn(f.saved(),'ticket'),false);
});

for (const [index,value] of [
  NaN,Infinity,-Infinity,-1,1.5,
  '100000',null,undefined,true,{},
  8640000000000000,
  Number.MAX_SAFE_INTEGER
].entries()) {
  test(`relogio invalido ${index+1} bloqueia emissao`,async t=>{
    const f=emissionFixture(t,{clock:()=>value});

    await assert.rejects(
      ()=>f.service.issue(args),
      /RELOGIO_TICKET_INVALIDO/
    );

    assert.deepEqual(f.calls,[]);
  });
}

test('relogio nao funcional rejeitado na configuracao',()=>{
  assert.throws(
    ()=>createUploadTicketService({
      clock:123,
      ticketStore:{
        issue:async()=>{},
        consumeOnce:async()=>false
      }
    }),
    /RELOGIO_TICKET_INVALIDO/
  );
});

for (const [index,material] of [
  Buffer.alloc(0),
  Buffer.alloc(31),
  Buffer.alloc(33),
  'a'.repeat(64),
  new Uint8Array(32),
  null,
  {}
].entries()) {
  test(`material invalido ${index+1} impede INSERT`,async t=>{
    const f=emissionFixture(t,{material});

    await assert.rejects(
      ()=>f.service.issue(args),
      /MATERIAL_TICKET_INVALIDO/
    );

    assert.deepEqual(f.calls,['RANDOM']);
  });
}

test('extensao divergente bloqueia emissao antes da geracao',async t=>{
  const f=emissionFixture(t);

  await assert.rejects(
    ()=>f.service.issue({
      ...args,key:key.replace(/\.pdf$/,'.png')
    }),
    /ARQUIVO_DIVERGENTE/
  );

  assert.deepEqual(f.calls,[]);
});

test('extensao divergente bloqueia consumo',async t=>{
  const f=emissionFixture(t);

  await assert.rejects(
    ()=>f.service.consume({
      ...args,
      key:key.replace(/\.pdf$/,'.png'),
      ticket:'a'.repeat(64)
    }),
    /ARQUIVO_DIVERGENTE/
  );

  assert.deepEqual(f.calls,[]);
});

test('contexto READ nao pode emitir ticket',async t=>{
  const f=emissionFixture(t);

  await assert.rejects(
    ()=>f.service.issue({
      ...args,ctx:{...ctx,operation:'READ'}
    }),
    /ACESSO_NEGADO/
  );

  assert.deepEqual(f.calls,[]);
});

test('relogio invalido impede consumo',async t=>{
  const f=emissionFixture(t,{clock:()=>NaN});

  await assert.rejects(
    ()=>f.service.consume({
      ...args,ticket:'a'.repeat(64)
    }),
    /RELOGIO_TICKET_INVALIDO/
  );

  assert.deepEqual(f.calls,[]);
});
