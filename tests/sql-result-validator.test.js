'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  isValidSqlResult,
  assertSqlResult
} = require('../src/server/sql-result-validator');

const selectOptions = Object.freeze({
  command: 'SELECT',
  rowCount: 1,
  requiredFields: ['id']
});

function validResult() {
  return {
    command: 'SELECT',
    rowCount: 1,
    rows: [{ id: 'registro-1' }]
  };
}

function rejectsResult(result, options = selectOptions) {
  assert.equal(
    isValidSqlResult(result, options),
    false
  );

  assert.throws(
    () => assertSqlResult(result, options),
    { message: 'RETORNO_SQL_INVALIDO' }
  );
}

test('SELECT valido com um registro', () => {
  const result = validResult();

  assert.equal(
    isValidSqlResult(result, selectOptions),
    true
  );

  assert.equal(
    assertSqlResult(result, selectOptions),
    result
  );
});

test('SELECT valido sem registros', () => {
  assert.equal(isValidSqlResult({
    command: 'SELECT',
    rowCount: 0,
    rows: []
  }, {
    command: 'SELECT',
    rowCount: 0
  }), true);
});

for (const command of [
  'INSERT', 'UPDATE', 'DELETE'
]) {
  test(`${command} com RETURNING valido`, () => {
    assert.equal(isValidSqlResult({
      command,
      rowCount: 1,
      rows: [{ id: 'registro-1' }]
    }, {
      command,
      rowCount: 1,
      requiredFields: ['id']
    }), true);
  });
}

for (const command of [
  'BEGIN', 'COMMIT', 'ROLLBACK', 'SET'
]) {
  test(`${command} valido`, () => {
    assert.equal(isValidSqlResult({
      command,
      rowCount: null,
      rows: []
    }, {
      command,
      rowCount: null
    }), true);
  });

  test(`${command} rejeita registros`, () => {
    rejectsResult({
      command,
      rowCount: null,
      rows: [{}]
    }, {
      command,
      rowCount: null
    });
  });

  test(`${command} rejeita rowCount numerico`, () => {
    rejectsResult({
      command,
      rowCount: 0,
      rows: []
    }, {
      command,
      rowCount: 0
    });
  });
}

const invalidResults = [
  ['undefined', undefined],
  ['null', null],
  ['string', 'SELECT'],
  ['numero', 1],
  ['booleano', true],
  ['array', []],
  ['objeto vazio', {}],
  ['comando ausente', {
    rowCount: 1,
    rows: [{ id: 'a' }]
  }],
  ['rowCount ausente', {
    command: 'SELECT',
    rows: [{ id: 'a' }]
  }],
  ['rows ausente', {
    command: 'SELECT',
    rowCount: 1
  }],
  ['comando divergente', {
    ...validResult(),
    command: 'UPDATE'
  }],
  ['comando em minusculas', {
    ...validResult(),
    command: 'select'
  }],
  ['rowCount string', {
    ...validResult(),
    rowCount: '1'
  }],
  ['rowCount negativo', {
    ...validResult(),
    rowCount: -1
  }],
  ['rowCount fracionario', {
    ...validResult(),
    rowCount: 1.5
  }],
  ['rowCount NaN', {
    ...validResult(),
    rowCount: NaN
  }],
  ['rowCount infinito', {
    ...validResult(),
    rowCount: Infinity
  }],
  ['rows nulo', {
    ...validResult(),
    rows: null
  }],
  ['rows semelhante a array', {
    ...validResult(),
    rows: { 0: { id: 'a' }, length: 1 }
  }],
  ['rows vazio divergente', {
    ...validResult(),
    rows: []
  }],
  ['rows excedente', {
    ...validResult(),
    rows: [{ id: 'a' }, { id: 'b' }]
  }],
  ['array esparso', {
    ...validResult(),
    rows: new Array(1)
  }],
  ['registro nulo', {
    ...validResult(),
    rows: [null]
  }],
  ['registro indefinido', {
    ...validResult(),
    rows: [undefined]
  }],
  ['registro string', {
    ...validResult(),
    rows: ['a']
  }],
  ['registro numerico', {
    ...validResult(),
    rows: [1]
  }],
  ['registro array', {
    ...validResult(),
    rows: [[]]
  }],
  ['campo obrigatorio ausente', {
    ...validResult(),
    rows: [{}]
  }],
  ['retorno inteiramente herdado',
    Object.create(validResult())
  ],
  ['campo obrigatorio herdado', {
    ...validResult(),
    rows: [Object.create({ id: 'a' })]
  }]
];

