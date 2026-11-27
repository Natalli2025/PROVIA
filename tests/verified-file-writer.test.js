'use strict';
const {runStorageTransaction}=require('../src/server/storage-transaction');
const fixtureAuthId='99999999-9999-4999-8999-999999999999';
const test=require('node:test'),assert=require('node:assert/strict');
const {createVerifiedFileWriter}=require('../src/server/verified-file-writer');
const institutionId='22222222-2222-4222-8222-222222222222';
const deliveryId='33333333-3333-4333-8333-333333333333';
const userId='44444444-4444-4444-8444-444444444444';
const key=`instituicoes/${institutionId}/entregas/${deliveryId}/66666666-6666-4666-8666-666666666666.pdf`;
const args={deliveryId,userId,institutionId,name:'entrega.pdf',type:'application/pdf',size:123,provider:'SUPABASE_STORAGE',key};
test('persiste somente via INSERT SELECT com vinculo e entrega',async()=>{
 const repo=makeTestWriter({query:async(sql,values)=>{
  assert.match(sql,/INSERT INTO provia\.entrega_arquivos/);
  assert.match(sql,/p\.instituicao_id=\$3/);
  assert.match(sql,/ui\.status='ATIVO'/);
  assert.match(sql,/u\.auth_id=provia\.auth_usuario_id\(\)/);
  assert.match(sql,/NOT EXISTS/);
  assert.deepEqual(values,[deliveryId,userId,institutionId,'entrega.pdf','application/pdf',123,'SUPABASE_STORAGE',key]);
  return {command:'INSERT',rowCount:1,rows:[validPersistedRow()]};
 }});
 assert.equal((await repo.saveVerifiedFile(args)).id,validPersistedRow().id);
});
test('nega registro sem permissao ou duplicado',async()=>{
 const repo=makeTestWriter({query:async()=>({rows:[]})});
 await assert.rejects(()=>repo.saveVerifiedFile(args),/ACESSO_NEGADO_OU_ARQUIVO_DUPLICADO/);
});
test('nega chave de outra instituicao sem consultar SQL',async()=>{
 const repo=makeTestWriter({query:async()=>{throw Error('NAO_DEVE_CONSULTAR');}});
 await assert.rejects(()=>repo.saveVerifiedFile({...args,key:key.replace(institutionId,userId)}),/CHAVE_INVALIDA/);
});
test('nega provedor nao autorizado',async()=>{
 const repo=makeTestWriter({query:async()=>{throw Error('NAO_DEVE_CONSULTAR');}});
 await assert.rejects(()=>repo.saveVerifiedFile({...args,provider:'CLOUDFLARE_R2'}),/PROVEDOR_INVALIDO/);
});


function validPersistedRow() {
  return {
    id:'88888888-8888-4888-8888-888888888888',
    entrega_id:deliveryId,
    enviado_por_id:userId,
    nome_original:args.name,
    tipo_mime:args.type,
    tamanho_bytes:String(args.size),
    armazenamento_provedor:args.provider,
    armazenamento_chave:args.key
  };
}

for (const size of [123,'123']) {
  test(`aceita tamanho persistido valido: ${typeof size}`,async()=>{
    const row={...validPersistedRow(),tamanho_bytes:size};

    const repo=makeTestWriter({
      query:async()=>({
        command:'INSERT',rowCount:1,rows:[row]
      })
    });

    assert.deepEqual(await repo.saveVerifiedFile(args),row);
  });
}

const invalidFields=[
  ['id','file'],
  ['id',null],
  ['id',undefined],
  ['entrega_id',institutionId],
  ['enviado_por_id',institutionId],
  ['nome_original','outro.pdf'],
  ['tipo_mime','image/png'],
  ['armazenamento_provedor','CLOUDFLARE_R2'],
  ['armazenamento_chave','outra-chave'],
  ['tamanho_bytes',124],
  ['tamanho_bytes','124'],
  ['tamanho_bytes','0123'],
  ['tamanho_bytes','123.0'],
  ['tamanho_bytes',' 123'],
  ['tamanho_bytes',null],
  ['tamanho_bytes',true],
  ['tamanho_bytes',undefined],
  ['tamanho_bytes',NaN]
];

for (const [field,value] of invalidFields) {
  test(`nega persistencia divergente: ${field} ${String(value)}`,async()=>{
    const row={...validPersistedRow(),[field]:value};

    const repo=makeTestWriter({
      query:async()=>({
        command:'INSERT',rowCount:1,rows:[row]
      })
    });

    await assert.rejects(
      ()=>repo.saveVerifiedFile(args),
      /PERSISTENCIA_DIVERGENTE/
    );
  });
}

