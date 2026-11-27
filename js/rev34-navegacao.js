'use strict';

(() => {
  const id = 'provia-rev34-institutional-access';
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  function authorized() {
    if (typeof proviaAuthState === 'undefined') return false;
    const state = proviaAuthState;

    return state?.autenticado === true &&
      Array.isArray(state.perfis_academicos) &&
      state.perfis_academicos.some(profile =>
        profile &&
        typeof profile.instituicao_id === 'string' &&
        uuid.test(profile.instituicao_id) &&
        ['ADMIN_INSTITUICAO','COORDENADOR','PROFESSOR','ALUNO']
          .includes(profile.perfil)
      );
  }

  function sync() {
    const current = document.getElementById(id);

    if (!authorized()) {
      current?.remove();
      return;
    }

    if (current) return;

    const panel = document.createElement('aside');
    panel.id = id;
    panel.setAttribute('aria-label', 'Ambiente institucional');
    panel.style.cssText =
      'position:fixed;bottom:16px;right:16px;z-index:900;' +
      'max-width:calc(100vw - 32px);padding:12px;' +
      'background:#fff;color:#17334d;border:1px solid #cbd5e1;' +
      'border-radius:12px;box-shadow:0 4px 18px #0002;';

    const label = document.createElement('div');
    label.textContent = 'REV.34 | Homologacao';
    label.style.cssText =
      'font-size:11px;font-weight:600;margin-bottom:6px;';

    const link = document.createElement('a');
    link.href = '/demandas.html';
    link.className = 'btn';
    link.textContent = 'Demandas institucionais';
    link.style.cssText =
      'display:inline-block;background:#17334d;color:#fff;' +
      'padding:10px 14px;border-radius:8px;text-decoration:none;';

    panel.append(label, link);
    document.body.append(panel);
  }

  function start() {
    sync();

    const observer = new MutationObserver(sync);
    observer.observe(document.body, {
      childList: true,
      subtree: true
    });

    window.addEventListener('pageshow', sync);
    window.addEventListener('focus', sync);
    document.addEventListener('visibilitychange', sync);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, {
      once: true
    });
  } else {
    start();
  }
})();