for (const [name, result] of invalidResults) {
  test(`rejeita ${name}`, () => {
    rejectsResult(result);
  });
}

for (const field of [
  'command', 'rowCount', 'rows'
]) {
  test(`rejeita propriedade herdada: ${field}`, () => {
    const result = validResult();
    const value = result[field];

    delete result[field];

    Object.setPrototypeOf(result, {
      [field]: value
    });

    rejectsResult(result);
  });

  test(`rejeita getter sem executar: ${field}`, () => {
    const result = validResult();
    let calls = 0;

    Object.defineProperty(result, field, {
      get() {
        calls++;
        throw new Error('GETTER_EXECUTADO');
      }
    });

    rejectsResult(result);
    assert.equal(calls, 0);
  });
}

test('rejeita getter em campo obrigatorio', () => {
  let calls = 0;

  const row = {};

  Object.defineProperty(row, 'id', {
    get() {
      calls++;
      return 'registro-1';
    }
  });

  rejectsResult({
    ...validResult(),
    rows: [row]
  });

  assert.equal(calls, 0);
});

test('rejeita getter em indice do array', () => {
  let calls = 0;
  const rows = [];

  Object.defineProperty(rows, '0', {
    get() {
      calls++;
      return { id: 'a' };
    }
  });

  rejectsResult({
    ...validResult(),
    rows
  });

  assert.equal(calls, 0);
});

test('rejeita indice herdado no array', () => {
  const rows = new Array(1);
  const prototype = Object.create(Array.prototype);

  Object.defineProperty(prototype, '0', {
    value: { id: 'a' }
  });

  Object.setPrototypeOf(rows, prototype);

  rejectsResult({
    ...validResult(),
    rows
  });
});

const invalidOptions = [
  undefined,
  null,
  [],
  {},
  { command: 'DROP', rowCount: 1 },
  { command: 'SELECT' },
  { command: 'SELECT', rowCount: null },
  { command: 'SELECT', rowCount: -1 },
  { command: 'SELECT', rowCount: 1.5 },
  { command: 'SELECT', rowCount: '1' },
  {
    command: 'SELECT',
    rowCount: Number.MAX_SAFE_INTEGER + 1
  },
  {
    command: 'SELECT',
    rowCount: 1,
    requiredFields: null
  },
  {
    command: 'SELECT',
    rowCount: 1,
    requiredFields: 'id'
  },
  {
    command: 'SELECT',
    rowCount: 1,
    requiredFields: [1]
  },
  {
    command: 'SELECT',
    rowCount: 1,
    requiredFields: ['']
  },
  {
    command: 'SELECT',
    rowCount: 1,
    requiredFields: new Array(1)
  },
  Object.create(selectOptions)
];

for (const [index, options] of invalidOptions.entries()) {
  test(`rejeita configuracao invalida ${index + 1}`, () => {
    assert.equal(
      isValidSqlResult(validResult(), options),
      false
    );

    assert.throws(
      () => assertSqlResult(validResult(), options),
      { message: 'RETORNO_SQL_INVALIDO' }
    );
  });
}

test('rejeita proxy com erro estrutural', () => {
  const result = new Proxy(validResult(), {
    getOwnPropertyDescriptor() {
      throw new Error('ERRO_INTERNO');
    }
  });

  rejectsResult(result);
});

test('aceita objeto sem prototipo', () => {
  const row = Object.assign(
    Object.create(null),
    { id: 'registro-1' }
  );

  const result = Object.assign(
    Object.create(null),
    {
      command: 'SELECT',
      rowCount: 1,
      rows: [row]
    }
  );

  assert.equal(
    isValidSqlResult(result, selectOptions),
    true
  );
});

test('aceita retorno congelado', () => {
  const result = Object.freeze({
    command: 'SELECT',
    rowCount: 1,
    rows: Object.freeze([
      Object.freeze({ id: 'registro-1' })
    ])
  });

  assert.equal(
    isValidSqlResult(result, selectOptions),
    true
  );
});

test('validador estrutural nao altera valores', () => {
  const result = validResult();
  const before = JSON.stringify(result);

  assertSqlResult(result, selectOptions);

  assert.equal(JSON.stringify(result), before);
});

test('aceita campo proprio nulo estruturalmente', () => {
  const result = {
    ...validResult(),
    rows: [{ id: null }]
  };

  assert.equal(
    isValidSqlResult(result, selectOptions),
    true
  );
});

