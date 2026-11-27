'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  assertLeastPrivilegeSession,
  ROLE_GUARD_SQL
} = require('../src/server/db-role-guard');

test('role guard: permite somente resultado booleano true', async () => {
  let consultas = 0;

  const client = {
    async query(sql) {
      consultas++;
      assert.equal(sql, ROLE_GUARD_SQL);
      return { rows: [{ seguro: true }] };
    }
  };

  await assertLeastPrivilegeSession(client);
  assert.equal(consultas, 1);
});

const cenarios = [
  ['perfil inseguro', [{ seguro: false }]],
  ['resultado nulo', [{ seguro: null }]],
  ['resultado indefinido', [{}]],
  ['nenhum perfil encontrado', []],
  ['multiplos resultados', [
    { seguro: true },
    { seguro: true }
  ]],
  ['resultado textual', [{ seguro: 'true' }]],
  ['resultado numerico', [{ seguro: 1 }]]
];

for (const [nome, rows] of cenarios) {
  test('role guard: bloqueia ' + nome, async () => {
    const client = {
      async query() {
        return { rows };
      }
    };

    await assert.rejects(
      () => assertLeastPrivilegeSession(client),
      { message: 'PROVIA_DB_ROLE_UNSAFE' }
    );
  });
}

test('role guard: interrompe em caso de falha SQL', async () => {
  const client = {
    async query() {
      throw new Error('DATABASE_UNAVAILABLE');
    }
  };

  await assert.rejects(
    () => assertLeastPrivilegeSession(client),
    { message: 'DATABASE_UNAVAILABLE' }
  );
});

test('role guard: verifica identidades obrigatorias', () => {
  assert.match(
    ROLE_GUARD_SQL,
    /session_user = 'provia_backend'/
  );

  assert.match(
    ROLE_GUARD_SQL,
    /current_user = 'provia_api'/
  );

  assert.match(
    ROLE_GUARD_SQL,
    /pg_catalog\.pg_roles/
  );
});

for (const role of ['backend', 'api']) {
  for (const atributo of [
    'rolsuper',
    'rolbypassrls',
    'rolcreaterole',
    'rolcreatedb',
    'rolreplication'
  ]) {
    test('role guard: restringe ' + role + '.' + atributo, () => {
      assert.ok(
        ROLE_GUARD_SQL.includes(
          'AND NOT ' + role + '.' + atributo
        )
      );
    });
  }
}

test('role guard: valida LOGIN e NOINHERIT', () => {
  assert.match(ROLE_GUARD_SQL, /AND backend\.rolcanlogin/);
  assert.match(ROLE_GUARD_SQL, /AND NOT backend\.rolinherit/);
  assert.match(ROLE_GUARD_SQL, /AND NOT api\.rolcanlogin/);
});

const malformedGuardResults = [
  ['resultado ausente', undefined],
  ['resultado null', null],
  ['resultado textual', 'true'],
  ['resultado array', Object.assign([], {
    rows: [{ seguro: true }]
  })],
  ['rows ausente', {}],
  ['rows herdado', Object.create({
    rows: [{ seguro: true }]
  })],
  ['rows objeto', {
    rows: { length: 1, 0: { seguro: true } }
  }],
  ['rows esparso', { rows: new Array(1) }],
  ['registro null', { rows: [null] }],
  ['registro textual', { rows: ['true'] }],
  ['registro array', {
    rows: [Object.assign([], { seguro: true })]
  }],
  ['seguro herdado', {
    rows: [Object.create({ seguro: true })]
  }]
];

for (const [name, result] of malformedGuardResults) {
  test('role guard: rejeita ' + name, async () => {
    let queries = 0;

    await assert.rejects(
      () => assertLeastPrivilegeSession({
        async query(sql) {
          queries++;
          assert.equal(sql, ROLE_GUARD_SQL);
          return result;
        }
      }),
      { message: 'PROVIA_DB_ROLE_UNSAFE' }
    );

    assert.equal(queries, 1);
  });
}
