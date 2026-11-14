'use strict';
/**
 * REV.34 bridge: link to Central do Proprietario only after the server
 * confirms ADMIN_GLOBAL. This is navigation, never an authorization boundary.
 */
(() => {
  const LINK_ID = 'provia-rev34-admin-link';
  let inFlight = false;
  let authorized = false;
  function removeLink() {
    document.getElementById(LINK_ID)?.remove();
  }
  function mountLink() {
    if (!authorized || document.getElementById(LINK_ID)) return;
    const header = document.querySelector('header') || document.querySelector('nav');
    if (!header) return;
    const a = document.createElement('a');
    a.id = LINK_ID;
    a.href = '/admin-global-rev34.html';
    a.textContent = 'Central do Proprietário';
    a.setAttribute('aria-label', 'Abrir Central do Proprietário PROVIA REV.34');
    a.style.cssText = 'display:inline-flex;align-items:center;margin:8px;padding:10px 14px;border:1px solid #cbdcf0;border-radius:10px;color:#155b9b;background:#fff;font-weight:700;text-decoration:none;font-size:14px';
    header.appendChild(a);
  }
  async function verify() {
    if (inFlight) return;
    inFlight = true;
    try {
      const auth = window.PROVIA_NEON_AUTH;
      if (!auth || typeof auth.token !== 'function') { authorized = false; removeLink(); return; }
      const token = await auth.token();
      if (!token) { authorized = false; removeLink(); return; }
      const response = await fetch('/api/me', {
        method: 'GET', headers: { Authorization: 'Bearer ' + token }, cache: 'no-store'
      });
      const data = response.ok ? await response.json() : null;
      authorized = Boolean(data?.ok === true && data?.admin_global === true);
      if (authorized) mountLink(); else removeLink();
    } catch { authorized = false; removeLink(); }
    finally { inFlight = false; }
  }
  window.addEventListener('pageshow', verify);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) verify();
  });
  document.addEventListener('provia:auth-changed', verify);
  document.addEventListener('provia:logout', () => { authorized = false; removeLink(); });
  const observer = new MutationObserver(() => {
    if (authorized) mountLink();
  });
  observer.observe(document.body, { childList: true, subtree: true });
  verify();
})();
