'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  createDemandasHandler
} = require('../src/server/demandas-handler');

const {
  createDemandasWriteHandler
} = require('../src/server/demandas-write-handler');

const INST = '5e5d826d-18df-4a16-a443-c2f4c81eba75';
const AUTH = 'ec8f949c-5584-4c54-8909-92b222bd262f';
const DEMAND = '460e69a7-713d-44e8-b5db-d302de714389';

const env = {
  PROVIA_ENV: 'develop-rev34',
  PROVIA_NEON_BRANCH_ID: 'br-lively-cloud-b53hds9q',
  NEON_AUTH_BASE_URL: 'https://ep-spring-dew-b5fekedu.neonauth.c-7.us-east-2.aws.neon.tech/neondb/auth',
  DATABASE_URL: 'postgresql://provia_backend:placeholder@ep-spring-dew-b5fekedu.c-7.us-east-2.aws.neon.tech/neondb?sslmode=require',
  PROVIA_DEMANDAS_READ_ENABLED: 'true',
  PROVIA_DEMANDAS_WRITE_ENABLED: 'true'
};

const dev = {
  ...env,
  PROVIA_NEON_BRANCH_ID: 'br-wandering-rain-b555ej81',
  DATABASE_URL: 'postgresql://provia_backend:placeholder@ep-empty-resonance-b5awk4c8.c-7.us-east-2.aws.neon.tech/neondb?sslmode=require'
};

delete dev.NEON_AUTH_BASE_URL;

const valid = {
  titulo: 'Demanda institucional valida',
  descricao: 'Descricao institucional valida',
  origem: 'INSTITUICAO',
  instituicao_responsavel_id: INST,
  instituicao_origem_id: INST
};

const transition = {
  demanda_id: DEMAND,
  status_esperado: 'RECEBIDA',
  status_novo: 'EM_TRIAGEM'
};

const headers = {
  'content-type': 'application/json'
};

function response() {
  return {
    statusCode: 0,
    headers: {},
    setHeader(k, v) {
      this.headers[k] = v;
    },
    status(n) {
      this.statusCode = n;
      return this;
    },
    json(v) {
      this.body = v;
      return this;
    }
  };
}

function setup(action, options = {}) {
  const calls = [];

  const client = {
    async connect() {
      calls.push('connect');
    },
    async end() {
      calls.push('end');
    },
    async query(sql) {
      calls.push(sql);

      if (sql.includes('AS seguro')) {
        return { rows: [{ seguro: true }] };
      }

      if (sql.startsWith('SELECT provia.rev34_')) {
        return Object.hasOwn(options, 'result')
          ? options.result
          : { rows: [{ id: DEMAND }] };
      }

      return { rows: [] };
    }
  };

  const dependencies = {
    env: options.env ?? env,
    verifyToken: async () => {
      calls.push('verify');
      return AUTH;
    },
    createClient: () => {
      calls.push('createClient');
      return client;
    }
  };

  const handler = action === 'ler'
    ? createDemandasHandler(dependencies)
    : createDemandasWriteHandler({
        ...dependencies,
        action
      });

  return { handler, calls };
}

async function execute(action, options = {}) {
  const { handler, calls } = setup(action, options);
  const res = response();

  const req = action === 'ler'
    ? {
        method: 'GET',
        query: { instituicao_id: INST },
        headers: {}
      }
    : {
        method: 'POST',
        headers: options.headers ?? headers,
        body: options.body ?? (
          action === 'criar' ? valid : transition
        )
      };

  await handler(req, res);

  return { res, calls };
}

function assertNoDatabase(calls) {
  assert.equal(calls.includes('createClient'), false);
  assert.equal(calls.includes('connect'), false);
  assert.equal(calls.includes('BEGIN'), false);
  assert.equal(calls.includes('COMMIT'), false);
}

// GRUPO 01 - ISOLAMENTO: 6 TESTES

for (const action of ['ler', 'criar', 'transicionar']) {
  for (const [name, environment] of [
    ['desenvolvimento', dev],
    ['producao', { ...env, VERCEL_ENV: 'production' }]
  ]) {
    test(`${action}: bloqueia ${name} mesmo com flag ativa`, async () => {
      const { res, calls } = await execute(action, {
        env: environment
      });

      assert.equal(res.statusCode, 503);
      assert.deepEqual(calls, []);
    });
  }
}

