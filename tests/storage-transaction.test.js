'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');

const {
  runStorageTransaction
}=require('../src/server/storage-transaction');

const {
  ROLE_GUARD_SQL
}=require('../src/server/db-role-guard');

const authUserId='11111111-1111-4111-8111-111111111111';

function command(name) {
  return {command:name,rowCount:null,rows:[]};
}

function fixture({
  failAt=null,
  overrides={},
  rollbackFailure=false,
  releaseFailure=false
}={}) {
  const calls=[];

  const client={
    async query(sql,values) {
      let op;

      if (sql===ROLE_GUARD_SQL)
        op='GUARD';
      else if (sql.startsWith('SELECT set_config'))
        op='IDENTITY';
      else
        op=sql.split(' ')[0];

      calls.push(op);

      if (op===failAt ||
          (op==='ROLLBACK' && rollbackFailure))
        throw new Error(`FAIL_${op}`);

      if (Object.hasOwn(overrides,op))
        return overrides[op];

      if (op==='GUARD')
        return {rows:[{seguro:true}]};

      if (op==='IDENTITY') {
        assert.deepEqual(values,[authUserId]);

        assert.match(
          sql,
          /set_config\('app.usuario_auth_id',\$1,true\)/
        );

        return {
          command:'SELECT',
          rowCount:1,
          rows:[{auth_id:authUserId}]
        };
      }

      if (op==='SET')
        assert.equal(sql,'SET LOCAL ROLE provia_api');

      return command(op);
    },

    release(discard) {
      calls.push(discard?'DISCARD':'RELEASE');

      if (releaseFailure)
        throw new Error('FAIL_RELEASE');
    }
  };

  const pool={
    async connect() {
      calls.push('CONNECT');
      return client;
    }
  };

  const operation=async received=>{
    assert.notEqual(received,client);
    assert.equal(typeof received.query,'function');
    assert.equal(Object.isFrozen(received),true);
    calls.push('OPERATION');

    if (failAt==='OPERATION')
      throw new Error('FAIL_OPERATION');

    return {saved:true};
  };

  return {
    calls,
    args:{pool,authUserId,operation}
  };
}

test('transacao segura respeita ordem obrigatoria',async()=>{
  const f=fixture();

  assert.deepEqual(
    await runStorageTransaction(f.args),
    {saved:true}
  );

  assert.deepEqual(f.calls,[
    'CONNECT','BEGIN','SET','GUARD',
    'IDENTITY','OPERATION','COMMIT','RELEASE'
  ]);
});

for (const value of [
  null,undefined,'','invalid',123,{}
]) {
  test('nega identidade invalida antes da conexao',async()=>{
    const f=fixture();

    await assert.rejects(
      ()=>runStorageTransaction({
        ...f.args,authUserId:value
      }),
      /IDENTIDADE_SQL_INVALIDA/
    );

    assert.deepEqual(f.calls,[]);
  });
}

for (const step of [
  'BEGIN','SET','GUARD','IDENTITY','OPERATION','COMMIT'
]) {
  test(`falha controlada em ${step}`,async()=>{
    const f=fixture({failAt:step});

    await assert.rejects(
      ()=>runStorageTransaction(f.args),
      new RegExp(`FAIL_${step}`)
    );

    if (step==='BEGIN') {
      assert.deepEqual(f.calls,[
        'CONNECT','BEGIN','DISCARD'
      ]);
    } else {
      assert.ok(f.calls.includes('ROLLBACK'));

      assert.equal(
        f.calls.at(-1),
        step==='COMMIT'?'DISCARD':'RELEASE'
      );
    }

    if (step!=='COMMIT')
      assert.equal(f.calls.includes('COMMIT'),false);

    if (!['OPERATION','COMMIT'].includes(step))
      assert.equal(f.calls.includes('OPERATION'),false);
  });
}

