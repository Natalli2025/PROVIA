'use strict';
const {runStorageTransaction}=require('../src/server/storage-transaction');
const fixtureAuthId='99999999-9999-4999-8999-999999999999';
const test=require('node:test'),assert=require('node:assert/strict');
const {createNeonUploadTicketStore}=require('../src/server/neon-upload-ticket-store');
const institutionId='22222222-2222-4222-8222-222222222222';
const deliveryId='33333333-3333-4333-8333-333333333333';
const userId='44444444-4444-4444-8444-444444444444';
const key=`instituicoes/${institutionId}/entregas/${deliveryId}/66666666-6666-4666-8666-666666666666.pdf`;
const row={tokenHash:'a'.repeat(64),institutionId,deliveryId,userId,key,name:'a.pdf',type:'application/pdf',size:123,expiresAt:new Date('2030-01-01T00:00:00Z'),now:new Date('2029-01-01T00:00:00Z')};
test('emite ticket persistente usando SQL parametrizado',async()=>{
 let count=0;
 const store=makeTestStore({query:async(sql,values)=>{count++;assert.match(sql,/INSERT INTO provia\.upload_tickets/);assert.equal(values[0],row.tokenHash);assert.equal(values[4],key);return validIssuance();}});
 await store.issue(row);assert.equal(count,1);
});
test('bloqueia consumo isolado sem executar SQL',async()=>{
 let count=0;
 const store=makeTestStore({
  query:async()=>{
   count++;
   throw Error('SQL_INESPERADO');
  }
 });

 await assert.rejects(
  ()=>store.consumeOnce(row),
  /CONSUMO_TRANSACIONAL_OBRIGATORIO/
 );

 await assert.rejects(
  ()=>store.consumeOnce(row),
  /CONSUMO_TRANSACIONAL_OBRIGATORIO/
 );

 assert.equal(count,0);
});
test('nega chave fora do escopo sem SQL',async()=>{
 const store=makeTestStore({query:async()=>{throw Error('NAO_DEVE_CONSULTAR');}});
 await assert.rejects(()=>store.issue({...row,key:key.replace(institutionId,userId)}),/CHAVE_INVALIDA/);
});
test('nega cliente ausente',()=>assert.throws(()=>createNeonUploadTicketStore({}),/TRANSACAO_STORAGE_INATIVA/));


for(const result of [
  null,undefined,{}, {rowCount:0},
  {rowCount:2},{rowCount:'1'}
]) {
  test('nega INSERT sem confirmacao exata',async()=>{
    const store=makeTestStore({
      query:async()=>result
    });

    await assert.rejects(
      ()=>store.issue(row),
      /TICKET_PERSISTENCIA_FALHOU/
    );
  });
}


const {isConfirmedTicketConsumption}=require('../src/server/neon-upload-ticket-store');

function validConsumption() {
  return {
    command:'UPDATE',
    rowCount:1,
    rows:[{token_hash:row.tokenHash}]
  };
}

test('confirma consumo somente com hash correspondente',()=>{
  assert.equal(
    isConfirmedTicketConsumption(validConsumption(),row.tokenHash),
    true
  );
});

const invalidConsumptionResults=[
  null,
  undefined,
  {},
  {...validConsumption(),command:'INSERT'},
  {...validConsumption(),command:undefined},
  {...validConsumption(),rowCount:0},
  {...validConsumption(),rowCount:2},
  {...validConsumption(),rowCount:'1'},
  {...validConsumption(),rowCount:true},
  {...validConsumption(),rows:null},
  {...validConsumption(),rows:{}},
  {...validConsumption(),rows:[]},
  {...validConsumption(),rows:[{},{}]},
  {...validConsumption(),rows:[null]},
  {...validConsumption(),rows:[[]]},
  {...validConsumption(),rows:['hash']},
  {...validConsumption(),rows:[{}]},
  {...validConsumption(),rows:[{token_hash:null}]},
  {...validConsumption(),rows:[{token_hash:'b'.repeat(64)}]},
  {...validConsumption(),rows:[{token_hash:'A'.repeat(64)}]},
  {...validConsumption(),rows:[{token_hash:row.tokenHash+' '}]},
  {...validConsumption(),rows:[Object.create({token_hash:row.tokenHash})]}
];