// GRUPO 02 - INTEGRIDADE TRANSACIONAL: 10 TESTES

for (const action of ['criar', 'transicionar']) {
  for (const [name, result] of [
    ['sem registros', { rows: [] }],
    ['multiplos registros', {
      rows: [{ id: DEMAND }, { id: DEMAND }]
    }],
    ['UUID ausente', { rows: [{}] }],
    ['UUID invalido', { rows: [{ id: 'invalido' }] }],
    ['resultado ausente', undefined]
  ]) {
    test(`${action}: ${name} exige ROLLBACK`, async () => {
      const { res, calls } = await execute(action, {
        result
      });

      assert.equal(res.statusCode, 503);

      assert.deepEqual(res.body, {
        ok: false,
        codigo: 'ESCRITA_INDISPONIVEL'
      });

      assert.equal(calls.includes('COMMIT'), false);
      assert.equal(calls.at(-2), 'ROLLBACK');
      assert.equal(calls.at(-1), 'end');
    });
  }
}

// GRUPO 03 - REQUISICOES HTTP: 9 TESTES

for (const [name, requestHeaders, body, status] of [
  ['content-type ausente', {}, valid, 415],

  ['content-type invalido',
    { 'content-type': 'text/plain' }, valid, 415],

  ['content-type array',
    { 'content-type': ['application/json'] }, valid, 415],

  ['content-length negativo',
    { ...headers, 'content-length': '-1' }, valid, 400],

  ['content-length decimal',
    { ...headers, 'content-length': '12.5' }, valid, 400],

  ['content-length invalido',
    { ...headers, 'content-length': 'abc' }, valid, 400],

  ['content-length numerico',
    { ...headers, 'content-length': 100 }, valid, 400],

  ['content-length acima do limite',
    { ...headers, 'content-length': '32769' }, valid, 413],

  ['JSON efetivo acima do limite',
    { ...headers, 'content-length': '100' },
    { ...valid, descricao: ' '.repeat(33000) + valid.descricao },
    413]
]) {
  test(`HTTP: ${name}`, async () => {
    const { res, calls } = await execute('criar', {
      headers: requestHeaders,
      body
    });

    assert.equal(res.statusCode, status);
    assertNoDatabase(calls);
  });
}

// GRUPO 04 - MATRIZ DE TRANSICOES: 12 TESTES

const allowed = {
  RECEBIDA: ['EM_TRIAGEM'],
  EM_TRIAGEM: ['EM_ANALISE', 'REJEITADA'],
  EM_ANALISE: ['APROVADA', 'REJEITADA']
};

for (const current of Object.keys(allowed)) {
  for (const next of [
    'EM_TRIAGEM',
    'EM_ANALISE',
    'APROVADA',
    'REJEITADA'
  ]) {
    test(`matriz: ${current} -> ${next}`, async () => {
      const permitted = allowed[current].includes(next);

      const { res, calls } = await execute('transicionar', {
        body: {
          demanda_id: DEMAND,
          status_esperado: current,
          status_novo: next,
          justificativa: 'Justificativa institucional valida'
        }
      });

      assert.equal(res.statusCode, permitted ? 200 : 409);

      if (permitted) {
        assert.equal(calls.includes('COMMIT'), true);
        assert.equal(res.body.demanda_id, DEMAND);
      } else {
        assert.equal(res.body.codigo, 'TRANSICAO_INVALIDA');
        assertNoDatabase(calls);
      }
    });
  }
}

// GRUPO 05 - JUSTIFICATIVAS: 6 TESTES

for (const [name, justification, status] of [
  ['ausente', undefined, 409],
  ['nula', null, 409],
  ['somente espacos', '          ', 409],
  ['nove caracteres', '123456789', 409],
  ['dez caracteres', '1234567890', 200],
  ['acima de 2000 caracteres', 'a'.repeat(2001), 400]
]) {
  test(`rejeicao: justificativa ${name}`, async () => {
    const { res, calls } = await execute('transicionar', {
      body: {
        demanda_id: DEMAND,
        status_esperado: 'EM_ANALISE',
        status_novo: 'REJEITADA',
        justificativa: justification
      }
    });

    assert.equal(res.statusCode, status);

    if (status === 200) {
      assert.equal(calls.includes('COMMIT'), true);
    } else {
      assertNoDatabase(calls);
    }
  });
}