for (const result of [
  {rows:[]},
  {rows:[{seguro:false}]},
  {rows:[{seguro:'true'}]},
  {rows:[{seguro:true},{seguro:true}]}
]) {
  test('nega perfil SQL inseguro',async()=>{
    const f=fixture({
      overrides:{GUARD:result}
    });

    await assert.rejects(
      ()=>runStorageTransaction(f.args),
      /PROVIA_DB_ROLE_UNSAFE/
    );

    assert.equal(f.calls.includes('OPERATION'),false);
    assert.equal(f.calls.includes('IDENTITY'),false);
    assert.equal(f.calls.includes('COMMIT'),false);
    assert.equal(f.calls.at(-2),'ROLLBACK');
  });
}

for (const result of [
  null,
  {},
  {command:'UPDATE',rowCount:1,rows:[{auth_id:authUserId}]},
  {command:'SELECT',rowCount:0,rows:[]},
  {command:'SELECT',rowCount:1,rows:[{}]},
  {command:'SELECT',rowCount:1,rows:[{auth_id:'outro'}]},
  {command:'SELECT',rowCount:1,rows:[null]},
  {command:'SELECT',rowCount:1,rows:[
    Object.create({auth_id:authUserId})
  ]}
]) {
  test('nega identidade SQL nao confirmada',async()=>{
    const f=fixture({
      overrides:{IDENTITY:result}
    });

    await assert.rejects(
      ()=>runStorageTransaction(f.args),
      /IDENTIDADE_SQL_NAO_CONFIRMADA/
    );

    assert.equal(f.calls.includes('OPERATION'),false);
    assert.equal(f.calls.includes('COMMIT'),false);
    assert.equal(f.calls.at(-2),'ROLLBACK');
  });
}

for (const step of ['BEGIN','SET','COMMIT']) {
  for (const result of [
    null,{},command('ROLLBACK'),
    {command:step,rowCount:1,rows:[]},
    {command:step,rowCount:null,rows:[{}]}
  ]) {
    test(`nega comando ${step} nao confirmado`,async()=>{
      const f=fixture({
        overrides:{[step]:result}
      });

      await assert.rejects(
        ()=>runStorageTransaction(f.args),
        new RegExp(`TRANSACAO_${step}_NAO_CONFIRMADA`)
      );

      if (step==='BEGIN' || step==='COMMIT')
        assert.equal(f.calls.at(-1),'DISCARD');

      if (step!=='COMMIT')
        assert.equal(f.calls.includes('OPERATION'),false);
    });
  }
}

test('rollback com falha descarta conexao',async()=>{
  const f=fixture({
    failAt:'OPERATION',
    rollbackFailure:true
  });

  await assert.rejects(
    ()=>runStorageTransaction(f.args),
    /FAIL_OPERATION/
  );

  assert.equal(f.calls.at(-1),'DISCARD');
});

test('rollback divergente descarta conexao',async()=>{
  const f=fixture({
    failAt:'OPERATION',
    overrides:{ROLLBACK:command('COMMIT')}
  });

  await assert.rejects(
    ()=>runStorageTransaction(f.args),
    /FAIL_OPERATION/
  );

  assert.equal(f.calls.at(-1),'DISCARD');
});

test('release nao mascara erro original',async()=>{
  const f=fixture({
    failAt:'OPERATION',
    releaseFailure:true
  });

  await assert.rejects(
    ()=>runStorageTransaction(f.args),
    /FAIL_OPERATION/
  );
});

test('falha de release apos commit impede retorno',async()=>{
  const f=fixture({releaseFailure:true});

  await assert.rejects(
    ()=>runStorageTransaction(f.args),
    /FAIL_RELEASE/
  );

  assert.equal(f.calls.at(-2),'COMMIT');
});


const storageCapabilityModule=require('../src/server/storage-transaction');

