'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {validateFile,makeObjectKey}=require('../src/storage/file-policy');
const {prepareUpload,confirmUpload}=require('../src/storage/file-service');
const institutionId='11111111-1111-4111-8111-111111111111',deliveryId='22222222-2222-4222-8222-222222222222';
const ctx={verified:true,operation:'WRITE',authUserId:'99999999-9999-4999-8999-999999999999',userId:'77777777-7777-4777-8777-777777777777',institutionId,allowedDeliveryIds:[deliveryId]};
const file={name:'relatorio.pdf',type:'application/pdf',size:123};
test('aceita PDF de tamanho permitido',()=>assert.equal(validateFile(file).type,'application/pdf'));
test('rejeita executavel',()=>assert.throws(()=>validateFile({...file,type:'application/x-msdownload'}),/TIPO/));
test('rejeita arquivo acima de 20 MB',()=>assert.throws(()=>validateFile({...file,size:21*1024*1024}),/TAMANHO/));
test('gera chave isolada por instituicao e entrega',()=>assert.match(makeObjectKey({institutionId,deliveryId,type:file.type}),/^instituicoes\/.*\/entregas\/.*\.pdf$/));
test('nega contexto nao autenticado',async()=>assert.rejects(()=>prepareUpload({storage:{},ctx:{...ctx,verified:false},institutionId,deliveryId,file}),/ACESSO/));
const crypto=require('node:crypto');

const fakeTicket='a'.repeat(64);

function uploadFixture(t,{rowCount=1,signFailure=false,divergence=null,failAt=null,invalidInsert=false}={}) {
  const calls=[];

  // Deterministic test fixture: no real token generation.
  t.mock.method(crypto,'randomBytes',()=>Buffer.alloc(32,170));

  const client={
    query:async(sql,values)=>{
      const op=sql===require('../src/server/db-role-guard').ROLE_GUARD_SQL
        ?'GUARD'
        :sql.startsWith('SELECT set_config')
          ?'IDENTITY'
          :sql.trim().split(/\s+/)[0];

      calls.push(op);

      if (op===failAt)
        throw new Error(`FAIL_${op}`);

      if (op==='GUARD')
        return {rows:[{seguro:true}]};

      if (op==='IDENTITY') {
        assert.deepEqual(values,[ctx.authUserId]);
        return {
          command:'SELECT',
          rowCount:1,
          rows:[{auth_id:ctx.authUserId}]
        };
      }

      if (op==='SET')
        assert.equal(sql,'SET LOCAL ROLE provia_api');

      if (op!=='INSERT')
        return {command:op,rowCount:null,rows:[]};

      if (invalidInsert)
        return {};

      assert.match(sql,/INSERT INTO provia\.upload_tickets/);
      assert.match(sql,/u\.auth_id=provia\.auth_usuario_id\(\)/);
      assert.equal(values[0],
        crypto.createHash('sha256').update(fakeTicket).digest('hex'));
      const persisted={
        token_hash:values[0],
        instituicao_id:values[1],
        entrega_id:values[2],
        usuario_id:values[3],
        armazenamento_chave:values[4],
        nome_original:values[5],
        tipo_mime:values[6],
        tamanho_bytes:String(values[7]),
        expira_em:new Date(values[8].getTime()),
        consumido_em:null
      };

      if (divergence)
        persisted[divergence[0]]=divergence[1];

      return {
        command:'INSERT',
        rowCount,
        rows:rowCount===1?[persisted]:[]
      };
    },

    release(discard) {
      calls.push(discard?'DISCARD':'RELEASE');

      if (failAt==='RELEASE')
        throw new Error('FAIL_RELEASE');
    }
  };

  const pool={
    async connect() {
      calls.push('CONNECT');

      if (failAt==='CONNECT')
        throw new Error('FAIL_CONNECT');

      return client;
    }
  };

  const storage={
    provider:'SUPABASE_STORAGE',
    uploadExpiresInSeconds:null,
    presignUpload:async()=>{
      calls.push('SIGN');
      if(signFailure) throw Error('SIGN_FAILED');
      return 'https://example.invalid/upload';
    }
  };

  return {calls,client,pool,storage};
}

test('persiste ticket antes de assinar URL',async t=>{
  const f=uploadFixture(t);
  const result=await prepareUpload({
    ...f,ctx,institutionId,deliveryId,file
  });
  assert.deepEqual(f.calls,['CONNECT','BEGIN','SET','GUARD','IDENTITY','INSERT','COMMIT','RELEASE','SIGN']);
  assert.equal(result.ticket,fakeTicket);
  assert.equal(result.expiresInSeconds,null);
  assert.ok(Number.isFinite(Date.parse(result.ticketExpiresAt)));
});

test('nega upload sem cliente persistente',async()=>{
  let signed=false;
  const storage={
    provider:'SUPABASE_STORAGE',
    presignUpload:async()=>{signed=true;}
  };
  await assert.rejects(()=>prepareUpload({
    storage,ctx,institutionId,deliveryId,file
  }),/TICKET_STORE_NAO_CONFIGURADO/);
  assert.equal(signed,false);
});

