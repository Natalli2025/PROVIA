'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const path = require('node:path');
// Banco simulado: nenhuma conexao real e criada neste arquivo de testes.
process.env.DATABASE_URL = 'postgresql://fake:fake@localhost:5432/provia_test';

function loadHandler({ envOk = true, authId = '11111111-1111-4111-8111-111111111111', dbResponses = [], dbErrorCode = null } = {}) {
  const filename = path.resolve(__dirname, '../api/admin-cadastrar-instituicao.js');
  const originalLoad = Module._load;
  const calls = [];
  let connected = 0;
  let closed = 0;
  class FakeClient {
    async connect() { connected++; }
    async end() { closed++; }
    async query(sql, params) {
      calls.push({ sql, params });
      if (sql.includes('usuario_e_admin_global')) return { rows: [{ autorizado: dbResponses[0] ?? true }] };
      if (sql.includes('admin_cadastrar_instituicao') && dbErrorCode) throw Object.assign(new Error('DB_ERROR'), { code: dbErrorCode });
      if (sql.includes('admin_cadastrar_instituicao')) return { rows: [{ id: 'new-id', nome: params[0] }] };
      return { rows: [] };
    }
  }
  const stubs = {
    '../src/server/rev34-environment': { validateRev34Environment: () => ({ ok: envOk }) },
    pg: { Client: FakeClient },
    './_auth': { verificarToken: async () => authId }
  };
  const mod = new Module(filename, module);
  mod.filename = filename;
  mod.paths = Module._nodeModulePaths(path.dirname(filename));
  Module._load = function(request, parent, isMain) {
    if (Object.hasOwn(stubs, request)) return stubs[request];
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    mod._compile(require('node:fs').readFileSync(filename, 'utf8'), filename);
  } finally {
    Module._load = originalLoad;
  }
  return { handler: mod.exports, calls, get connected() { return connected; }, get closed() { return closed; } };
}
function response() {
  return { headers: {}, setHeader(k,v){this.headers[k]=v;}, status(n){this.code=n;return this;}, json(v){this.body=v;return this;} };
}
const body = { nome: 'Instituição Exemplo', sigla: 'EX', cnpj: '11.222.333/0001-81', tipo: 'FACULDADE' };
test('API: método diferente de POST é negado sem banco', async () => {
  const ctx=loadHandler(); const res=response();
  await ctx.handler({method:'GET'},res);
  assert.equal(res.code,405);assert.equal(ctx.connected,0);
});
test('API: ambiente não homologado é negado sem banco', async () => {
  const ctx=loadHandler({envOk:false});const res=response();
  await ctx.handler({method:'POST',body},res);
  assert.equal(res.code,503);assert.equal(ctx.connected,0);
});
test('API: CNPJ inválido é negado antes do banco', async () => {
  const ctx=loadHandler();const res=response();
  await ctx.handler({method:'POST',body:{...body,cnpj:'11.222.333/0001-82'}},res);
  assert.equal(res.code,400);assert.equal(ctx.connected,0);
});
test('API: perfil sem permissão é negado e transação revertida', async () => {
  const ctx=loadHandler({dbResponses:[false]});const res=response();
  await ctx.handler({method:'POST',body},res);
  assert.equal(res.code,403);
  assert.ok(ctx.calls.some(x=>x.sql==='ROLLBACK'));
  assert.ok(!ctx.calls.some(x=>x.sql.includes('admin_cadastrar_instituicao')));
  assert.equal(ctx.closed,1);
});
test('API: admin autorizado grava com parâmetros, commit e retorno 201', async () => {
  const ctx=loadHandler();const res=response();
  await ctx.handler({method:'POST',body},res);
  assert.equal(res.code,201);assert.equal(res.body.ok,true);
  assert.ok(ctx.calls.some(x=>x.sql==='SET LOCAL ROLE provia_api'));
  assert.ok(ctx.calls.some(x=>x.sql.includes('set_config') && x.params[0]==='11111111-1111-4111-8111-111111111111'));
  assert.deepEqual(ctx.calls.find(x=>x.sql.includes('admin_cadastrar_instituicao')).params,Object.values(body));
  assert.ok(ctx.calls.some(x=>x.sql==='COMMIT'));assert.equal(ctx.closed,1);
});

test('API: duplicidade gera 409 e rollback', async () => {
  const ctx=loadHandler({dbErrorCode:'23505'});const res=response();
  await ctx.handler({method:'POST',body},res);
  assert.equal(res.code,409);assert.ok(ctx.calls.some(x=>x.sql==='ROLLBACK'));assert.equal(ctx.closed,1);
});
test('API: erro de permissão do banco gera 403 e rollback', async () => {
  const ctx=loadHandler({dbErrorCode:'42501'});const res=response();
  await ctx.handler({method:'POST',body},res);
  assert.equal(res.code,403);assert.ok(ctx.calls.some(x=>x.sql==='ROLLBACK'));assert.equal(ctx.closed,1);
});
test('API: falha inesperada gera 503 e rollback', async () => {
  const ctx=loadHandler({dbErrorCode:'08006'});const res=response();
  await ctx.handler({method:'POST',body},res);
  assert.equal(res.code,503);assert.ok(ctx.calls.some(x=>x.sql==='ROLLBACK'));assert.equal(ctx.closed,1);
});
