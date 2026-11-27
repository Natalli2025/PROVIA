'use strict';
const { getRev34Profile, getRev34AuthUrl } = require('../src/server/rev34-profile');
const { buildSync } = require('esbuild');
const { delimiter } = require('node:path');
// Only the validated public URL is embedded, never the process.env object.
const profile = getRev34Profile();
if (!profile.authUrl && process.env.NEON_AUTH_BASE_URL) {
  throw new Error('NEON_AUTH_ORIGEM_INVALIDA');
}
const authUrl = profile.authUrl ? getRev34AuthUrl() : null;
buildSync({ entryPoints: ['src/auth/neon-auth.js'], bundle: true, minify: true, format: 'iife', platform: 'browser',
  nodePaths: (process.env.NODE_PATH || '').split(delimiter).filter(Boolean),
  outfile: 'js/neon-auth.bundle.js', define: { __PROVIA_AUTH_URL__: JSON.stringify(authUrl) } });
