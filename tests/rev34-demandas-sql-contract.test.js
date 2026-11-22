'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const migration = fs.readFileSync(path.join(__dirname, '../migrations/rev34-demandas-escrita-candidata.sql'), 'utf8');

test('migration is isolated and wraps changes in one transaction', () => {
 assert.match(migration, /^BEGIN;/m);
 assert.match(migration, /^COMMIT;/m);
 assert.match(migration, /CREATE FUNCTION provia\.rev34_criar_demanda\(/);
 assert.match(migration, /CREATE FUNCTION provia\.rev34_transicionar_demanda\(/);
});
test('functions use SECURITY DEFINER with constrained search_path and restricted EXECUTE', () => {
 assert.equal((migration.match(/SECURITY DEFINER/g) || []).length, 2);
 assert.equal((migration.match(/SET search_path TO pg_catalog, pg_temp/g) || []).length, 2);
 assert.equal((migration.match(/REVOKE ALL ON FUNCTION/g) || []).length, 2);
 assert.equal((migration.match(/GRANT EXECUTE ON FUNCTION/g) || []).length, 2);
 assert.doesNotMatch(migration, /GRANT\s+(?:INSERT|UPDATE|DELETE)\s+ON\s+provia\.demandas/i);
});
test('create derives user from auth session, writes demand and history atomically', () => {
 assert.match(migration, /provia\.auth_usuario_id\(\)/);
 assert.match(migration, /u\.auth_id=provia\.auth_usuario_id\(\)/);
 assert.match(migration, /INSERT INTO provia\.demandas/);
 assert.match(migration, /INSERT INTO provia\.demanda_historico/);
 assert.match(migration, /p_idempotency_key IS NOT NULL/);
});
test('transition locks row, checks expected status, rejects unsupported transitions and checks history', () => {
 assert.match(migration, /FOR UPDATE/);
 assert.match(migration, /IS DISTINCT FROM p_status_esperado/);
 assert.match(migration, /Transicao nao habilitada/);
 assert.match(migration, /v_abertos <> 1/);
 assert.match(migration, /Historico inconsistente/);
 assert.match(migration, /WHERE demanda_id=p_demanda_id AND data_fim IS NULL/);
});
test('no external onboarding or project conversion is enabled in candidate', () => {
 assert.match(migration, /p_origem IS DISTINCT FROM 'INSTITUICAO'/);
 assert.doesNotMatch(migration, /'CONVERTIDA_PROJETO'\s*\)/);
});