for (const result of [
  null,
  undefined,
  {},
  {rows:null},
  {rows:{}},
  {rows:[]},
  {rows:[{},{}]}
]) {
  test('nega resultado SQL sem registro unico',async()=>{
    const repo=makeTestWriter({
      query:async()=>result
    });

    await assert.rejects(
      ()=>repo.saveVerifiedFile(args),
      /ACESSO_NEGADO_OU_ARQUIVO_DUPLICADO/
    );
  });
}

for (const row of [null,undefined,[],true,'file',{}]) {
  test('nega registro persistido malformado',async()=>{
    const repo=makeTestWriter({
      query:async()=>({
        command:'INSERT',rowCount:1,rows:[row]
      })
    });

    await assert.rejects(
      ()=>repo.saveVerifiedFile(args),
      /PERSISTENCIA_DIVERGENTE/
    );
  });
}

for (const rowCount of [0,2,'1',true,null,undefined]) {
  test('nega contagem SQL divergente',async()=>{
    const repo=makeTestWriter({
      query:async()=>({
        command:'INSERT',rowCount,
        rows:[validPersistedRow()]
      })
    });

    await assert.rejects(
      ()=>repo.saveVerifiedFile(args),
      /PERSISTENCIA_DIVERGENTE/
    );
  });
}