for(const rowCount of [0,2,null,'1',undefined]) {
  test(`nega persistencia invalida: ${rowCount}`,async t=>{
    const f=uploadFixture(t,{
      rowCount,
      invalidInsert:rowCount===undefined
    });

    await assert.rejects(()=>prepareUpload({
      ...f,ctx,institutionId,deliveryId,file
    }),/TICKET_PERSISTENCIA_FALHOU/);

    assert.deepEqual(f.calls,['CONNECT','BEGIN','SET','GUARD','IDENTITY','INSERT','ROLLBACK','RELEASE']);
  });
}

test('falha de assinatura nao retorna ticket ao cliente',async t=>{
  const f=uploadFixture(t,{signFailure:true});

  await assert.rejects(()=>prepareUpload({
    ...f,ctx,institutionId,deliveryId,file
  }),/SIGN_FAILED/);

  assert.deepEqual(f.calls,['CONNECT','BEGIN','SET','GUARD','IDENTITY','INSERT','COMMIT','RELEASE','SIGN']);
});

test('nega provedor sem confirmacao transacional',async()=>{
  await assert.rejects(()=>prepareUpload({
    storage:{provider:'CLOUDFLARE_R2'},
    ctx,institutionId,deliveryId,file
  }),/STORAGE_NAO_CONFIGURADO/);
});

function confirmationFixture({size=123,ticketRows=1}={}) {
  const calls=[];
  const key=makeObjectKey({
    institutionId,deliveryId,type:file.type
  });

  const storage={
    provider:'SUPABASE_STORAGE',
    head:async()=>{
      calls.push('HEAD');
      return {ContentLength:size,ContentType:file.type};
    }
  };

  const client={
    query:async(sql,values)=>{
      const op=sql===require('../src/server/db-role-guard').ROLE_GUARD_SQL
        ?'GUARD'
        :sql.startsWith('SELECT set_config')
          ?'IDENTITY'
          :sql.trim().split(/\s+/)[0];

      calls.push(op);

      if(op==='GUARD')
        return {rows:[{seguro:true}]};

      if(op==='IDENTITY') {
        assert.deepEqual(values,[ctx.authUserId]);
        return {
          command:'SELECT',rowCount:1,
          rows:[{auth_id:ctx.authUserId}]
        };
      }

      if(op==='SET')
        assert.equal(sql,'SET LOCAL ROLE provia_api');

      if(op==='UPDATE') return {
        command:'UPDATE',
        rowCount:ticketRows,
        rows:ticketRows===1?[{
          token_hash:crypto.createHash('sha256')
            .update(fakeTicket).digest('hex')
        }]:[]
      };
      if(op==='INSERT') return {
        command:'INSERT',
        rowCount:1,
        rows:[{
          id:'88888888-8888-4888-8888-888888888888',
          entrega_id:deliveryId,
          enviado_por_id:ctx.userId,
          nome_original:file.name,
          tipo_mime:file.type,
          tamanho_bytes:String(file.size),
          armazenamento_provedor:'SUPABASE_STORAGE',
          armazenamento_chave:key
        }]
      };
      return {command:op,rowCount:null,rows:[]};
    },
    release:()=>calls.push('RELEASE')
  };

  const pool={connect:async()=>client};

  return {calls,storage,pool,key};
}

test('confirmacao usa transacao obrigatoria',async()=>{
  const f=confirmationFixture();

  await confirmUpload({
    ...f,ctx,institutionId,deliveryId,file,ticket:fakeTicket
  });

  assert.deepEqual(f.calls,[
    'HEAD','BEGIN','SET','GUARD','IDENTITY','UPDATE','INSERT','COMMIT','RELEASE'
  ]);
});

test('nega confirmacao sem ticket antes do HEAD',async()=>{
  const f=confirmationFixture();

  await assert.rejects(()=>confirmUpload({
    ...f,ctx,institutionId,deliveryId,file
  }),/TICKET_INVALIDO/);

  assert.deepEqual(f.calls,[]);
});

test('nega caminho legado de persistencia direta',async()=>{
  const f=confirmationFixture();
  let saved=false;

  await assert.rejects(()=>confirmUpload({
    storage:f.storage,key:f.key,
    db:{saveVerifiedFile:async()=>{saved=true;}},
    ctx,institutionId,deliveryId,file,ticket:fakeTicket
  }),/CONFIRMACAO_NAO_CONFIGURADA/);

  assert.equal(saved,false);
  assert.deepEqual(f.calls,[]);
});

test('rejeita tamanho divergente antes da transacao',async()=>{
  const f=confirmationFixture({size:10});

  await assert.rejects(()=>confirmUpload({
    ...f,ctx,institutionId,deliveryId,file,ticket:fakeTicket
  }),/ARQUIVO_DIVERGENTE/);

  assert.deepEqual(f.calls,['HEAD']);
});

test('rejeita extensao divergente antes do HEAD',async()=>{
  const f=confirmationFixture();

  await assert.rejects(()=>confirmUpload({
    ...f,key:f.key.replace(/\.pdf$/,'.png'),
    ctx,institutionId,deliveryId,file,ticket:fakeTicket
  }),/ARQUIVO_DIVERGENTE/);

  assert.deepEqual(f.calls,[]);
});

