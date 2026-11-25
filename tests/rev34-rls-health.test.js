'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const pg = require('pg');

const ENV = {
  VERCEL_ENV: 'preview',
  PROVIA_ENV: 'develop-rev34',
  PROVIA_NEON_BRANCH_ID: 'br-lively-cloud-b53hds9q',
  DATABASE_URL: 'postgresql://provia_backend:placeholder@ep-spring-dew-b5fekedu.c-7.us-east-2.aws.neon.tech/neondb?sslmode=require',
  NEON_AUTH_BASE_URL: 'https://ep-spring-dew-b5fekedu.neonauth.c-7.us-east-2.aws.neon.tech/neondb/auth',
  PROVIA_DIAGNOSTIC_TOKEN: 'token-exclusivo-de-teste'
};

const SAFE = {
  perfil_ativo: 'provia_api',
  rls_ativo: true,
  usuario_autenticado: null,
  instituicoes_visiveis: 0
};

async function executar(t, options = {}) {
  const original = {};
  const env = { ...ENV, ...options.env };

  for (const [key, value] of Object.entries(env)) {
    original[key] = process.env[key];

    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }

  t.after(() => {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  });

  const queries = [];
  let created = 0;
  let closed = 0;

  class MockClient {
    constructor() {
      created++;
    }

    async connect() {
      if (options.failConnect) {
        throw new Error('CONNECTION_FAILED');
      }
    }

    async query(sql) {
      queries.push(sql);

      if (sql.includes('AS seguro')) {
        return {
          rows: [{ seguro: options.safeRole !== false }]
        };
      }

      if (sql.includes('AS instituicoes_visiveis')) {
        if (options.failQuery) {
          throw new Error('QUERY_FAILED');
        }

        return {
          rows: [{ ...SAFE, ...options.data }]
        };
      }

      return { rows: [] };
    }

    async end() {
      closed++;
    }
  }

  const modulePath = require.resolve('../api/rls-health');

  const OriginalClient = pg.Client;

  t.after(() => {
    pg.Client = OriginalClient;
  });

  pg.Client = MockClient;

  assert.equal(pg.Client, MockClient);

  delete require.cache[modulePath];

  t.after(() => {
    delete require.cache[modulePath];
  });

  const handler = require(modulePath);

  const req = {
    method: 'GET',
    headers: {
      authorization: 'Bearer token-exclusivo-de-teste'
    },
    ...options.req
  };

  const res = {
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

  await handler(req, res);

  return { res, queries, created, closed };
}

const bloqueios = [
  ['metodo POST', { req: { method: 'POST' } }, 405],
  ['token ausente', {
    env: { PROVIA_DIAGNOSTIC_TOKEN: undefined }
  }, 503],
  ['token incorreto', {
    req: { headers: { authorization: 'Bearer incorreto' } }
  }, 401],
  ['cabecalho ausente', {
    req: { headers: undefined }
  }, 401],
  ['cabecalho invalido', {
    req: { headers: { authorization: ['Bearer invalido'] } }
  }, 401],
  ['ambiente de producao', {
    env: { VERCEL_ENV: 'production' }
  }, 503],
  ['branch nao autorizada', {
    env: { PROVIA_NEON_BRANCH_ID: 'branch-invalida' }
  }, 503],
  ['banco nao configurado', {
    env: { DATABASE_URL: undefined }
  }, 503],
  ['perfil privilegiado na URL', {
    env: {
      DATABASE_URL: ENV.DATABASE_URL.replace(
        'provia_backend:', 'neondb_owner:'
      )
    }
  }, 503],
  ['branch de desenvolvimento', {
    env: {
      PROVIA_NEON_BRANCH_ID: 'br-wandering-rain-b555ej81',
      DATABASE_URL: ENV.DATABASE_URL.replace(
        'ep-spring-dew-b5fekedu',
        'ep-empty-resonance-b5awk4c8'
      )
    }
  }, 503]
];

for (const [nome, options, status] of bloqueios) {
  test('RLS: bloqueia ' + nome, async (t) => {
    const result = await executar(t, options);
    assert.equal(result.res.statusCode, status);
    assert.equal(result.created, 0);
    assert.equal(result.queries.length, 0);
  });
}

test('RLS: aprova diagnostico seguro', async (t) => {
  const r = await executar(t);

  assert.equal(r.res.statusCode, 200);
  assert.equal(r.res.body.ok, true);
  assert.equal(r.res.body.rls_ativo, true);
  assert.equal(r.res.body.usuario_autenticado, false);
  assert.equal(r.res.headers['Cache-Control'], 'no-store');
  assert.equal(r.res.headers['X-Content-Type-Options'], 'nosniff');

  assert.equal(r.queries.length, 5);
  assert.equal(r.queries[0], 'BEGIN READ ONLY');
  assert.equal(r.queries[1], 'SET LOCAL ROLE provia_api');
  assert.match(r.queries[2], /AS seguro/);
  assert.match(r.queries[3], /row_security_active/);
  assert.equal(r.queries[4], 'ROLLBACK');

  assert.equal(r.created, 1);
  assert.equal(r.closed, 1);
});

const falhas = [
  ['RLS desativado', { rls_ativo: false }],
  ['RLS indefinido', { rls_ativo: undefined }],
  ['perfil ativo incorreto', { perfil_ativo: 'outro' }],
  ['instituicoes visiveis', { instituicoes_visiveis: 1 }],
  ['usuario autenticado', {
    usuario_autenticado: 'ec8f949c-5584-4c54-8909-92b222bd262f'
  }]
];

for (const [nome, data] of falhas) {
  test('RLS: reprova ' + nome, async (t) => {
    const r = await executar(t, { data });

    assert.equal(r.res.statusCode, 409);
    assert.equal(r.res.body.ok, false);
    assert.equal(r.queries.at(-1), 'ROLLBACK');
    assert.equal(r.closed, 1);

    assert.equal(
      typeof r.res.body.usuario_autenticado,
      'boolean'
    );

    assert.equal(
      JSON.stringify(r.res.body).includes(
        'ec8f949c-5584-4c54-8909-92b222bd262f'
      ),
      false
    );
  });
}

test('RLS: bloqueia sessao com perfil inseguro', async (t) => {
  const r = await executar(t, { safeRole: false });

  assert.equal(r.res.statusCode, 503);
  assert.equal(r.queries.at(-1), 'ROLLBACK');
  assert.equal(r.closed, 1);

  assert.equal(
    r.queries.some(sql => sql.includes('AS instituicoes_visiveis')),
    false
  );
});

test('RLS: encerra transacao apos falha SQL', async (t) => {
  const r = await executar(t, { failQuery: true });

  assert.equal(r.res.statusCode, 503);
  assert.equal(r.queries.at(-1), 'ROLLBACK');
  assert.equal(r.closed, 1);
});

test('RLS: encerra conexao apos falha de conexao', async (t) => {
  const r = await executar(t, { failConnect: true });

  assert.equal(r.res.statusCode, 503);
  assert.equal(r.queries.length, 0);
  assert.equal(r.closed, 1);
});