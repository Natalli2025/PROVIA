'use strict';
const REV34_BRANCH_ID = 'br-wandering-rain-b555ej81';
const HOMOLOG_BRANCH_ID = 'br-lively-cloud-b53hds9q';
const profiles = Object.freeze({
  [REV34_BRANCH_ID]: Object.freeze({ endpoint: 'ep-empty-resonance-b5awk4c8', authUrl: null }),
  [HOMOLOG_BRANCH_ID]: Object.freeze({ endpoint: 'ep-spring-dew-b5fekedu',
    authUrl: 'https://ep-spring-dew-b5fekedu.neonauth.c-7.us-east-2.aws.neon.tech/neondb/auth' })
});
function getRev34Profile(env = process.env) {
  if (env.VERCEL_ENV === 'production' || env.PROVIA_ENV !== 'develop-rev34') throw new Error('ENVIRONMENT_NOT_ISOLATED');
  if (!Object.hasOwn(profiles, env.PROVIA_NEON_BRANCH_ID)) throw new Error('NEON_BRANCH_NOT_VERIFIED');
  const profile = profiles[env.PROVIA_NEON_BRANCH_ID];
  return profile;
}
function getRev34AuthUrl(env = process.env) {
  const profile = getRev34Profile(env);
  if (!profile.authUrl || env.NEON_AUTH_BASE_URL !== profile.authUrl) throw new Error('NEON_AUTH_ORIGEM_INVALIDA');
  return profile.authUrl;
}
module.exports = { REV34_BRANCH_ID, HOMOLOG_BRANCH_ID, getRev34Profile, getRev34AuthUrl };
