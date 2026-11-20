'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const root = path.resolve(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'docs/REV34-MODULARIZACAO-MANIFESTO.json'), 'utf8'));
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const sha256 = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

test('REV34: every extracted legacy asset matches the immutable extraction manifest', () => {
  assert.ok(Array.isArray(manifest.extracted), 'Manifest must contain extracted assets');
  assert.equal(manifest.extracted.filter(item => item.type === 'style').length, 51);
  assert.equal(manifest.extracted.filter(item => item.type === 'script').length, 2);
  for (const item of manifest.extracted) {
    assert.match(item.file, /^(css|js)\/legado\/[\w.-]+\.(css|js)$/);
    const asset = path.join(root, item.file);
    assert.ok(fs.existsSync(asset), 'Missing asset: ' + item.file);
    const bytes = fs.readFileSync(asset);
    assert.equal(bytes.length, item.bytes, 'Unexpected size: ' + item.file);
    assert.equal(sha256(bytes), item.sha256, 'Content drift: ' + item.file);
  }
});

test('REV34: all extracted CSS files remain linked in the original order', () => {
  const css = manifest.extracted.filter(item => item.type === 'style');
  const links = [...html.matchAll(/<link\b[^>]*href=["']\/?(css\/legado\/[^"']+\.css)["'][^>]*>/gi)].map(match => match[1]);
  assert.deepEqual(links, css.map(item => item.file));
});

test('REV34: both legacy scripts are referenced and load in their documented order', () => {
  const scripts = manifest.extracted.filter(item => item.type === 'script');
  const references = [...html.matchAll(/<script\b[^>]*src=["']\/?(js\/legado\/[^"']+\.js)["'][^>]*>/gi)].map(match => match[1]);
  assert.deepEqual(references, scripts.map(item => item.file));
});
