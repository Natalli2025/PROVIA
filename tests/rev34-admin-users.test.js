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
  assert.match(api, /provia\.admin_listar_usuarios_vinculos\(\)/);
  assert.doesNotMatch(api, /FROM provia\.usuarios AS u/);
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

test('usuarios: SQL de homologacao exige administrador global e nao libera SELECT direto', () => {
  const migration = fs.readFileSync(path.join(__dirname, '../sql/rev34-admin-usuarios-vinculos-homologacao-PENDENTE.sql'), 'utf8');
  assert.match(migration, /SECURITY DEFINER/);
  assert.match(migration, /provia\.usuario_e_admin_global\(\)/);
  assert.match(migration, /REVOKE ALL ON FUNCTION .* FROM PUBLIC/);
  assert.match(migration, /GRANT EXECUTE ON FUNCTION .* TO provia_api/);
  assert.doesNotMatch(migration, /GRANT SELECT ON provia\.(usuarios|usuario_instituicoes)/);
});


test('usuarios: descarta respostas atrasadas e limpa dados apos falha de autorizacao', () => {
  assert.match(ui, /activeArea !== 'usuarios' \|\| generation !== activeGeneration/);
  assert.match(ui, /users = \[\];\s*feedback\.textContent = 'Consulta indisponível/);
  assert.match(ui, /result\.replaceChildren\(\);/);
});


test('usuarios e instituicoes: respostas concorrentes nao sobrescrevem estado atual', () => {
  assert.match(ui, /let userRequestId = 0/);
  assert.match(ui, /const requestId = \+\+userRequestId/);
  assert.match(ui, /requestId !== userRequestId/);
  assert.match(ui, /let institutionRequestId = 0/);
  assert.match(ui, /requestId !== institutionRequestId/);
});


test('usuarios: falhas antigas nao apagam dados novos nem liberam refresh prematuramente', () => {
  assert.match(ui, /requestId !== userRequestId \|\| !result\.isConnected\) return;\s*users = \[\]/);
  assert.match(ui, /finally \{ if \(requestId === userRequestId\) refresh\.disabled = false; \}/);
});

test('instituicoes: somente a resposta vigente confirma novos dados no estado compartilhado', () => {
  assert.match(ui, /return \{ instituicoes: data\.instituicoes, consultedAt: new Date\(\) \}/);
  assert.match(ui, /requestId !== institutionRequestId \|\| !result\.isConnected\) return;\s*items = updated\.instituicoes/);
  assert.match(ui, /if \(requestId === institutionRequestId\) refresh\.disabled = false/);
});