test('rejeita campos obrigatorios em transacao', () => {
  rejectsResult({
    command: 'BEGIN',
    rowCount: null,
    rows: []
  }, {
    command: 'BEGIN',
    rowCount: null,
    requiredFields: ['id']
  });
});

test('rejeita escrita sem RETURNING neste contrato', () => {
  rejectsResult({
    command: 'UPDATE',
    rowCount: 1,
    rows: []
  }, {
    command: 'UPDATE',
    rowCount: 1
  });
});

test('exportacoes do modulo sao congeladas', () => {
  assert.equal(Object.isFrozen(
    require('../src/server/sql-result-validator')
  ), true);
});


test('R02 rejeita requiredFields herdado',()=>{
  const options=Object.assign(
    Object.create({requiredFields:['id']}),
    {command:'SELECT',rowCount:1}
  );

  rejectsResult(validResult(),options);
});

test('R02 rejeita getter requiredFields sem executar',()=>{
  let calls=0;

  const options={command:'SELECT',rowCount:1};

  Object.defineProperty(options,'requiredFields',{
    get(){
      calls++;
      return ['id'];
    }
  });

  rejectsResult(validResult(),options);
  assert.equal(calls,0);
});

for (const field of ['command','rowCount']) {
  test(`R02 rejeita getter de configuracao ${field}`,()=>{
    let calls=0;
    const options={...selectOptions};

    Object.defineProperty(options,field,{
      get(){
        calls++;
        return selectOptions[field];
      }
    });

    rejectsResult(validResult(),options);
    assert.equal(calls,0);
  });
}

test('R02 every sobrescrito nao permite ignorar campo',()=>{
  let calls=0;
  const fields=['id'];

  fields.every=()=>{
    calls++;
    return true;
  };

  rejectsResult({
    ...validResult(),
    rows:[{}]
  },{
    ...selectOptions,
    requiredFields:fields
  });

  assert.equal(calls,0);
});

test('R02 every sobrescrito nao aceita campo numerico',()=>{
  let calls=0;
  const fields=[123];

  fields.every=()=>{
    calls++;
    return true;
  };

  rejectsResult(validResult(),{
    ...selectOptions,
    requiredFields:fields
  });

  assert.equal(calls,0);
});

test('R02 getter every nao e executado',()=>{
  let calls=0;
  const fields=['id'];

  Object.defineProperty(fields,'every',{
    get(){
      calls++;
      throw new Error('GETTER_EXECUTADO');
    }
  });

  assert.equal(isValidSqlResult(validResult(),{
    ...selectOptions,
    requiredFields:fields
  }),true);

  assert.equal(calls,0);
});

test('R02 rejeita getter em indice requiredFields',()=>{
  let calls=0;
  const fields=[];

  Object.defineProperty(fields,'0',{
    get(){
      calls++;
      return 'id';
    }
  });

  rejectsResult(validResult(),{
    ...selectOptions,
    requiredFields:fields
  });

  assert.equal(calls,0);
});

test('R02 rejeita indice herdado em requiredFields',()=>{
  const fields=new Array(1);
  const prototype=Object.create(Array.prototype);

  Object.defineProperty(prototype,'0',{
    value:'id'
  });

  Object.setPrototypeOf(fields,prototype);

  rejectsResult(validResult(),{
    ...selectOptions,
    requiredFields:fields
  });
});

for (const fields of [
  ['id','id'],
  [' '],
  [' id'],
  ['id ']
]) {
  test(`R02 rejeita campos invalidos ${JSON.stringify(fields)}`,()=>{
    rejectsResult(validResult(),{
      ...selectOptions,
      requiredFields:fields
    });
  });
}

test('R02 rejeita Proxy no resultado',()=>{
  let calls=0;

  const result=new Proxy(validResult(),{
    getOwnPropertyDescriptor(target,key){
      calls++;
      return Reflect.getOwnPropertyDescriptor(target,key);
    }
  });

  rejectsResult(result);
  assert.equal(calls,0);
});

test('R02 rejeita Proxy na configuracao',()=>{
  rejectsResult(validResult(),new Proxy(
    {...selectOptions},{}
  ));
});

test('R02 rejeita Proxy nos registros',()=>{
  rejectsResult({
    ...validResult(),
    rows:new Proxy([{id:'a'}],{})
  });
});