function capabilityFixture() {
  const calls=[];
  const identity='99999999-9999-4999-8999-999999999999';

  const client={
    async query(sql,values) {
      calls.push(sql);

      if (sql.includes('set_config')) {
        return {
          command:'SELECT',
          rowCount:1,
          rows:[{auth_id:values[0]}]
        };
      }

      if (sql.includes('pg_roles')) {
        return {rows:[{seguro:true}]};
      }

      if (sql==='SELECT 1') {
        return {
          command:'SELECT',
          rowCount:1,
          rows:[{value:1}]
        };
      }

      return {
        command:sql.trim().split(/\s+/)[0],
        rowCount:null,
        rows:[]
      };
    },

    release() {
      calls.push('RELEASE');
    }
  };

  const pool={
    async connect() {
      return client;
    }
  };

  return {
    calls,
    client,

    run(operation) {
      return storageCapabilityModule.runStorageTransaction({
        pool,
        authUserId:identity,
        operation
      });
    }
  };
}

test('capability rejeita cliente SQL bruto',()=>{
  const f=capabilityFixture();

  assert.throws(
    ()=>storageCapabilityModule.assertActiveStorageTransaction(f.client),
    /TRANSACAO_STORAGE_INATIVA/
  );

  assert.equal(f.calls.length,0);
});

test('capability rejeita contexto falsificado',()=>{
  const fake=Object.freeze({
    query:async()=>({})
  });

  assert.throws(
    ()=>storageCapabilityModule.assertActiveStorageTransaction(fake),
    /TRANSACAO_STORAGE_INATIVA/
  );
});

test('capability ativa permite consulta autorizada',async()=>{
  const f=capabilityFixture();

  await f.run(async transaction=>{
    storageCapabilityModule.assertActiveStorageTransaction(transaction);

    assert.notEqual(transaction,f.client);
    assert.equal(Object.isFrozen(transaction),true);
    assert.equal(transaction.release,undefined);

    const result=await transaction.query('SELECT 1');

    assert.equal(result.rowCount,1);
  });
});

test('capability expira depois do COMMIT',async()=>{
  const f=capabilityFixture();
  let captured;

  await f.run(async transaction=>{
    captured=transaction;
  });

  const before=f.calls.length;

  await assert.rejects(
    ()=>captured.query('SELECT 1'),
    /TRANSACAO_STORAGE_INATIVA/
  );

  assert.equal(f.calls.length,before);
});

test('capability expira depois do ROLLBACK',async()=>{
  const f=capabilityFixture();
  let captured;

  await assert.rejects(
    ()=>f.run(async transaction=>{
      captured=transaction;
      throw new Error('FALHA_SIMULADA');
    }),
    /FALHA_SIMULADA/
  );

  const before=f.calls.length;

  await assert.rejects(
    ()=>captured.query('SELECT 1'),
    /TRANSACAO_STORAGE_INATIVA/
  );

  assert.equal(f.calls.length,before);
  assert.ok(f.calls.includes('ROLLBACK'));
});

test('capability antiga nao revive com cliente reutilizado',async()=>{
  const f=capabilityFixture();
  let old;

  await f.run(async transaction=>{
    old=transaction;
  });

  await f.run(async transaction=>{
    assert.notEqual(old,transaction);

    await assert.rejects(
      ()=>old.query('SELECT 1'),
      /TRANSACAO_STORAGE_INATIVA/
    );

    await transaction.query('SELECT 1');
  });
});

test('capability clonada nao recebe autorizacao',async()=>{
  const f=capabilityFixture();

  await f.run(async transaction=>{
    const clone={...transaction};

    assert.throws(
      ()=>storageCapabilityModule.assertActiveStorageTransaction(clone),
      /TRANSACAO_STORAGE_INATIVA/
    );
  });
});

test('cliente ocupado rejeita transacao concorrente indevida',async()=>{
  const f=capabilityFixture();

  await f.run(async transaction=>{
    await assert.rejects(
      ()=>f.run(async()=>{
        throw new Error('OPERACAO_INESPERADA');
      }),
      /CLIENTE_SQL_EM_USO/
    );

    await transaction.query('SELECT 1');
  });

  assert.equal(
    f.calls.filter(value=>value==='BEGIN').length,
    1
  );

  assert.equal(
    f.calls.filter(value=>value==='RELEASE').length,
    1
  );
});
