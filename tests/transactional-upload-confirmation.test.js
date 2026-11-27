'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createTransactionalUploadConfirmation}=require('../src/server/transactional-upload-confirmation');
const institutionId='22222222-2222-4222-8222-222222222222';
const deliveryId='33333333-3333-4333-8333-333333333333';
const userId='44444444-4444-4444-8444-444444444444';
const key=`instituicoes/${institutionId}/entregas/${deliveryId}/66666666-6666-4666-8666-666666666666.pdf`;
const args={ctx:{verified:true,operation:'WRITE',authUserId:'99999999-9999-4999-8999-999999999999',institutionId,userId,allowedDeliveryIds:[deliveryId]},institutionId,deliveryId,key,file:{name:'trabalho.pdf',type:'application/pdf',size:123},ticket:'a'.repeat(64)};
function fixture({ticketRows=1,fileRows=1,head={ContentLength:123,ContentType:'application/pdf'}}={}) {
 const queries=[];let released=false;
 const client={query:async(sql,values)=>{
  queries.push({sql,values});

  if(sql===require('../src/server/db-role-guard').ROLE_GUARD_SQL)
    return {rows:[{seguro:true}]};

  if(sql.startsWith('SELECT set_config')) {
    assert.deepEqual(values,[args.ctx.authUserId]);
    return {
      command:'SELECT',rowCount:1,
      rows:[{auth_id:args.ctx.authUserId}]
    };
  }

  if(sql==='SET LOCAL ROLE provia_api')
    return {command:'SET',rowCount:null,rows:[]};
  if(sql.includes('UPDATE provia.upload_tickets')) return validTicketConsumption(ticketRows);
  if(sql.includes('INSERT INTO provia.entrega_arquivos')) return {command:'INSERT',rowCount:fileRows,rows:fileRows?[validPersistedRow()]:[]};
  return {command:sql,rowCount:null,rows:[]};
 },release:()=>{released=true;}};
 const flow=createTransactionalUploadConfirmation({pool:{connect:async()=>client},storage:{provider:'SUPABASE_STORAGE',head:async()=>head}});
 return {flow,queries,isReleased:()=>released};
}
test('confirma arquivo e consome ticket na mesma transacao',async()=>{
 const f=fixture();const result=await f.flow(args);
 assert.equal(result.id,validPersistedRow().id);
 assert.deepEqual(f.queries.map(q=>q.sql.trim().split(/\s+/)[0]),['BEGIN','SET','SELECT','SELECT','UPDATE','INSERT','COMMIT']);
 assert.equal(f.isReleased(),true);
});
test('ticket ausente reverte sem inserir metadados',async()=>{
 const f=fixture({ticketRows:0});
 await assert.rejects(()=>f.flow(args),/TICKET_INVALIDO_OU_EXPIRADO/);
 assert.deepEqual(f.queries.map(q=>q.sql.trim().split(/\s+/)[0]),['BEGIN','SET','SELECT','SELECT','UPDATE','ROLLBACK']);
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


function failureFixture({
  failAt=[],
  consumed=validTicketConsumption(),
  persisted={command:'INSERT',rowCount:1,rows:[validPersistedRow()]},
  transactionResults={},
  releaseFailure=false
}={}) {
  const calls=[];
  const releases=[];
  const errors={};

  for(const op of failAt)
    errors[op]=new Error(`SIMULATED_${op}_FAILURE`);

  const client={
    query:async(sql,values)=>{
      const op=sql===require('../src/server/db-role-guard').ROLE_GUARD_SQL
        ?'GUARD'
        :sql.startsWith('SELECT set_config')
          ?'IDENTITY'
          :sql.trim().split(/\s+/)[0];
      calls.push(op);

      if(errors[op]) throw errors[op];

      if(op==='SET')
        assert.equal(sql,'SET LOCAL ROLE provia_api');

      if(Object.hasOwn(transactionResults,op))
        return transactionResults[op];

      if(op==='GUARD')
        return {rows:[{seguro:true}]};

      if(op==='IDENTITY') {
        assert.deepEqual(values,[args.ctx.authUserId]);
        return {
          command:'SELECT',rowCount:1,
          rows:[{auth_id:args.ctx.authUserId}]
        };
      }

      if(op==='UPDATE') {
        assert.match(sql,/u\.auth_id=provia\.auth_usuario_id\(\)/);
        assert.match(sql,/u\.id=\$4/);
        assert.match(sql,/u\.status='ATIVO'/);
        assert.equal(values[3],args.ctx.userId);
        return consumed;
      }

      if(op==='INSERT') {
        assert.match(sql,/u\.auth_id=provia\.auth_usuario_id\(\)/);
        assert.equal(values[1],args.ctx.userId);
        return persisted;
      }

      if(Object.hasOwn(transactionResults,op))
        return transactionResults[op];

      return {command:op,rowCount:null,rows:[]};
    },

    release:(...values)=>{
      calls.push('RELEASE');
      releases.push(values);

      if(releaseFailure)
        throw new Error('SIMULATED_RELEASE_FAILURE');
    }
  };

  const flow=createTransactionalUploadConfirmation({
    pool:{
      connect:async()=>{
        calls.push('CONNECT');
        return client;
      }
    },
    storage:{
      provider:'SUPABASE_STORAGE',
      head:async()=>{
        calls.push('HEAD');
        return {
          ContentLength:123,
          ContentType:'application/pdf'
        };
      }
    }
  });

  return {flow,calls,releases,errors};
}

test('sucesso libera conexao saudavel uma unica vez',async()=>{
  const f=failureFixture();

  await f.flow(args);

  assert.deepEqual(f.calls,[
    'HEAD','CONNECT','BEGIN','SET','GUARD','IDENTITY','UPDATE',
    'INSERT','COMMIT','RELEASE'
  ]);

  assert.deepEqual(f.releases,[[]]);
});

test('falha BEGIN descarta conexao',async()=>{
  const f=failureFixture({failAt:['BEGIN']});

  await assert.rejects(
    ()=>f.flow(args),
    err=>err===f.errors.BEGIN
  );

  assert.deepEqual(f.calls,[
    'HEAD','CONNECT','BEGIN','RELEASE'
  ]);

  assert.deepEqual(f.releases,[[true]]);
});

for(const op of ['UPDATE','INSERT']) {
  test(`falha ${op} com rollback valido`,async()=>{
    const f=failureFixture({failAt:[op]});

    await assert.rejects(
      ()=>f.flow(args),
      err=>err===f.errors[op]
    );

    assert.equal(f.calls.includes('COMMIT'),false);

    assert.deepEqual(
      f.calls.slice(-2),
      ['ROLLBACK','RELEASE']
    );

    assert.deepEqual(f.releases,[[]]);
  });

  test(`falha ${op} e rollback descarta conexao`,async()=>{
    const f=failureFixture({
      failAt:[op,'ROLLBACK']
    });

    await assert.rejects(
      ()=>f.flow(args),
      err=>err===f.errors[op]
    );

    assert.deepEqual(
      f.calls.slice(-2),
      ['ROLLBACK','RELEASE']
    );

    assert.deepEqual(f.releases,[[true]]);
  });
}

for(const failAt of [
  ['COMMIT'],
  ['COMMIT','ROLLBACK']
]) {
  test(`falha ${failAt.join('+')} descarta conexao`,async()=>{
    const f=failureFixture({failAt});

    await assert.rejects(
      ()=>f.flow(args),
      err=>err===f.errors.COMMIT
    );

    assert.deepEqual(
      f.calls.slice(-3),
      ['COMMIT','ROLLBACK','RELEASE']
    );

    assert.deepEqual(f.releases,[[true]]);
  });
}

for(const consumed of [
  null,{}, {rowCount:0},
  {rowCount:2},{rowCount:'1'},
  {rowCount:true},{rowCount:undefined}
]) {
  test('resultado invalido impede INSERT e COMMIT',async()=>{
    const f=failureFixture({consumed});

    await assert.rejects(
      ()=>f.flow(args),
      /TICKET_INVALIDO_OU_EXPIRADO/
    );

    assert.deepEqual(f.calls,[
      'HEAD','CONNECT','BEGIN','SET','GUARD','IDENTITY',
      'UPDATE','ROLLBACK','RELEASE'
    ]);

    assert.deepEqual(f.releases,[[]]);
  });
}

test('falha de release preserva erro original',async()=>{
  const f=failureFixture({
    failAt:['INSERT','ROLLBACK'],
    releaseFailure:true
  });

  await assert.rejects(
    ()=>f.flow(args),
    err=>err===f.errors.INSERT
  );

  assert.deepEqual(f.releases,[[true]]);
});

test('falha de release apos commit nao e ocultada',async()=>{
  const f=failureFixture({
    releaseFailure:true
  });

  await assert.rejects(
    ()=>f.flow(args),
    /SIMULATED_RELEASE_FAILURE/
  );

  assert.equal(f.calls.includes('COMMIT'),true);
  assert.deepEqual(f.releases,[[]]);
});

test('extensao divergente bloqueia antes do storage',async()=>{
  const f=failureFixture();

  await assert.rejects(
    ()=>f.flow({
      ...args,
      key:args.key.replace(/\.pdf$/,'.png')
    }),
    /ARQUIVO_DIVERGENTE/
  );

  assert.deepEqual(f.calls,[]);
  assert.deepEqual(f.releases,[]);
});


function validPersistedRow() {
  return {
    id:'88888888-8888-4888-8888-888888888888',
    entrega_id:deliveryId,
    enviado_por_id:userId,
    nome_original:args.file.name,
    tipo_mime:args.file.type,
    tamanho_bytes:String(args.file.size),
    armazenamento_provedor:'SUPABASE_STORAGE',
    armazenamento_chave:key
  };
}

for (const [field,value] of [
  ['id','invalid'],
  ['entrega_id',institutionId],
  ['enviado_por_id',institutionId],
  ['nome_original','outro.pdf'],
  ['tipo_mime','image/png'],
  ['tamanho_bytes','999'],
  ['armazenamento_provedor','CLOUDFLARE_R2'],
  ['armazenamento_chave','invalid']
]) {
  test(`rollback antes do commit: ${field}`,async()=>{
    const f=failureFixture({
      persisted:{
        command:'INSERT',
        rowCount:1,
        rows:[{...validPersistedRow(),[field]:value}]
      }
    });

    await assert.rejects(
      ()=>f.flow(args),
      /PERSISTENCIA_DIVERGENTE/
    );

    assert.deepEqual(f.calls,[
      'HEAD','CONNECT','BEGIN','SET','GUARD','IDENTITY','UPDATE',
      'INSERT','ROLLBACK','RELEASE'
    ]);

    assert.deepEqual(f.releases,[[]]);
  });
}


function validTicketConsumption(rowCount=1) {
  return {
    command:'UPDATE',
    rowCount,
    rows:rowCount===1?[{
      token_hash:require('node:crypto')
        .createHash('sha256')
        .update(args.ticket)
        .digest('hex')
    }]:[]
  };
}

for (const [index,consumed] of [
  {...validTicketConsumption(),command:'SELECT'},
  {...validTicketConsumption(),command:undefined},
  {...validTicketConsumption(),rows:null},
  {...validTicketConsumption(),rows:[]},
  {...validTicketConsumption(),rows:[{},{}]},
  {...validTicketConsumption(),rows:[null]},
  {...validTicketConsumption(),rows:[{}]},
  {...validTicketConsumption(),rows:[{token_hash:'b'.repeat(64)}]},
  {...validTicketConsumption(),rows:[{token_hash:null}]},
  {...validTicketConsumption(),rows:[{token_hash:123}]}
].entries()) {
  test(`ticket divergente ${index+1} impede persistencia`,async()=>{
    const f=failureFixture({consumed});

    await assert.rejects(
      ()=>f.flow(args),
      /TICKET_INVALIDO_OU_EXPIRADO/
    );

    assert.deepEqual(f.calls,[
      'HEAD','CONNECT','BEGIN','SET','GUARD','IDENTITY',
      'UPDATE','ROLLBACK','RELEASE'
    ]);

    assert.deepEqual(f.releases,[[]]);
  });
}


function invalidTransactionResults(command) {
  const valid={command,rowCount:null,rows:[]};

  return [
    null,
    undefined,
    {},
    [],
    command,
    {...valid,command:'SELECT'},
    {...valid,command:undefined},
    {...valid,rowCount:0},
    {...valid,rowCount:1},
    {...valid,rowCount:undefined},
    {...valid,rows:null},
    {...valid,rows:{}},
    {...valid,rows:[{}]},
    Object.create(valid)
  ];
}

for(const [index,result] of
    invalidTransactionResults('BEGIN').entries()) {

  test(`BEGIN divergente ${index+1} bloqueia escrita`,async()=>{
    const f=failureFixture({
      transactionResults:{BEGIN:result}
    });

    await assert.rejects(
      ()=>f.flow(args),
      /TRANSACAO_BEGIN_NAO_CONFIRMADA/
    );

    assert.deepEqual(f.calls,[
      'HEAD','CONNECT','BEGIN','RELEASE'
    ]);

    assert.deepEqual(f.releases,[[true]]);
  });
}

for(const [index,result] of
    invalidTransactionResults('COMMIT').entries()) {

  test(`COMMIT divergente ${index+1} nao retorna sucesso`,async()=>{
    const f=failureFixture({
      transactionResults:{COMMIT:result}
    });

    await assert.rejects(
      ()=>f.flow(args),
      /TRANSACAO_COMMIT_NAO_CONFIRMADA/
    );

    assert.deepEqual(f.calls,[
      'HEAD','CONNECT','BEGIN','SET','GUARD','IDENTITY','UPDATE',
      'INSERT','COMMIT','ROLLBACK','RELEASE'
    ]);

    assert.deepEqual(f.releases,[[true]]);
  });
}

for(const [index,result] of
    invalidTransactionResults('ROLLBACK').entries()) {

  test(`ROLLBACK divergente ${index+1} descarta conexao`,async()=>{
    const f=failureFixture({
      failAt:['INSERT'],
      transactionResults:{ROLLBACK:result}
    });

    await assert.rejects(
      ()=>f.flow(args),
      err=>err===f.errors.INSERT
    );

    assert.deepEqual(f.calls,[
      'HEAD','CONNECT','BEGIN','SET','GUARD','IDENTITY','UPDATE',
      'INSERT','ROLLBACK','RELEASE'
    ]);

    assert.deepEqual(f.releases,[[true]]);
  });
}

test('COMMIT retornando ROLLBACK nao confirma arquivo',async()=>{
  const f=failureFixture({
    transactionResults:{
      COMMIT:{command:'ROLLBACK',rowCount:null,rows:[]}
    }
  });

  await assert.rejects(
    ()=>f.flow(args),
    /TRANSACAO_COMMIT_NAO_CONFIRMADA/
  );

  assert.deepEqual(f.releases,[[true]]);
});

test('COMMIT e ROLLBACK divergentes preservam falha original',async()=>{
  const f=failureFixture({
    transactionResults:{
      COMMIT:{},
      ROLLBACK:{}
    }
  });

  await assert.rejects(
    ()=>f.flow(args),
    /TRANSACAO_COMMIT_NAO_CONFIRMADA/
  );

  assert.deepEqual(f.releases,[[true]]);
});

test('falha de release nao mascara COMMIT divergente',async()=>{
  const f=failureFixture({
    transactionResults:{COMMIT:{}},
    releaseFailure:true
  });

  await assert.rejects(
    ()=>f.flow(args),
    /TRANSACAO_COMMIT_NAO_CONFIRMADA/
  );

  assert.deepEqual(f.releases,[[true]]);
});


for (const authUserId of [
  undefined,null,'','invalid',123
]) {
  test('identidade invalida bloqueia confirmacao antes do HEAD',async()=>{
    const f=failureFixture();

    await assert.rejects(
      ()=>f.flow({...args,ctx:{...args.ctx,authUserId}}),
      /IDENTIDADE_SQL_INVALIDA/
    );

    assert.deepEqual(f.calls,[]);
  });
}

test('identidade herdada nao autoriza confirmacao',async()=>{
  const f=failureFixture();
  const ctx=Object.create({authUserId:args.ctx.authUserId});

  Object.assign(ctx,args.ctx);
  delete ctx.authUserId;

  await assert.rejects(
    ()=>f.flow({...args,ctx}),
    /IDENTIDADE_SQL_INVALIDA/
  );

  assert.deepEqual(f.calls,[]);
});

test('contexto READ bloqueia confirmacao',async()=>{
  const f=failureFixture();

  await assert.rejects(
    ()=>f.flow({...args,ctx:{...args.ctx,operation:'READ'}}),
    /ACESSO/
  );

  assert.deepEqual(f.calls,[]);
});

for (const op of ['SET','GUARD','IDENTITY']) {
  test(`falha ${op} impede consumo e metadados`,async()=>{
    const f=failureFixture({failAt:[op]});

    await assert.rejects(
      ()=>f.flow(args),
      err=>err===f.errors[op]
    );

    assert.equal(f.calls.includes('UPDATE'),false);
    assert.equal(f.calls.includes('INSERT'),false);
    assert.equal(f.calls.includes('COMMIT'),false);
    assert.deepEqual(f.calls.slice(-2),['ROLLBACK','RELEASE']);
    assert.deepEqual(f.releases,[[]]);
  });
}

test('perfil inseguro impede consumo do ticket',async()=>{
  const f=failureFixture({
    transactionResults:{GUARD:{rows:[{seguro:false}]}}
  });

  await assert.rejects(
    ()=>f.flow(args),
    /PROVIA_DB_ROLE_UNSAFE/
  );

  assert.equal(f.calls.includes('UPDATE'),false);
  assert.equal(f.calls.includes('INSERT'),false);
  assert.deepEqual(f.calls.slice(-2),['ROLLBACK','RELEASE']);
});

test('identidade SQL divergente impede consumo do ticket',async()=>{
  const f=failureFixture({
    transactionResults:{
      IDENTITY:{
        command:'SELECT',rowCount:1,
        rows:[{auth_id:userId}]
      }
    }
  });

  await assert.rejects(
    ()=>f.flow(args),
    /IDENTIDADE_SQL_NAO_CONFIRMADA/
  );

  assert.equal(f.calls.includes('UPDATE'),false);
  assert.equal(f.calls.includes('INSERT'),false);
  assert.deepEqual(f.calls.slice(-2),['ROLLBACK','RELEASE']);
});

test('SET nao confirmado impede consumo do ticket',async()=>{
  const f=failureFixture({
    transactionResults:{SET:{}}
  });

  await assert.rejects(
    ()=>f.flow(args),
    /TRANSACAO_SET_NAO_CONFIRMADA/
  );

  assert.equal(f.calls.includes('UPDATE'),false);
  assert.deepEqual(f.calls.slice(-2),['ROLLBACK','RELEASE']);
});

test('objeto ausente impede abertura da transacao',async()=>{
  const f=fixture({head:null});

  await assert.rejects(
    ()=>f.flow(args),
    /ARQUIVO_DIVERGENTE/
  );

  assert.deepEqual(f.queries,[]);
});