test('R02 rejeita Proxy no registro individual',()=>{
  rejectsResult({
    ...validResult(),
    rows:[new Proxy({id:'a'},{})]
  });
});

test('R02 rejeita Proxy nos campos obrigatorios',()=>{
  rejectsResult(validResult(),{
    ...selectOptions,
    requiredFields:new Proxy(['id'],{})
  });
});

test('R02 rejeita Proxy revogado',()=>{
  const {proxy,revoke}=Proxy.revocable(
    validResult(),{}
  );

  revoke();
  rejectsResult(proxy);
});

test('R02 rejeita quantidade divergente em array grande',()=>{
  rejectsResult({
    ...validResult(),
    rows:new Array(4294967295)
  });
});

test('R02 aceita multiplos campos proprios validos',()=>{
  assert.equal(isValidSqlResult({
    command:'SELECT',
    rowCount:1,
    rows:[{id:'a',status:'ATIVO'}]
  },{
    command:'SELECT',
    rowCount:1,
    requiredFields:['id','status']
  }),true);
});

test('R02 rejeita segundo campo obrigatorio ausente',()=>{
  rejectsResult(validResult(),{
    ...selectOptions,
    requiredFields:['id','status']
  });
});

test('R02 aceita configuracao sem prototipo',()=>{
  const options=Object.assign(
    Object.create(null),
    selectOptions
  );

  assert.equal(
    isValidSqlResult(validResult(),options),
    true
  );
});

test('R02 aceita configuracao congelada',()=>{
  const options=Object.freeze({
    command:'SELECT',
    rowCount:1,
    requiredFields:Object.freeze(['id'])
  });

  assert.equal(
    isValidSqlResult(validResult(),options),
    true
  );
});


test('R03 bloqueia Proxy no prototipo das opcoes',()=>{
  let calls=0;
  const prototype=new Proxy({},{
    has(){
      calls++;
      return false;
    },
    getOwnPropertyDescriptor(){
      calls++;
      return undefined;
    },
    getPrototypeOf(){
      calls++;
      return null;
    }
  });

  const options=Object.assign(
    Object.create(prototype),
    {command:'SELECT',rowCount:1}
  );

  rejectsResult(validResult(),options);
  assert.equal(calls,0);
});

test('R03 bloqueia Proxy no prototipo do resultado',()=>{
  let calls=0;
  const result=validResult();

  Object.setPrototypeOf(result,new Proxy({},{
    getPrototypeOf(){
      calls++;
      return null;
    }
  }));

  rejectsResult(result);
  assert.equal(calls,0);
});

test('R03 bloqueia Proxy no prototipo do registro',()=>{
  const row={id:'a'};
  Object.setPrototypeOf(row,new Proxy({},{}));

  rejectsResult({...validResult(),rows:[row]});
});

test('R03 bloqueia Proxy no prototipo do array',()=>{
  const rows=[{id:'a'}];
  Object.setPrototypeOf(rows,new Proxy([],{}));

  rejectsResult({...validResult(),rows});
});

test('R03 bloqueia Proxy no prototipo dos campos',()=>{
  const fields=['id'];
  Object.setPrototypeOf(fields,new Proxy([],{}));

  rejectsResult(validResult(),{
    ...selectOptions,
    requiredFields:fields
  });
});

test('R03 rejeita cadeia excessiva de prototipos',()=>{
  let prototype=null;

  for(let index=0;index<70;index++){
    prototype=Object.create(prototype);
  }

  const result=Object.assign(
    Object.create(prototype),
    validResult()
  );

  rejectsResult(result);
});

test('R03 rejeita quantidade acima do limite',()=>{
  rejectsResult({
    command:'SELECT',
    rowCount:10001,
    rows:new Array(10001)
  },{
    command:'SELECT',
    rowCount:10001
  });
});

test('R03 aceita exatamente o limite de registros',()=>{
  const rows=Array.from(
    {length:10000},
    ()=>({id:'a'})
  );

  assert.equal(isValidSqlResult({
    command:'SELECT',
    rowCount:10000,
    rows
  },{
    command:'SELECT',
    rowCount:10000,
    requiredFields:['id']
  }),true);
});

test('R03 rejeita quantidade excessiva de campos',()=>{
  const fields=Array.from(
    {length:257},
    (_,index)=>`field_${index}`
  );

  rejectsResult(validResult(),{
    ...selectOptions,
    requiredFields:fields
  });
});

