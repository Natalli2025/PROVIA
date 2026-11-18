'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const api = fs.readFileSync(path.join(__dirname, '../api/admin-usuarios-vinculos.js'), 'utf8');
const ui = fs.readFileSync(path.join(__dirname, '../js/rev34-admin-global.js'), 'utf8');

test('usuarios: endpoint aplica ambiente isolado, JWT, role restrita e admin global', () => {
  assert.match(api, /validateRev34Environment\(\)/);
  assert.match(api, /verificarToken\(req\)/);
  assert.match(api, /SET LOCAL ROLE provia_api/);
  assert.match(api, /provia\.usuario_e_admin_global\(\)/);
  assert.match(api, /status\(403\)/);
  assert.match(api, /BEGIN READ ONLY/);
  assert.match(api, /Cache-Control', 'no-store'/);
});
test('usuarios: consulta nao altera banco nem simula registros', () => {
  assert.match(api, /FROM provia\.usuarios AS u/);
  assert.match(api, /LEFT JOIN provia\.usuario_instituicoes AS ui/);
  assert.doesNotMatch(api, /\b(?:INSERT|UPDATE|DELETE|DROP|ALTER)\s+(?:INTO|FROM|TABLE|provia)/i);
  assert.match(ui, /fetch\('\/api\/admin-usuarios-vinculos'/);
  assert.match(ui, /payload\.admin_global !== true/);
  assert.match(ui, /Nenhum dado fictício foi exibido/);
});
test('usuarios: bloqueia ambiente ausente sem abrir conexao', async () => {
  const handler = require('../api/admin-usuarios-vinculos');
  const keys = ['PROVIA_ENV','PROVIA_NEON_BRANCH_ID','VERCEL_ENV'];
  const old = Object.fromEntries(keys.map(k => [k, process.env[k]]));
  try {
    for (const key of keys) delete process.env[key];
    const res = { headers: {}, setHeader(k,v){this.headers[k]=v;}, status(n){this.code=n;return this;}, json(data){this.body=data;return this;} };
    await handler({method:'GET',headers:{}},res);
    assert.equal(res.code,503);
    assert.equal(res.body.ok,false);
    assert.equal(res.headers['Cache-Control'],'no-store');
  } finally {
    for (const key of keys) old[key] === undefined ? delete process.env[key] : process.env[key]=old[key];
  }
});
