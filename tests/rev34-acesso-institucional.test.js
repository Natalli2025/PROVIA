'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
    blocked,
    preserved,
    deny,
    install
} = require('../js/rev34-acesso-institucional.js');

function fixture() {
    const target = {};

    for (const name of [...blocked, ...preserved]) {
        target[name] = () => name;
    }

    return target;
}

test('bloqueia os 16 caminhos demonstrativos', () => {
    const target = fixture();

    assert.equal(blocked.length, 16);
    assert.equal(install(target), 16);

    for (const name of blocked) {
        assert.equal(target[name], deny);
        assert.equal(target[name](), false);
    }
});

test('preserva funcoes de autenticacao e navegacao real', () => {
    const target = fixture();
    const original = { ...target };

    install(target);

    for (const name of preserved) {
        assert.equal(target[name], original[name]);
    }
});

test('bloqueio cancela submissao de formulario', () => {
    let cancelled = false;

    assert.equal(deny({
        preventDefault() {
            cancelled = true;
        }
    }), false);

    assert.equal(cancelled, true);
});

test('rejeita inventario legado incompleto', () => {
    const target = fixture();

    delete target.demoLogin;

    assert.throws(
        () => install(target),
        /LEGACY_ENTRY_NOT_FOUND/
    );
});

test('inventario incompleto nao modifica as funcoes', () => {
    const target = fixture();
    const original = target.login;

    delete target.demoLogin;

    assert.throws(() => install(target));
    assert.equal(target.login, original);
});

test('instalacao repetida permanece bloqueada', () => {
    const target = fixture();

    install(target);
    install(target);

    for (const name of blocked) {
        assert.equal(target[name], deny);
    }
});

test('funcoes reais nao integram lista de bloqueio', () => {
    for (const name of preserved) {
        assert.equal(blocked.includes(name), false);
    }
});

test('extensao integra inventario publico', () => {
    const { PUBLIC_FILES } = require(
        '../scripts/build-public.js'
    );

    assert.equal(PUBLIC_FILES.length, 63);

    assert.equal(
        PUBLIC_FILES.filter(
            f => f === 'js/rev34-acesso-institucional.js'
        ).length,
        1
    );
});

test('extensao carregada apos codigo legado e identidade', () => {
    const html = fs.readFileSync(
        path.join(__dirname, '..', 'index.html'),
        'utf8'
    );

    const legacy = html.indexOf(
        '/js/legado/aplicacao-principal.js'
    );

    const identity = html.indexOf(
        '/js/rev34-identidade.js'
    );

    const access = html.indexOf(
        '/js/rev34-acesso-institucional.js'
    );

    assert.ok(legacy >= 0);
    assert.ok(identity > legacy);
    assert.ok(access > identity);

    assert.equal(
        html.match(
            /src="\/js\/rev34-acesso-institucional\.js"/g
        ).length,
        1
    );
});

test('funcoes bloqueadas existem no codigo legado', () => {
    const legacy = fs.readFileSync(
        path.join(
            __dirname,
            '..',
            'js/legado/aplicacao-principal.js'
        ),
        'utf8'
    );

    for (const name of blocked) {
        const pattern = new RegExp(
            '\\bfunction\\s+' + name + '\\s*\\(',
            'g'
        );

        assert.equal(
            (legacy.match(pattern) || []).length,
            1,
            name
        );
    }
});