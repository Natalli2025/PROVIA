'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const script = path.join(root, 'scripts', 'build-auth.js');
const developBranch = 'br-wandering-rain-b555ej81';
const homologBranch = 'br-lively-cloud-b53hds9q';
const authUrl = 'https://ep-spring-dew-b5fekedu.neonauth.c-7.us-east-2.aws.neon.tech/neondb/auth';

function runBuild(overrides) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'provia-auth-build-'));

  try {
    fs.mkdirSync(path.join(temp, 'src', 'auth'), { recursive: true });
    fs.mkdirSync(path.join(temp, 'js'), { recursive: true });

    fs.copyFileSync(
      path.join(root, 'src', 'auth', 'neon-auth.js'),
      path.join(temp, 'src', 'auth', 'neon-auth.js')
    );

    const env = {
      ...process.env,
      PROVIA_ENV: 'develop-rev34',
      PROVIA_NEON_BRANCH_ID: developBranch,
      VERCEL_ENV: 'preview',
      NODE_PATH: [
        path.join(root, 'node_modules'),
        process.env.NODE_PATH || ''
      ].filter(Boolean).join(path.delimiter),
      ...overrides
    };

    if (!Object.hasOwn(overrides, 'NEON_AUTH_BASE_URL')) {
      delete env.NEON_AUTH_BASE_URL;
    }

    const result = spawnSync(process.execPath, [script], {
      cwd: temp,
      env,
      encoding: 'utf8'
    });

    const bundlePath = path.join(temp, 'js', 'neon-auth.bundle.js');
    return {
      ...result,
      bundle: fs.existsSync(bundlePath)
        ? fs.readFileSync(bundlePath, 'utf8')
        : null
    };
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

test('REV34: desenvolvimento sem Neon Auth compila', () => {
  const result = runBuild({});
  assert.equal(result.status, 0, result.stderr);
  assert.ok(result.bundle, 'Bundle de desenvolvimento ausente');
  assert.ok(!result.bundle.includes(authUrl), 'URL de homologacao presente no desenvolvimento');
});

test('REV34: origem de Auth indevida bloqueia compilacao', () => {
  const result = runBuild({
    NEON_AUTH_BASE_URL: 'https://origem-indevida.invalid/auth'
  });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /NEON_AUTH_ORIGEM_INVALIDA/);
});

test('REV34: homologacao com Auth autorizado compila', () => {
  const result = runBuild({
    PROVIA_NEON_BRANCH_ID: homologBranch,
    NEON_AUTH_BASE_URL: authUrl
  });

  assert.equal(result.status, 0, result.stderr);
  assert.ok(result.bundle, 'Bundle de homologacao ausente');
  assert.ok(result.bundle.includes(authUrl), 'URL autorizada ausente no bundle');
  assert.ok(!result.bundle.includes('origem-indevida.invalid'), 'Origem indevida encontrada');
});

test('REV34: producao nao pode compilar', () => {
  const result = runBuild({
    VERCEL_ENV: 'production'
  });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /ENVIRONMENT_NOT_ISOLATED/);
});
