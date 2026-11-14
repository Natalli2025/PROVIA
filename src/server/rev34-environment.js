'use strict';
const { REV34_BRANCH_ID, HOMOLOG_BRANCH_ID, getRev34Profile, getRev34AuthUrl } = require('./rev34-profile');
function validateRev34Environment(env = process.env) {
  let profile;
  try { profile = getRev34Profile(env); }
  catch (error) { return { ok: false, code: error.message }; }
  if (typeof env.DATABASE_URL !== 'string' || !env.DATABASE_URL.trim()) return { ok: false, code: 'DATABASE_URL_MISSING' };
  try {
    const url = new URL(env.DATABASE_URL);
    const hosts = [profile.endpoint, profile.endpoint + '-pooler'].map(e => e + '.c-7.us-east-2.aws.neon.tech');
    if (!['postgres:', 'postgresql:'].includes(url.protocol) || !hosts.includes(url.hostname) ||
        url.pathname !== '/neondb' || decodeURIComponent(url.username) !== 'provia_backend' ||
        url.hash || (url.port && url.port !== '5432')) throw new Error('invalid');
    for (const key of url.searchParams.keys()) {
      if (!['sslmode', 'channel_binding'].includes(key)) throw new Error('invalid');
    }
    if (url.searchParams.getAll('sslmode').length !== 1 ||
        !['require', 'verify-full'].includes(url.searchParams.get('sslmode'))) throw new Error('invalid');
  } catch { return { ok: false, code: 'DATABASE_URL_INVALID' }; }
  if (profile.authUrl) {
    try { getRev34AuthUrl(env); }
    catch { return { ok: false, code: 'AUTH_BRANCH_MISMATCH' }; }
  }
  // Configuration guard only; live grants and authorization still need testing.
  return { ok: true, branchId: env.PROVIA_NEON_BRANCH_ID };
}
module.exports = { REV34_BRANCH_ID, HOMOLOG_BRANCH_ID, validateRev34Environment };