for (const command of ['UPDATE','SELECT',null,undefined]) {
  test('nega comando SQL divergente',async()=>{
    const repo=makeTestWriter({
      query:async()=>({
        command,rowCount:1,
        rows:[validPersistedRow()]
      })
    });

    await assert.rejects(
      ()=>repo.saveVerifiedFile(args),
      /PERSISTENCIA_DIVERGENTE/
    );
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

const fixtureTokenHash='a'.repeat(64);

function makeTestWriter(mock) {
  const transactionalMock={
    async query(sql,values) {
      if (sql.includes('UPDATE provia.upload_tickets')) {
        return {
          command:'UPDATE',
          rowCount:1,
          rows:[{token_hash:values[0]}]
        };
      }

      return mock.query(sql,values);
    }
  };

  return {
    saveVerifiedFile(args) {
      return withRepositoryTransaction(
        transactionalMock,
        transaction=>
          createVerifiedFileWriter(transaction).saveVerifiedFile({
            tokenHash:fixtureTokenHash,
            ...args
          })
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
  test('writer rejeita contexto nao autorizado',()=>{
    assert.throws(
      ()=>createVerifiedFileWriter(invalid),
      /TRANSACAO_STORAGE_INATIVA/
    );
  });
}

test('writer rejeita repositorio de transacao encerrada',async()=>{
  let repo;
  let context;
  let calls=0;

  await withRepositoryTransaction({
    query:async()=>{calls++;return {};}
  },async transaction=>{
    context=transaction;
    repo=createVerifiedFileWriter(transaction);
  });

  assert.throws(
    ()=>createVerifiedFileWriter(context),
    /TRANSACAO_STORAGE_INATIVA/
  );

  await assert.rejects(
    ()=>repo.saveVerifiedFile(args),
    /TRANSACAO_STORAGE_INATIVA/
  );

  assert.equal(calls,0);
});

test('writer rejeita copia do contexto ativo',async()=>{
  await withRepositoryTransaction({
    query:async()=>{throw Error('SQL_INESPERADO');}
  },async transaction=>{
    assert.throws(
      ()=>createVerifiedFileWriter({...transaction}),
      /TRANSACAO_STORAGE_INATIVA/
    );
  });
});


for (const tokenHash of [
  undefined,null,'','invalid',
  'A'.repeat(64),123,{}
]) {
  test('writer bloqueia ticket ausente ou invalido sem SQL',async()=>{
    let calls=0;

    await assert.rejects(
      ()=>withRepositoryTransaction({
        query:async()=>{
          calls++;
          throw new Error('SQL_INESPERADO');
        }
      },transaction=>
        createVerifiedFileWriter(transaction).saveVerifiedFile({
          ...args,tokenHash
        })
      ),
      /TICKET_INVALIDO/
    );

    assert.equal(calls,0);
  });
}

for (const result of [
  null,
  undefined,
  {},
  {command:'UPDATE',rowCount:0,rows:[]},
  {command:'UPDATE',rowCount:2,rows:[
    {token_hash:fixtureTokenHash},
    {token_hash:fixtureTokenHash}
  ]},
  {command:'UPDATE',rowCount:1,rows:[
    {token_hash:'b'.repeat(64)}
  ]},
  {command:'INSERT',rowCount:1,rows:[
    {token_hash:fixtureTokenHash}
  ]},
  {command:'UPDATE',rowCount:1,rows:[
    Object.create({token_hash:fixtureTokenHash})
  ]}
]) {
  test('writer bloqueia consumo nao confirmado sem INSERT',async()=>{
    const calls=[];

    await assert.rejects(
      ()=>withRepositoryTransaction({
        query:async(sql)=>{
          calls.push(sql);
          return result;
        }
      },transaction=>
        createVerifiedFileWriter(transaction).saveVerifiedFile({
          ...args,tokenHash:fixtureTokenHash
        })
      ),
      /TICKET_INVALIDO_OU_EXPIRADO/
    );

    assert.equal(calls.length,1);
    assert.match(calls[0],/UPDATE provia\.upload_tickets/);
  });
}

test('writer vincula todos os metadados ao consumo',async()=>{
  const calls=[];

  await withRepositoryTransaction({
    async query(sql,values) {
      calls.push(sql.trim().split(/\s+/)[0]);

      if (sql.includes('UPDATE provia.upload_tickets')) {
        assert.deepEqual(values,[
          fixtureTokenHash,
          institutionId,
          deliveryId,
          userId,
          key,
          args.name,
          args.type,
          args.size
        ]);

        for (const predicate of [
          'token_hash=$1',
          'instituicao_id=$2',
          'entrega_id=$3',
          'usuario_id=$4',
          'armazenamento_chave=$5',
          'nome_original=$6',
          'tipo_mime=$7',
          'tamanho_bytes=$8',
          'consumido_em IS NULL',
          'expira_em>now()',
          'u.auth_id=provia.auth_usuario_id()'
        ]) {
          assert.ok(sql.includes(predicate),predicate);
        }

        return {
          command:'UPDATE',
          rowCount:1,
          rows:[{token_hash:fixtureTokenHash}]
        };
      }

      assert.match(sql,/INSERT INTO provia\.entrega_arquivos/);

      return {
        command:'INSERT',
        rowCount:1,
        rows:[validPersistedRow()]
      };
    }
  },transaction=>
    createVerifiedFileWriter(transaction).saveVerifiedFile({
      ...args,tokenHash:fixtureTokenHash
    })
  );

  assert.deepEqual(calls,['UPDATE','INSERT']);
});

test('writer rejeita reutilizacao simulada do ticket',async()=>{
  let updates=0;
  let inserts=0;

  const mock={
    async query(sql) {
      if (sql.includes('UPDATE provia.upload_tickets')) {
        updates++;

        return updates===1
          ? {
              command:'UPDATE',
              rowCount:1,
              rows:[{token_hash:fixtureTokenHash}]
            }
          : {
              command:'UPDATE',
              rowCount:0,
              rows:[]
            };
      }

      inserts++;

      return {
        command:'INSERT',
        rowCount:1,
        rows:[validPersistedRow()]
      };
    }
  };

  const operation=transaction=>
    createVerifiedFileWriter(transaction).saveVerifiedFile({
      ...args,tokenHash:fixtureTokenHash
    });

  await withRepositoryTransaction(mock,operation);

  await assert.rejects(
    ()=>withRepositoryTransaction(mock,operation),
    /TICKET_INVALIDO_OU_EXPIRADO/
  );

  assert.equal(updates,2);
  assert.equal(inserts,1);
});

test('writer bloqueia extensao divergente antes do consumo',async()=>{
  let calls=0;

  await assert.rejects(
    ()=>withRepositoryTransaction({
      query:async()=>{
        calls++;
        throw new Error('SQL_INESPERADO');
      }
    },transaction=>
      createVerifiedFileWriter(transaction).saveVerifiedFile({
        ...args,
        key:key.replace(/\.pdf$/,'.png'),
        tokenHash:fixtureTokenHash
      })
    ),
    /ARQUIVO_DIVERGENTE/
  );

  assert.equal(calls,0);
});

test('writer bloqueia nome nao normalizado antes do consumo',async()=>{
  let calls=0;

  await assert.rejects(
    ()=>withRepositoryTransaction({
      query:async()=>{
        calls++;
        throw new Error('SQL_INESPERADO');
      }
    },transaction=>
      createVerifiedFileWriter(transaction).saveVerifiedFile({
        ...args,
        name:' entrega.pdf ',
        tokenHash:fixtureTokenHash
      })
    ),
    /ARQUIVO_DIVERGENTE/
  );

  assert.equal(calls,0);
});
