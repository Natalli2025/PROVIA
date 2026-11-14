'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
test('REV34 global admin assets parse', () => {
 for (const p of ['api/admin-instituicoes-salvar.js','js/admin-global-rev34.js','js/rev34-admin-navigation.js']) {
  assert.doesNotThrow(() => execFileSync(process.execPath, ['--check', path.join(root,p)]));
 }
});
test('global admin write endpoint is guarded by environment and feature flag', () => {
 const s=fs.readFileSync(path.join(root,'api/admin-instituicoes-salvar.js'),'utf8');
 assert.match(s,/validateRev34Environment\(\)/);
 assert.match(s,/PROVIA_ADMIN_INSTITUICOES_WRITE_ENABLED/);
 assert.match(s,/verificarToken\(req\)/);
 assert.match(s,/SET LOCAL ROLE provia_api/);
 assert.match(s,/set_config\('app.usuario_auth_id'/);
 assert.match(s,/rev34_admin_salvar_instituicao/);
 assert.match(s,/ROLLBACK/);
});
test('global admin migration audits and restricts direct access', () => {
 const s=fs.readFileSync(path.join(root,'migrations/rev34-admin-instituicoes-gestao.sql'),'utf8');
 assert.match(s,/SECURITY DEFINER/);
 assert.match(s,/usuario_e_admin_global\(\)/);
 assert.match(s,/admin_instituicoes_auditoria/);
 assert.match(s,/REVOKE ALL ON provia.admin_instituicoes_auditoria/);
 assert.match(s,/GRANT EXECUTE ON FUNCTION/);
});
test('global admin UI does not show protected data before authorization', () => {
 const html=fs.readFileSync(path.join(root,'admin-global-rev34.html'),'utf8');
 const js=fs.readFileSync(path.join(root,'js/admin-global-rev34.js'),'utf8');
 assert.match(html,/id="admin-content" hidden/);
 assert.match(js,/showPrivate\(false\)/);
 assert.match(js,/data\.admin_global !== true/);
 assert.match(js,/requestNumber/);
});

test('global audit API is protected and query uses bounded SQL function', () => {
 const api=fs.readFileSync(path.join(root,'api/admin-instituicoes-auditoria.js'),'utf8');
 const sql=fs.readFileSync(path.join(root,'migrations/rev34-admin-instituicoes-gestao.sql'),'utf8');
 assert.doesNotThrow(() => execFileSync(process.execPath, ['--check', path.join(root,'api/admin-instituicoes-auditoria.js')]));
 assert.match(api,/verificarToken\(req\)/);
 assert.match(api,/validateRev34Environment\(\)/);
 assert.match(api,/SET LOCAL ROLE provia_api/);
 assert.match(api,/rev34_admin_consultar_auditoria_instituicoes/);
 assert.match(sql,/p_limite > 100/);
 assert.match(sql,/usuario_e_admin_global\(\)/);
 assert.match(sql,/REVOKE ALL ON FUNCTION provia.rev34_admin_consultar_auditoria_instituicoes/);
});

test('global dashboard only shows real institution counts after authenticated response', () => {
 const html=fs.readFileSync(path.join(root,'admin-global-rev34.html'),'utf8');
 const js=fs.readFileSync(path.join(root,'js/admin-global-rev34.js'),'utf8');
 const css=fs.readFileSync(path.join(root,'css/admin-global-rev34.css'),'utf8');
 assert.match(html,/id="overview-institutions">—/);
 assert.match(js,/overview-institutions'\)\.textContent = String\(rows.length\)/);
 assert.match(js,/overview-institutions'\)\.textContent = '—'/);
 assert.match(css,/\.overview-grid/);
 assert.match(css,/@media\(max-width:640px\)/);
});

test('global visual navigation is authenticated and maps to actual sections', () => {
 const html=fs.readFileSync(path.join(root,'admin-global-rev34.html'),'utf8');
 const js=fs.readFileSync(path.join(root,'js/admin-global-rev34.js'),'utf8');
 const css=fs.readFileSync(path.join(root,'css/admin-global-rev34.css'),'utf8');
 assert.match(html,/id="sidebar-nav" class="sidebar-nav" hidden/);
 for (const view of ['instituicoes','organizacoes','operacao','governanca']) {
  assert.match(html,new RegExp('data-go="'+view+'"'));
  assert.match(html,new RegExp('id="'+view+'" class="panel"'));
 }
 assert.match(js,/if \(!authorized \|\| !panels\.some/);
 assert.match(js,/sidebar-nav'\)\.hidden = false/);
 assert.match(css,/\.app-shell/);
 assert.match(css,/\.app-sidebar/);
});
