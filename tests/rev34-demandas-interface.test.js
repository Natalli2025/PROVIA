'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(
  path.join(__dirname, '../js/rev34-demandas.js'),
  'utf8'
);

const institution = '11111111-1111-4111-8111-111111111111';
const demand = '22222222-2222-4222-8222-222222222222';

function element(tag = 'div') {
  return {
    tagName: tag,
    children: [],
    dataset: {},
    hidden: false,
    disabled: false,
    value: '',
    textContent: '',
    append(...items) {
      this.children.push(...items);
      if (this.tagName === 'select' && !this.value) {
        this.value = items[0]?.value || '';
      }
    },
    replaceChildren(...items) {
      this.children = items;
      if (this.tagName === 'select') this.value = '';
    },
    querySelectorAll() { return []; },
    setAttribute() {},
    reset() { this.resetCalled = true; }
  };
}

const settle = () => new Promise(resolve => setImmediate(resolve));

function identity(perfil = 'COORDENADOR') {
  return {
    ok: true,
    autenticado: true,
    admin_global: false,
    perfis_academicos: [
      { instituicao_id: institution, perfil }
    ]
  };
}

function listing(items = []) {
  return { ok: true, demandas: items };
}

function record(overrides = {}) {
  return {
    id: demand,
    titulo: 'Demanda institucional',
    status: 'RECEBIDA',
    codigo: 'D-001',
    ...overrides
  };
}

async function boot({
  token = 'synthetic-test-token',
  tokenError = false,
  responses = []
} = {}) {
  const ids = [
    'status','area','instituicao','criar',
    'lista','prev','next','refresh'
  ];

  const nodes = Object.fromEntries(
    ids.map(id => [
      id,
      element(id === 'instituicao' ? 'select' : 'div')
    ])
  );

  nodes.area.hidden = true;
  nodes.criar.hidden = true;

  const calls = [];
  const queue = [...responses];

  const context = {
    document: {
      getElementById: id => nodes[id],
      createElement: tag => element(tag)
    },
    window: {
      PROVIA_NEON_AUTH: {
        async token() {
          if (tokenError) throw new Error('PRIVATE_PROVIDER_ERROR');
          return token;
        }
      }
    },
    URLSearchParams,
    FormData: class {
      constructor(form) { this.fields = form.fields || {}; }
      get(name) { return this.fields[name] ?? ''; }
    },
    fetch: async (url, options) => {
      calls.push({ url, options });
      const response = queue.shift();
      assert.ok(response, 'Unexpected HTTP request');
      return {
        status: response.status || 200,
        ok: (response.status || 200) < 300,
        json: async () => response.body
      };
    }
  };

  vm.runInNewContext(source, context, {
    filename: 'rev34-demandas.js',
    timeout: 1000
  });

  await settle();
  return { nodes, calls, queue, context };
}

test('UI: missing token blocks all HTTP requests', async () => {
  const { nodes, calls } = await boot({ token: null });
  assert.equal(calls.length, 0);
  assert.equal(nodes.area.hidden, true);
  assert.equal(nodes.lista.children.length, 0);
});

test('UI: provider errors are not disclosed', async () => {
  const { nodes, calls } = await boot({ tokenError: true });
  assert.equal(calls.length, 0);
  assert.equal(nodes.area.hidden, true);
  assert.ok(!nodes.status.textContent.includes('PRIVATE_PROVIDER_ERROR'));
});

test('UI: invalid token type is rejected', async () => {
  const { nodes, calls } = await boot({ token: {} });
  assert.equal(calls.length, 0);
  assert.equal(nodes.area.hidden, true);
});

test('UI: identity without institutional links is blocked', async () => {
  const { nodes, calls } = await boot({
    responses: [{
      body: { ...identity(), perfis_academicos: [] }
    }]
  });
  assert.equal(calls.length, 1);
  assert.equal(nodes.area.hidden, true);
});

test('UI: coordinator receives institutional listing', async () => {
  const { nodes, calls } = await boot({
    responses: [
      { body: identity() },
      { body: listing([record()]) }
    ]
  });
  assert.equal(nodes.area.hidden, false);
  assert.equal(nodes.criar.hidden, false);
  assert.equal(nodes.lista.children.length, 1);
  assert.equal(calls.length, 2);
  assert.ok(calls[1].url.includes('instituicao_id=' + institution));
  assert.equal(calls[1].options.headers.Authorization,
    'Bearer synthetic-test-token');
  assert.equal(calls[1].options.cache, 'no-store');
  assert.equal(calls[1].options.redirect, 'error');
});

