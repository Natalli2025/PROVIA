'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const tabs = Array.from(document.querySelectorAll('nav button[data-view]'));
  const panels = Array.from(document.querySelectorAll('section.panel'));
  let authorized = false;
  let requestNumber = 0;
  let rowsCache = [];
  let writeEnabled = false;
  const setStatus = message => { $('connection').textContent = message; };
  const showAlert = message => { $('alert').hidden = !message; $('alert').textContent = message || ''; };
  const showPrivate = visible => {
    $('admin-content').hidden = !visible;
    if (!visible) {
      $('institution-rows').replaceChildren();
      $('stats').replaceChildren();
      $('overview-institutions').textContent = '—';
      $('institution-form').hidden = true;
      $('new-institution').hidden = true;
      $('load-audit').hidden = true;
      $('audit-rows').replaceChildren();
      $('sidebar-nav').hidden = true;
    }
  };
  const cell = (tr, value) => {
    const td = document.createElement('td');
    td.textContent = value == null ? '—' : String(value);
    tr.append(td);
  };
  const render = rows => {
    const body = $('institution-rows');
    rowsCache = rows;
    $('overview-institutions').textContent = String(rows.length);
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
      td.colSpan = 4;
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
      const actions = document.createElement('td');
      if (writeEnabled && item.id) {
        const edit = document.createElement('button');
        edit.type = 'button'; edit.textContent = 'Editar';
        edit.addEventListener('click', () => openForm(item));
        actions.append(edit);
      }
      tr.append(actions);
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
      writeEnabled = data.escrita_habilitada === true;
      $('new-institution').hidden = !writeEnabled;
      $('load-audit').hidden = !writeEnabled;
      $('audit-notice').hidden = writeEnabled;
      $('write-notice').hidden = writeEnabled;
      render(data.instituicoes);
      showPrivate(true);
      $('sidebar-nav').hidden = false;
      selectView(tabs.find(t => t.getAttribute('aria-pressed') === 'true')?.dataset.view || 'instituicoes');
      setStatus('Conectado · Administração Global');
    } catch {
      if (current !== requestNumber) return;
      setStatus('Falha de conexão');
      showAlert('Não foi possível carregar os dados. Tente novamente.');
    }
  }
  function openForm(item = {}) {
    if (!authorized || !writeEnabled) return;
    $('institution-id').value = item.id || '';
    $('institution-name').value = item.nome || '';
    $('institution-acronym').value = item.sigla || '';
    $('institution-cnpj').value = item.cnpj || '';
    $('institution-type').value = item.tipo || 'FACULDADE';
    $('institution-status').value = item.status || 'ATIVA';
    $('form-title').textContent = item.id ? 'Editar instituição' : 'Cadastrar instituição';
    $('institution-form').hidden = false;
  }
  $('new-institution').addEventListener('click', () => openForm());
  $('cancel-institution').addEventListener('click', () => { $('institution-form').hidden = true; });
  $('institution-form').addEventListener('submit', async event => {
    event.preventDefault();
    if (!authorized || !writeEnabled) return;
    const submit = $('save-institution');
    const current = requestNumber;
    submit.disabled = true;
    try {
      const token = await window.PROVIA_NEON_AUTH.token();
      if (!token || current !== requestNumber || !authorized) throw Error('Sessão expirada');
      const body = {
        id: $('institution-id').value || null,
        nome: $('institution-name').value,
        sigla: $('institution-acronym').value,
        cnpj: $('institution-cnpj').value,
        tipo: $('institution-type').value,
        status: $('institution-status').value
      };
      const response = await fetch('/api/admin-instituicoes-salvar', {
        method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify(body), cache: 'no-store'
      });
      if (current !== requestNumber || !authorized) return;
      if (!response.ok) throw Error('Operação não autorizada ou indisponível');
      $('institution-form').hidden = true;
      await load();
    } catch { if (current === requestNumber) showAlert('Não foi possível salvar. A operação exige homologação e autorização no servidor.'); }
    finally { submit.disabled = false; }
  });
  $('load-audit').addEventListener('click', async () => {
    if (!authorized || !writeEnabled) return;
    const current = requestNumber;
    const button = $('load-audit');
    button.disabled = true;
    try {
      const token = await window.PROVIA_NEON_AUTH.token();
      if (!token) throw Error('Sessão expirada');
      const response = await fetch('/api/admin-instituicoes-auditoria', {
        headers: { Authorization: 'Bearer ' + token }, cache: 'no-store'
      });
      if (!response.ok) throw Error('Consulta indisponível');
      const data = await response.json();
      if (current !== requestNumber || !authorized) return;
      if (!data.ok || !Array.isArray(data.eventos)) throw Error('Resposta inválida');
      const body = $('audit-rows');
      body.replaceChildren();
      if (!data.eventos.length) {
        const tr = document.createElement('tr');
        const td = document.createElement('td');
        td.colSpan = 4; td.textContent = 'Nenhum evento registrado.';
        tr.append(td); body.append(tr);
      }
      for (const evento of data.eventos) {
        const tr = document.createElement('tr');
        cell(tr, evento.criado_em ? new Date(evento.criado_em).toLocaleString('pt-BR') : null);
        cell(tr, evento.operacao);
        cell(tr, evento.instituicao_id);
        cell(tr, evento.ator_auth_id);
        body.append(tr);
      }
    } catch { showAlert('Não foi possível consultar a auditoria. Verifique a homologação do ambiente.'); }
    finally { button.disabled = false; }
  });
  function selectView(view) {
    if (!authorized || !panels.some(panel => panel.id === view)) return;
    tabs.forEach(tab => tab.setAttribute('aria-pressed', String(tab.dataset.view === view)));
    panels.forEach(panel => { panel.hidden = panel.id !== view; });
    document.querySelectorAll('[data-go]').forEach(button => {
      if (button.dataset.go === view) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
  }
  document.querySelectorAll('[data-go]').forEach(button => button.addEventListener('click', () => selectView(button.dataset.go)));
  tabs.forEach(button => button.addEventListener('click', () => {
    if (!authorized) return;
    selectView(button.dataset.view);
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
