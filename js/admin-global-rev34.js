'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const tabs = Array.from(document.querySelectorAll('nav button[data-view]'));
  const panels = Array.from(document.querySelectorAll('section.panel'));
  let authorized = false;
  let requestNumber = 0;
  const setStatus = message => { $('connection').textContent = message; };
  const showAlert = message => { $('alert').hidden = !message; $('alert').textContent = message || ''; };
  const showPrivate = visible => {
    $('admin-content').hidden = !visible;
    if (!visible) {
      $('institution-rows').replaceChildren();
      $('stats').replaceChildren();
    }
  };
  const cell = (tr, value) => {
    const td = document.createElement('td');
    td.textContent = value == null ? '—' : String(value);
    tr.append(td);
  };
  const render = rows => {
    const body = $('institution-rows');
    body.replaceChildren();
    $('stats').replaceChildren();
    const stat = document.createElement('div');
    stat.className = 'stat';
    const number = document.createElement('strong');
    number.textContent = String(rows.length);
    const label = document.createElement('span');
    label.textContent = 'Instituições cadastradas';
    stat.append(number, label);
    $('stats').append(stat);
    if (!rows.length) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 3;
      td.textContent = 'Nenhuma instituição cadastrada.';
      tr.append(td);
      body.append(tr);
      return;
    }
    for (const item of rows) {
      const tr = document.createElement('tr');
      cell(tr, item.nome || item.nome_fantasia);
      cell(tr, item.sigla);
      cell(tr, item.status);
      body.append(tr);
    }
  };
  async function load() {
    const current = ++requestNumber;
    authorized = false;
    showPrivate(false);
    showAlert('');
    setStatus('Verificando autorização…');
    const auth = window.PROVIA_NEON_AUTH;
    if (!auth || typeof auth.token !== 'function') {
      setStatus('Autenticação indisponível');
      showAlert('O módulo Neon Auth não foi carregado.');
      return;
    }
    try {
      const token = await auth.token();
      if (current !== requestNumber) return;
      if (!token) {
        setStatus('Sessão não autenticada');
        showAlert('Entre na plataforma com uma conta de Administrador Global.');
        return;
      }
      const response = await fetch('/api/admin-instituicoes', {
        method: 'GET', headers: { Authorization: 'Bearer ' + token }, cache: 'no-store'
      });
      const data = await response.json();
      if (current !== requestNumber) return;
      if (!response.ok || data.ok !== true || data.admin_global !== true) {
        setStatus(response.status === 403 ? 'Acesso negado' : 'Serviço indisponível');
        showAlert(response.status === 403 ? 'Acesso exclusivo da Administração Global.' : 'Não foi possível consultar as instituições.');
        return;
      }
      if (!Array.isArray(data.instituicoes)) throw new Error('Invalid response');
      authorized = true;
      render(data.instituicoes);
      showPrivate(true);
      setStatus('Conectado · Administração Global');
    } catch {
      if (current !== requestNumber) return;
      setStatus('Falha de conexão');
      showAlert('Não foi possível carregar os dados. Tente novamente.');
    }
  }
  tabs.forEach(button => button.addEventListener('click', () => {
    if (!authorized) return;
    tabs.forEach(tab => tab.setAttribute('aria-pressed', String(tab === button)));
    panels.forEach(panel => { panel.hidden = panel.id !== button.dataset.view; });
  }));
  $('refresh').addEventListener('click', load);
  window.addEventListener('pageshow', load);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
  document.addEventListener('provia:auth-changed', load);
  document.addEventListener('provia:logout', () => {
    requestNumber++;
    authorized = false;
    showPrivate(false);
    setStatus('Sessão encerrada');
    showAlert('Entre novamente para acessar a Administração Global.');
  });
  load();
})();