test('UI: professor cannot access creation or transition controls', async () => {
  const { nodes } = await boot({
    responses: [
      { body: identity('PROFESSOR') },
      { body: listing([record()]) }
    ]
  });
  assert.equal(nodes.criar.hidden, true);
  assert.equal(nodes.lista.children.length, 1);
  assert.ok(!nodes.lista.children[0].children.some(
    child => child.tagName === 'form'
  ));
});

test('UI: malformed listing is rejected before partial rendering', async () => {
  const { nodes } = await boot({
    responses: [
      { body: identity() },
      { body: listing([record(), record({ id: 'invalid' })]) }
    ]
  });
  assert.equal(nodes.lista.children.length, 0);
});

test('UI: HTTP 401 clears previously displayed records', async () => {
  const { nodes, queue } = await boot({
    responses: [
      { body: identity() },
      { body: listing([record()]) }
    ]
  });
  queue.push({ status: 401 });
  nodes.refresh.onclick();
  await settle();
  assert.equal(nodes.area.hidden, true);
  assert.equal(nodes.lista.children.length, 0);
  assert.equal(nodes.instituicao.children.length, 0);
  assert.equal(nodes.criar.hidden, true);
});

test('UI: HTTP 403 invalidates local authorization state', async () => {
  const { nodes, queue } = await boot({
    responses: [
      { body: identity() },
      { body: listing([record()]) }
    ]
  });
  queue.push({ status: 403 });
  nodes.refresh.onclick();
  await settle();
  assert.equal(nodes.area.hidden, true);
  assert.equal(nodes.lista.children.length, 0);
  assert.equal(nodes.instituicao.children.length, 0);
});

test('UI: rejection requires ten Unicode code points', async () => {
  const { nodes, calls } = await boot({
    responses: [
      { body: identity() },
      { body: listing([record({ status: 'EM_TRIAGEM' })]) }
    ]
  });

  const form = nodes.lista.children[0].children.find(
    child => child.tagName === 'form'
  );

  form.children[0].value = 'REJEITADA';
  form.children[1].value = '\u{1F600}'.repeat(5);
  form.onsubmit({ preventDefault() {} });

  await settle();
  assert.equal(calls.length, 2);
});

test('UI: creation uses the selected institutional scope', async () => {
  const { nodes, calls, queue } = await boot({
    responses: [
      { body: identity() },
      { body: listing() }
    ]
  });

  nodes.criar.fields = {
    titulo: 'Nova demanda',
    descricao: 'Descricao institucional valida',
    categoria: 'Pesquisa'
  };

  queue.push(
    { status: 201, body: { ok: true, demanda_id: demand } },
    { body: listing([record()]) }
  );

  nodes.criar.onsubmit({
    preventDefault() {},
    currentTarget: nodes.criar
  });

  await settle();

  const request = calls[2];
  const body = JSON.parse(request.options.body);

  assert.equal(request.url, '/api/v1/demandas/criar');
  assert.equal(request.options.method, 'POST');
  assert.equal(body.origem, 'INSTITUICAO');
  assert.equal(body.instituicao_responsavel_id, institution);
  assert.equal(body.instituicao_origem_id, institution);
  assert.equal(nodes.criar.resetCalled, true);
});

test('UI: transition sends expected status for concurrency control', async () => {
  const { nodes, calls, queue } = await boot({
    responses: [
      { body: identity() },
      { body: listing([record()]) }
    ]
  });

  const form = nodes.lista.children[0].children.find(
    child => child.tagName === 'form'
  );

  form.children[0].value = 'EM_TRIAGEM';

  queue.push(
    { body: { ok: true, demanda_id: demand } },
    { body: listing([record({ status: 'EM_TRIAGEM' })]) }
  );

  form.onsubmit({ preventDefault() {} });
  await settle();

  const request = calls[2];
  const body = JSON.parse(request.options.body);

  assert.equal(request.url, '/api/v1/demandas/transicionar');
  assert.equal(body.demanda_id, demand);
  assert.equal(body.status_esperado, 'RECEBIDA');
  assert.equal(body.status_novo, 'EM_TRIAGEM');
});

test('UI: demand titles are rendered as text, not HTML', async () => {
  const payload = '<img src=x onerror=alert(1)>';

  const { nodes } = await boot({
    responses: [
      { body: identity() },
      { body: listing([record({ titulo: payload })]) }
    ]
  });

  const title = nodes.lista.children[0].children[0];
  assert.equal(title.textContent, payload);
  assert.equal(title.children.length, 0);
});