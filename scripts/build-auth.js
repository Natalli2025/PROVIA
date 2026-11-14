'use strict';
const { getRev34AuthUrl } = require('../src/server/rev34-profile');
const { buildSync } = require('esbuild');
const { delimiter } = require('node:path');
// Only the validated public URL is embedded, never the process.env object.
const authUrl = getRev34AuthUrl();
buildSync({ entryPoints: ['src/auth/neon-auth.js'], bundle: true, format: 'iife', platform: 'browser',
  nodePaths: (process.env.NODE_PATH || '').split(delimiter).filter(Boolean),
  outfile: 'js/neon-auth.bundle.js', define: { __PROVIA_AUTH_URL__: JSON.stringify(authUrl) } });
