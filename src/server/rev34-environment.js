'use strict';

// REV.34: nunca permitir que uma rota nova use DATABASE_URL sem isolamento verificado.
// O identificador de branch é declarado explicitamente na configuração da Vercel.
const REV34_BRANCH_ID = 'br-wandering-rain-b555ej81';

function validateRev34Environment(env = process.env) {
  if (env.PROVIA_ENV !== 'develop-rev34') {
    return { ok: false, code: 'ENVIRONMENT_NOT_ISOLATED' };
  }
  if (env.PROVIA_NEON_BRANCH_ID !== REV34_BRANCH_ID) {
    return { ok: false, code: 'NEON_BRANCH_NOT_VERIFIED' };
  }
  if (typeof env.DATABASE_URL !== 'string' || !env.DATABASE_URL.trim()) {
    return { ok: false, code: 'DATABASE_URL_MISSING' };
  }
  let url;
  try {
    url = new URL(env.DATABASE_URL);
  } catch {
    return { ok: false, code: 'DATABASE_URL_INVALID' };
  }
  if (!['postgres:', 'postgresql:'].includes(url.protocol) ||
      !url.hostname.endsWith('.neon.tech') ||
      !url.username || !url.pathname || url.pathname === '/') {
    return { ok: false, code: 'DATABASE_URL_INVALID' };
  }
  // Env vars alone are not cryptographic proof of a branch: verify connection
  // against Neon API / branch endpoint before deploying any write route.
  return { ok: true, branchId: REV34_BRANCH_ID };
}

module.exports = { REV34_BRANCH_ID, validateRev34Environment };