test('R03 aceita exatamente 256 campos',()=>{
  const fields=Array.from(
    {length:256},
    (_,index)=>`field_${index}`
  );

  const row=Object.fromEntries(
    fields.map(field=>[field,true])
  );

  assert.equal(isValidSqlResult({
    command:'SELECT',
    rowCount:1,
    rows:[row]
  },{
    command:'SELECT',
    rowCount:1,
    requiredFields:fields
  }),true);
});

for(const command of ['INSERT','UPDATE','DELETE']){
  test(`R03 aceita ${command} sem RETURNING explicito`,()=>{
    assert.equal(isValidSqlResult({
      command,
      rowCount:2,
      rows:[]
    },{
      command,
      rowCount:2,
      returning:false
    }),true);
  });

  test(`R03 rejeita linhas inesperadas em ${command}`,()=>{
    rejectsResult({
      command,
      rowCount:1,
      rows:[{id:'a'}]
    },{
      command,
      rowCount:1,
      returning:false
    });
  });
}

test('R03 rejeita SELECT sem RETURNING',()=>{
  rejectsResult({
    command:'SELECT',
    rowCount:1,
    rows:[]
  },{
    command:'SELECT',
    rowCount:1,
    returning:false
  });
});

test('R03 rejeita campos obrigatorios sem RETURNING',()=>{
  rejectsResult({
    command:'UPDATE',
    rowCount:1,
    rows:[]
  },{
    command:'UPDATE',
    rowCount:1,
    returning:false,
    requiredFields:['id']
  });
});

test('R03 rejeita returning herdado',()=>{
  const options=Object.assign(
    Object.create({returning:false}),
    {command:'UPDATE',rowCount:1}
  );

  rejectsResult({
    command:'UPDATE',
    rowCount:1,
    rows:[]
  },options);
});

test('R03 rejeita getter returning sem executar',()=>{
  let calls=0;
  const options={...selectOptions};

  Object.defineProperty(options,'returning',{
    get(){
      calls++;
      return true;
    }
  });

  rejectsResult(validResult(),options);
  assert.equal(calls,0);
});

test('R03 rejeita returning nao booleano',()=>{
  rejectsResult(validResult(),{
    ...selectOptions,
    returning:'true'
  });
});

test('R03 rejeita returning false em BEGIN',()=>{
  rejectsResult({
    command:'BEGIN',
    rowCount:null,
    rows:[]
  },{
    command:'BEGIN',
    rowCount:null,
    returning:false
  });
});

test('R03 aceita UPDATE sem registros afetados',()=>{
  assert.equal(isValidSqlResult({
    command:'UPDATE',
    rowCount:0,
    rows:[]
  },{
    command:'UPDATE',
    rowCount:0,
    returning:false
  }),true);
});

test('R03 aceita RETURNING explicitamente verdadeiro',()=>{
  assert.equal(isValidSqlResult(validResult(),{
    ...selectOptions,
    returning:true
  }),true);
});

test('R03 compatibilidade Result PostgreSQL SELECT',()=>{
  const Result=require('pg/lib/result');
  const result=new Result();

  result.addCommandComplete({text:'SELECT 1'});
  result.addRow({id:'a'});

  assert.equal(
    isValidSqlResult(result,selectOptions),
    true
  );
});

test('R03 compatibilidade Result PostgreSQL UPDATE',()=>{
  const Result=require('pg/lib/result');
  const result=new Result();

  result.addCommandComplete({text:'UPDATE 2'});

  assert.equal(isValidSqlResult(result,{
    command:'UPDATE',
    rowCount:2,
    returning:false
  }),true);
});

test('R03 compatibilidade Result PostgreSQL COMMIT',()=>{
  const Result=require('pg/lib/result');
  const result=new Result();

  result.addCommandComplete({text:'COMMIT'});

  assert.equal(isValidSqlResult(result,{
    command:'COMMIT',
    rowCount:null
  }),true);
});

test('R03 compatibilidade Result PostgreSQL INSERT',()=>{
  const Result=require('pg/lib/result');
  const result=new Result();

  result.addCommandComplete({text:'INSERT 0 1'});
  result.addRow({id:'a'});

  assert.equal(isValidSqlResult(result,{
    command:'INSERT',
    rowCount:1,
    requiredFields:['id']
  }),true);
});

test('R03 preserva contrato padrao de escrita',()=>{
  rejectsResult({
    command:'UPDATE',
    rowCount:1,
    rows:[]
  },{
    command:'UPDATE',
    rowCount:1
  });
});
