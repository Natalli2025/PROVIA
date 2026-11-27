'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const PUBLIC_FILES = Object.freeze(["css/legado/01-estilos.css","css/legado/02-estilos.css","css/legado/03-estilos.css","css/legado/04-estilos.css","css/legado/05-estilos.css","css/legado/06-estilos.css","css/legado/07-estilos.css","css/legado/08-provia-premium-header-footer.css","css/legado/09-news-restored-style.css","css/legado/10-provia-refinamento-institucional-2026.css","css/legado/11-estilos.css","css/legado/12-provia-revisao-elegante-final.css","css/legado/13-provia-header-refinement.css","css/legado/14-provia-header-final-typography.css","css/legado/15-provia-logo-cena.css","css/legado/16-provia-footer-room-scope.css","css/legado/17-provia-footer-room-waves-v2.css","css/legado/18-provia-home-waves-v1.css","css/legado/19-provia-temas-por-ambiente-rev226.css","css/legado/20-provia-rev238-auth.css","css/legado/21-provia-rev239-access-fix.css","css/legado/22-provia-rev2310-compact.css","css/legado/23-rev2312-styles.css","css/legado/24-rev2313-status.css","css/legado/25-rev24-code-styles.css","css/legado/26-rev25-icons.css","css/legado/27-rev251-style.css","css/legado/28-estilos.css","css/legado/29-rev256-teacher-links.css","css/legado/30-rev257-picker-css.css","css/legado/31-rev258-professional-picker.css","css/legado/32-rev259-academic-table.css","css/legado/33-rev261-status-controls.css","css/legado/34-rev262-status-icon.css","css/legado/35-rev268-style.css","css/legado/36-rev269-style.css","css/legado/37-cc2711-style.css","css/legado/38-cc2712-style.css","css/legado/39-cc2713-style.css","css/legado/40-cc2714-style.css","css/legado/41-cc2717-align-style.css","css/legado/42-estilos.css","css/legado/43-estilos.css","css/legado/44-estilos.css","css/legado/45-estilos.css","css/legado/46-pv295-styles.css","css/legado/47-pv296-styles.css","css/legado/48-pv30-style.css","css/legado/49-pv301-style.css","css/legado/50-estilos.css","css/legado/51-estilos.css","css/rev34-admin-global.css","demandas.html","index.html","js/legado/aplicacao-principal.js","js/legado/restauracao-sessao.js","js/neon-auth.bundle.js","js/rev34-admin-global.js","js/rev34-demandas.js","js/rev34-navegacao.js","js/rev34-identidade.js","js/rev34-acesso-institucional.js","logo-provia.jpg"]);

function hash(file) {
  return crypto.createHash('sha256')
    .update(fs.readFileSync(file))
    .digest('hex');
}

function buildPublic(root, output) {
  root = path.resolve(root);
  output = path.resolve(output);

  if (output === root || fs.existsSync(output)) {
    throw new Error('PUBLIC_OUTPUT_ALREADY_EXISTS');
  }

  for (const file of PUBLIC_FILES) {
    const source = path.join(root, file);

    if (!fs.lstatSync(source).isFile()) {
      throw new Error('INVALID_PUBLIC_SOURCE');
    }
  }

  fs.mkdirSync(output, { recursive: false });

  for (const file of PUBLIC_FILES) {
    const source = path.join(root, file);
    const target = path.join(output, file);

    fs.mkdirSync(path.dirname(target), {
      recursive: true
    });

    fs.copyFileSync(source, target);

    if (hash(source) !== hash(target)) {
      throw new Error('PUBLIC_FILE_HASH_MISMATCH');
    }
  }

  return PUBLIC_FILES.length;
}

if (require.main === module) {
  const root = path.resolve(__dirname, '..');
  const count = buildPublic(root, path.join(root, 'dist'));

  console.log(`PUBLIC_BUILD_OK: ${count} files`);
}

module.exports = { buildPublic, PUBLIC_FILES };