for (const [index,result] of invalidConsumptionResults.entries()) {
  test(`nega consumo divergente ${index+1}`,async()=>{
    assert.equal(
      isConfirmedTicketConsumption(result,row.tokenHash),
      false
    );

    const store=makeTestStore({
      query:async()=>result
    });

    await assert.rejects(
      ()=>store.consumeOnce(row),
      /CONSUMO_TRANSACIONAL_OBRIGATORIO/
    );
  });
}

for (const hash of [null,undefined,'','invalid','A'.repeat(64)]) {
  test('nega hash esperado invalido',()=>{
    assert.equal(
      isConfirmedTicketConsumption(validConsumption(),hash),
      false
    );
  });
}


function validIssuance() {
  return {
    command:'INSERT',
    rowCount:1,
    rows:[{
      token_hash:row.tokenHash,
      instituicao_id:row.institutionId,
      entrega_id:row.deliveryId,
      usuario_id:row.userId,
      armazenamento_chave:row.key,
      nome_original:row.name,
      tipo_mime:row.type,
      tamanho_bytes:String(row.size),
      expira_em:new Date(row.expiresAt.getTime()),
      consumido_em:null
    }]
  };
}

test('INSERT revalida autor, instituicao e vinculo ativo',async()=>{
  const store=makeTestStore({
    query:async(sql,values)=>{
      assert.match(sql,/INSERT INTO provia\.upload_tickets/);
      assert.match(sql,/i\.status='ATIVA'/);
      assert.match(sql,/u\.status='ATIVO'/);
      assert.match(sql,/u\.auth_id=provia\.auth_usuario_id\(\)/);
      assert.match(sql,/ui\.status='ATIVO'/);
      assert.match(sql,/e\.usuario_autor_id=u\.id/);
      assert.match(sql,/i\.id=\$2 AND e\.id=\$3/);
      assert.match(sql,/ui\.instituicao_id=i\.id/);
      assert.match(sql,/\$9::timestamptz>now\(\)/);
      assert.match(sql,/RETURNING token_hash/);

      assert.deepEqual(values,[
        row.tokenHash,row.institutionId,row.deliveryId,
        row.userId,row.key,row.name,row.type,
        row.size,row.expiresAt
      ]);

      return validIssuance();
    }
  });

  await store.issue(row);
});

test('aceita tamanho persistido numerico',async()=>{
  const result=validIssuance();
  result.rows[0].tamanho_bytes=row.size;

  const store=makeTestStore({
    query:async()=>result
  });

  await store.issue(row);
});

const issuanceDivergences=[
  ['token_hash','b'.repeat(64)],
  ['instituicao_id',userId],
  ['entrega_id',userId],
  ['usuario_id',institutionId],
  ['armazenamento_chave','outra-chave'],
  ['nome_original','outro.pdf'],
  ['tipo_mime','image/png'],
  ['tamanho_bytes',124],
  ['tamanho_bytes','0123'],
  ['tamanho_bytes','123.0'],
  ['tamanho_bytes',true],
  ['tamanho_bytes',null],
  ['expira_em',new Date(0)],
  ['expira_em',new Date(NaN)],
  ['expira_em',row.expiresAt.toISOString()],
  ['consumido_em',new Date(0)],
  ['consumido_em',undefined]
];

for (const [index,[field,value]] of issuanceDivergences.entries()) {
  test(`emissao divergente ${index+1}: ${field}`,async()=>{
    const result=validIssuance();
    result.rows[0][field]=value;

    const store=makeTestStore({
      query:async()=>result
    });

    await assert.rejects(
      ()=>store.issue(row),
      /TICKET_PERSISTENCIA_FALHOU/
    );
  });
}

for (const field of Object.keys(validIssuance().rows[0])) {
  test(`emissao rejeita campo ausente: ${field}`,async()=>{
    const result=validIssuance();
    delete result.rows[0][field];

    const store=makeTestStore({
      query:async()=>result
    });

    await assert.rejects(
      ()=>store.issue(row),
      /TICKET_PERSISTENCIA_FALHOU/
    );
  });
}

const malformedIssuances=[
  {...validIssuance(),command:'UPDATE'},
  {...validIssuance(),command:undefined},
  {...validIssuance(),rowCount:true},
  {...validIssuance(),rows:null},
  {...validIssuance(),rows:{}},
  {...validIssuance(),rows:[]},
  {...validIssuance(),rows:[{},{}]},
  {...validIssuance(),rows:[null]},
  {...validIssuance(),rows:[[]]},
  {...validIssuance(),rows:['ticket']},
  {...validIssuance(),rows:[Object.create(validIssuance().rows[0])]}
];

