'use strict';

const allowedCodes = new Set([
  '08000', '08001', '08003', '08004', '08006', '08P01',
  '22023', '23502', '23503', '23505', '23514',
  '25006', '25P02', '28000', '28P01',
  '40001', '40P01', '42501', '42601', '42703',
  '42883', '42P01', '53300', '55000', '55P03',
  '57014', '57P01', '57P02', '57P03', 'P0002',
  'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT',
  'ENOTFOUND', 'EAI_AGAIN',
  'PROVIA_DB_ROLE_UNSAFE', 'INVALID_UUID'
]);

function safeErrorCode(error) {
  try {
    const code = error?.code;

    return typeof code === 'string' && allowedCodes.has(code)
      ? code
      : 'UNCLASSIFIED';
  } catch {
    return 'UNCLASSIFIED';
  }
}

module.exports = { safeErrorCode };
