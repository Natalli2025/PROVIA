'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { safeErrorCode } = require('../src/server/safe-error-code');

const SECRET = 'SIMULATED_PRIVATE_INTERNAL_DATA';

const allowed = [
  '08000', '08001', '08003', '08004', '08006', '08P01',
  '22023', '23502', '23503', '23505', '23514',
  '25006', '25P02', '28000', '28P01',
  '40001', '40P01', '42501', '42601', '42703',
  '42883', '42P01', '53300', '55000', '55P03',
  '57014', '57P01', '57P02', '57P03', 'P0002',
  'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT',
  'ENOTFOUND', 'EAI_AGAIN',
  'PROVIA_DB_ROLE_UNSAFE', 'INVALID_UUID'
];

for (const code of allowed) {
  test('Sanitizer preserves allowed code ' + code, () => {
    assert.equal(
      safeErrorCode({
        code,
        message: SECRET,
        detail: SECRET,
        stack: SECRET
      }),
      code
    );
  });
}

const rejected = [
  ['unknown code', { code: SECRET }],
  ['name', { name: SECRET }],
  ['message', { message: SECRET }],
  ['object code', { code: { secret: SECRET } }],
  ['array code', { code: ['23505'] }],
  ['numeric code', { code: 23505 }],
  ['newline injection', { code: '23505\n' + SECRET }],
  ['carriage return', { code: '23505\r' + SECRET }],
  ['leading whitespace', { code: ' 23505' }],
  ['trailing whitespace', { code: '23505 ' }],
  ['lowercase code', { code: 'econnreset' }],
  ['empty code', { code: '' }],
  ['null', null],
  ['undefined', undefined],
  ['string', SECRET],
  ['getter', {
    get code() { throw new Error(SECRET); }
  }],
  ['proxy', new Proxy({}, {
    get() { throw new Error(SECRET); }
  })],
  ['symbol code', { code: Symbol(SECRET) }],
  ['boxed string', { code: new String('23505') }]
];

for (const [name, input] of rejected) {
  test('Sanitizer rejects ' + name, () => {
    assert.equal(safeErrorCode(input), 'UNCLASSIFIED');
  });
}