for (const [index,result] of malformedIssuances.entries()) {
  test(`retorno de emissao malformado ${index+1}`,async()=>{
    const store=makeTestStore({
      query:async()=>result
    });

    await assert.rejects(
      ()=>store.issue(row),
      /TICKET_PERSISTENCIA_FALHOU/
    );
  });
}

test('extensao divergente impede persistencia',async()=>{
  const store=makeTestStore({
    query:async()=>{throw Error('SQL_INESPERADO');}
  });

  await assert.rejects(
    ()=>store.issue({...row,key:key.replace(/\.pdf$/,'.png')}),
    /ARQUIVO_DIVERGENTE/
  );
});

test('nome nao normalizado impede persistencia',async()=>{
  const store=makeTestStore({
    query:async()=>{throw Error('SQL_INESPERADO');}
  });

  await assert.rejects(
    ()=>store.issue({...row,name:' a.pdf '}),
    /ARQUIVO_DIVERGENTE/
  );
});


for (const [index,input] of [
  undefined,
  null,
  {},
  row,
  {...row,tokenHash:'invalid'},
  {...row,now:new Date(NaN)},
  {...row,institutionId:userId},
  {...row,deliveryId:userId},
  {...row,userId:institutionId},
  {...row,key:'invalid'}
].entries()) {
  test(`bloqueia consumo alternativo ${index+1} sem SQL`,async()=>{
    let queries=0;

    const store=makeTestStore({
      query:async()=>{
        queries++;
        throw Error('SQL_INESPERADO');
      }
    });

    await assert.rejects(
      ()=>store.consumeOnce(input),
      /CONSUMO_TRANSACIONAL_OBRIGATORIO/
    );

    assert.equal(queries,0);
  });
}






function withRepositoryTransaction(mock,operation) {
  const client={
    async query(sql,values) {
      const normalized=sql.trim();
      if (['BEGIN','COMMIT','ROLLBACK'].includes(normalized))
        return {command:normalized,rowCount:null,rows:[]};

      if (normalized==='SET LOCAL ROLE provia_api')
        return {command:'SET',rowCount:null,rows:[]};

      if (normalized.includes('pg_catalog.pg_roles'))
        return {rows:[{seguro:true}]};

      if (normalized.includes('set_config'))
        return {
          command:'SELECT',
          rowCount:1,
          rows:[{auth_id:fixtureAuthId}]
        };

      return mock.query(sql,values);
    },
    release() {}
  };

  return runStorageTransaction({
    pool:{connect:async()=>client},
    authUserId:fixtureAuthId,
    operation
  });
}

function makeTestStore(mock) {
  return {
    issue(row) {
      return withRepositoryTransaction(mock,transaction=>
        createNeonUploadTicketStore(transaction).issue(row)
      );
    },
    consumeOnce(row) {
      return withRepositoryTransaction(mock,transaction=>
        createNeonUploadTicketStore(transaction).consumeOnce(row)
      );
    }
  };
}

for (const invalid of [
  null,
  undefined,
  {},
  {query:async()=>{}},
  Object.freeze({query:async()=>{}})
]) {
  test('ticket rejeita contexto nao autorizado',()=>{
    assert.throws(
      ()=>createNeonUploadTicketStore(invalid),
      /TRANSACAO_STORAGE_INATIVA/
    );
  });
}

test('ticket rejeita repositorio de transacao encerrada',async()=>{
  let store;
  let context;
  let calls=0;

  await withRepositoryTransaction({
    query:async()=>{calls++;return validIssuance();}
  },async transaction=>{
    context=transaction;
    store=createNeonUploadTicketStore(transaction);
  });

  assert.throws(
    ()=>createNeonUploadTicketStore(context),
    /TRANSACAO_STORAGE_INATIVA/
  );

  await assert.rejects(
    ()=>store.issue(row),
    /TRANSACAO_STORAGE_INATIVA/
  );

  assert.equal(calls,0);
});

test('ticket rejeita copia do contexto ativo',async()=>{
  await withRepositoryTransaction({
    query:async()=>{throw Error('SQL_INESPERADO');}
  },async transaction=>{
    assert.throws(
      ()=>createNeonUploadTicketStore({...transaction}),
      /TRANSACAO_STORAGE_INATIVA/
    );
  });
});