test('ticket recusado impede registro de metadados',async()=>{
  const f=confirmationFixture({ticketRows:0});

  await assert.rejects(()=>confirmUpload({
    ...f,ctx,institutionId,deliveryId,file,ticket:fakeTicket
  }),/TICKET_INVALIDO_OU_EXPIRADO/);

  assert.deepEqual(f.calls,[
    'HEAD','BEGIN','SET','GUARD','IDENTITY','UPDATE','ROLLBACK','RELEASE'
  ]);
});


for (const [field,value] of [
  ['token_hash','b'.repeat(64)],
  ['instituicao_id',ctx.userId],
  ['entrega_id',ctx.userId],
  ['usuario_id',institutionId],
  ['armazenamento_chave','outra-chave'],
  ['nome_original','outro.pdf'],
  ['tipo_mime','image/png'],
  ['tamanho_bytes','0123'],
  ['expira_em',new Date(0)],
  ['consumido_em',new Date(0)]
]) {
  test(`persistencia divergente impede assinatura: ${field}`,async t=>{
    const f=uploadFixture(t,{
      divergence:[field,value]
    });

    await assert.rejects(
      ()=>prepareUpload({
        ...f,ctx,institutionId,deliveryId,file
      }),
      /TICKET_PERSISTENCIA_FALHOU/
    );

    assert.deepEqual(f.calls,['CONNECT','BEGIN','SET','GUARD','IDENTITY','INSERT','ROLLBACK','RELEASE']);
  });
}


for (const step of [
  'CONNECT','BEGIN','SET','GUARD',
  'IDENTITY','INSERT','COMMIT','RELEASE'
]) {
  test(`falha em ${step} impede assinatura de upload`,async t=>{
    const f=uploadFixture(t,{failAt:step});

    await assert.rejects(
      ()=>prepareUpload({
        ...f,ctx,institutionId,deliveryId,file
      }),
      new RegExp(`FAIL_${step}`)
    );

    assert.equal(f.calls.includes('SIGN'),false);

    if (step==='BEGIN' || step==='COMMIT')
      assert.equal(f.calls.at(-1),'DISCARD');

    if (['SET','GUARD','IDENTITY','INSERT'].includes(step))
      assert.equal(f.calls.at(-2),'ROLLBACK');
  });
}

for (const authUserId of [
  undefined,null,'','invalid',123
]) {
  test('identidade externa invalida impede emissao',async t=>{
    const f=uploadFixture(t);

    await assert.rejects(
      ()=>prepareUpload({
        ...f,
        ctx:{...ctx,authUserId},
        institutionId,deliveryId,file
      }),
      /IDENTIDADE_SQL_INVALIDA/
    );

    assert.deepEqual(f.calls,[]);
  });
}

test('cliente SQL direto nao substitui pool transacional',async t=>{
  const f=uploadFixture(t);

  await assert.rejects(
    ()=>prepareUpload({
      client:f.client,
      storage:f.storage,
      ctx,institutionId,deliveryId,file
    }),
    /TICKET_STORE_NAO_CONFIGURADO/
  );

  assert.deepEqual(f.calls,[]);
});

test('contexto READ impede emissao antes da conexao',async t=>{
  const f=uploadFixture(t);

  await assert.rejects(
    ()=>prepareUpload({
      ...f,
      ctx:{...ctx,operation:'READ'},
      institutionId,deliveryId,file
    }),
    /ACESSO/
  );

  assert.deepEqual(f.calls,[]);
});

test('assinatura ocorre somente apos commit e release',async t=>{
  const f=uploadFixture(t);

  f.storage.presignUpload=async()=>{
    assert.deepEqual(f.calls,[
      'CONNECT','BEGIN','SET','GUARD',
      'IDENTITY','INSERT','COMMIT','RELEASE'
    ]);

    f.calls.push('SIGN');

    return 'https://example.invalid/upload';
  };

  const result=await prepareUpload({
    ...f,ctx,institutionId,deliveryId,file
  });

  assert.equal(result.ticket,fakeTicket);
  assert.equal(f.calls.at(-1),'SIGN');
});


test('confirmUpload rejeita identidade invalida antes do HEAD',async()=>{
  const f=confirmationFixture();

  await assert.rejects(
    ()=>confirmUpload({
      ...f,
      ctx:{...ctx,authUserId:null},
      institutionId,deliveryId,file,ticket:fakeTicket
    }),
    /IDENTIDADE_SQL_INVALIDA/
  );

  assert.deepEqual(f.calls,[]);
});

test('confirmUpload rejeita contexto READ antes do HEAD',async()=>{
  const f=confirmationFixture();

  await assert.rejects(
    ()=>confirmUpload({
      ...f,
      ctx:{...ctx,operation:'READ'},
      institutionId,deliveryId,file,ticket:fakeTicket
    }),
    /ACESSO/
  );

  assert.deepEqual(f.calls,[]);
});
