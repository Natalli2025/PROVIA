'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('Admin Global: interface isolada possui oito areas aprovadas e inicializa visao geral', () => {
  const src = read('js/rev34-admin-global.js');
  const labels = ['Visão geral', 'Instituições', 'Usuários e vínculos', 'Organizações externas',
    'Contratos e planos', 'Central de Atendimento', 'Versões e manutenção', 'Permissões e auditoria'];
  for (const label of labels) assert.ok(src.includes("'"+label+"'"), 'Área ausente: '+label);
  assert.match(src, /showArea\('visao'\)/);
  assert.match(src, /mount\.replaceChildren\(shell\)/);
  assert.match(src, /if \(payload\.ok !== true \|\| payload\.admin_global !== true/);
});

test('Admin Global: dados institucionais vêm de endpoint autorizado, sem fallback simulado', () => {
  const src = read('js/rev34-admin-global.js');
  assert.match(src, /fetch\('\/api\/admin-instituicoes'/);
  assert.match(src, /Authorization: 'Bearer ' \+ token/);
  assert.match(src, /cache: 'no-store'/);
  assert.match(src, /window\.PROVIA_NEON_AUTH\?\.token\?\.\(\)/);
  assert.doesNotMatch(src, /(?:fetch\([^)]*\)\s*\.catch\([^)]*\)\s*\|\||mockInstituicoes|instituicoesFake)/i);
});

test('Admin Global: busca, filtro e atualização são vinculados a eventos reais', () => {
  const src = read('js/rev34-admin-global.js');
  assert.match(src, /search\.addEventListener\('input', renderResults\)/);
  assert.match(src, /status\.addEventListener\('change', renderResults\)/);
  assert.match(src, /refresh\.addEventListener\('click', async/);
  assert.match(src, /const updated = await refreshInstitutions\(\)/);
  assert.match(src, /result\.replaceChildren\(/);
  assert.match(src, /refresh\.disabled = true/);
  assert.match(src, /finally \{ if \(requestId === institutionRequestId\) refresh\.disabled = false; \}/);
});

test('Admin Global: estilos e carregamento da extensão estão versionados', () => {
  const css = read('css/rev34-admin-global.css');
  assert.match(css, /\.pv34-admin-shell/);
  assert.match(css, /\.pv34-admin-toolbar/);
  assert.match(css, /\.pv34-admin-search/);
  assert.match(css, /\.pv34-admin-filter/);
  assert.match(css, /\.pv34-admin-refresh/);
  const src = read('js/rev34-admin-global.js');
  assert.match(src, /carregarInstituicoesAdmin = carregar/);
});

test('Pipeline REV34: validação isolada não publica nem aponta para produção', () => {
  const workflow = read('.github/workflows/rev34-validation.yml');
  assert.match(workflow, /pull_request:/);
  assert.match(workflow, /npm test/);
  assert.match(workflow, /npm run build/);
  assert.match(workflow, /PROVIA_ENV: develop-rev34/);
  assert.match(workflow, /PROVIA_NEON_BRANCH_ID: br-lively-cloud-b53hds9q/);
  assert.doesNotMatch(workflow, /\bvercel\s+(?:deploy|--prod)|\bneon\s+branch\s+delete|\bprisma\s+migrate\b/i);
});
