'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const {
  buildPublic,
  PUBLIC_FILES
} = require('../scripts/build-public');

const root = path.resolve(__dirname, '..');

function fixture(t) {
  const temp = fs.mkdtempSync(
    path.join(os.tmpdir(), 'provia-public-')
  );

  t.after(() => fs.rmSync(temp, {
    recursive: true,
    force: true
  }));

  return path.join(temp, 'dist');
}

test('public inventory contains exactly 62 unique files', () => {
  assert.equal(PUBLIC_FILES.length, 62);
  assert.equal(new Set(PUBLIC_FILES).size, 62);
});

test('public inventory permits only approved frontend paths', () => {
  for (const file of PUBLIC_FILES) {
    assert.match(
      file,
      /^(index\.html|demandas\.html|logo-provia\.jpg|css\/[\w./-]+\.css|js\/[\w./-]+\.js)$/
    );

    assert.equal(file.includes('..'), false);
  }
});

test('public build preserves every approved file byte for byte', t => {
  const output = fixture(t);

  assert.equal(buildPublic(root, output), 62);

  for (const file of PUBLIC_FILES) {
    assert.deepEqual(
      fs.readFileSync(path.join(output, file)),
      fs.readFileSync(path.join(root, file))
    );
  }
});

test('public build excludes internal project directories', t => {
  const output = fixture(t);

  buildPublic(root, output);

  const blocked = [
    'api', 'src', 'tests', 'docs',
    'migrations', 'sql', 'scripts',
    '.github', '.git', '.vercel',
    '.env.local', 'node_modules',
    'package.json', 'package-lock.json',
    'README.md'
  ];

  for (const item of blocked) {
    assert.equal(
      fs.existsSync(path.join(output, item)),
      false
    );
  }
});

test('public build rejects an existing output directory', t => {
  const output = fixture(t);

  fs.mkdirSync(output);

  assert.throws(
    () => buildPublic(root, output),
    /PUBLIC_OUTPUT_ALREADY_EXISTS/
  );
});

test('vercel publishes only the segregated static output', () => {
  const config = JSON.parse(
    fs.readFileSync(
      path.join(root, 'vercel.json'),
      'utf8'
    )
  );

  assert.equal(config.outputDirectory, 'dist');

  assert.equal(
    config.buildCommand,
    'npm run build && node scripts/build-public.js'
  );
});