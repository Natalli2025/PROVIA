'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
    translate,
    metricLabel
} = require('../js/rev34-identidade.js');

const {
    PUBLIC_FILES
} = require('../scripts/build-public.js');

test('REV34: legacy footer identifies current release', () => {
    assert.equal(
        translate('REV.27.9 · Protótipo demonstrativo · © 2026 PROVIA'),
        'REV.34 · Release Candidate · © 2026 PROVIA'
    );
});

test('REV34: legacy banner retains demonstration warning', () => {
    const result = translate(
        'Protótipo demonstrativo REV.22.3: dados fictícios, sem conexão com o Neon, autenticação real ou registro oficial de notas. Indicadores exibem somente dados locais de demonstração.'
    );

    assert.match(result, /REV\.34/);
    assert.match(result, /demonstrativos/);
    assert.match(result, /Neon PostgreSQL/);
    assert.doesNotMatch(result, /REV\.22\.3/);
});

test('REV34: reset remains explicitly demonstrative', () => {
    assert.equal(
        translate('Restaurar demonstração'),
        'Restaurar dados demonstrativos'
    );
});

test('REV34: singular project label', () => {
    assert.equal(
        metricLabel(1, 'projetos acadêmicos'),
        'projeto demonstrativo'
    );
});

test('REV34: plural project label', () => {
    assert.equal(
        metricLabel(2, 'projetos acadêmicos'),
        'projetos demonstrativos'
    );
});

test('REV34: courses are not presented as real records', () => {
    assert.equal(
        metricLabel(15, 'cursos cadastrados'),
        'cursos demonstrativos'
    );
});

test('REV34: unrelated labels remain unchanged', () => {
    assert.equal(
        metricLabel(3, 'Outros indicadores'),
        'Outros indicadores'
    );
});

test('REV34: translation is idempotent', () => {
    const value = translate('Restaurar demonstração');

    assert.equal(translate(value), value);
});

test('REV34: identity is included in public allowlist', () => {
    assert.equal(PUBLIC_FILES.length, 62);
    assert.equal(
        PUBLIC_FILES.filter(
            file => file === 'js/rev34-identidade.js'
        ).length,
        1
    );
});

test('REV34: current identity is loaded once by index', () => {
    const html = fs.readFileSync(
        path.resolve(__dirname, '../index.html'),
        'utf8'
    );

    assert.match(html, /<title>PROVIA REV\.34/);

    assert.equal(
        [...html.matchAll(
            /src="\/js\/rev34-identidade\.js"/g
        )].length,
        1
    );
});