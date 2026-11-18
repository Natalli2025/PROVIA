'use strict';
/* REV34: extensão de apresentação, somente leitura; autorização permanece na API. */
(function () {
  const areas = [
    ['visao', 'Visão geral', 'Resumo operacional das instituições cadastradas'],
    ['instituicoes', 'Instituições', 'Clientes institucionais autorizados pela API'],
    ['usuarios', 'Usuários e vínculos', 'Gestão de administradores e vínculos institucionais'],
    ['organizacoes', 'Organizações externas', 'Relacionamento com organizações solicitantes'],
    ['contratos', 'Contratos e planos', 'Contratos, direitos e recursos habilitados'],
    ['atendimento', 'Central de Atendimento', 'Chamados e acompanhamento de suporte'],
    ['versoes', 'Versões e manutenção', 'Homologação, atualizações e manutenção'],
    ['auditoria', 'Permissões e auditoria', 'Controle de acessos e rastreabilidade']
  ];
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function cnpjValido(value) {
    const input = String(value || '').trim();
    if (!input) return true;
    if (!/^(?:\\d{14}|\\d{2}\\.\\d{3}\\.\\d{3}\\/\\d{4}-\\d{2})$/.test(input)) return false;
    const digits = input.replace(/\\D/g, '');
    if (/^(\\d)\\1{13}$/.test(digits)) return false;
    function digit(weights) {
      const sum = weights.reduce((total, weight, i) => total + Number(digits[i]) * weight, 0);
      const remainder = sum % 11;
      return remainder < 2 ? 0 : 11 - remainder;
    }
    return Number(digits[12]) === digit([5,4,3,2,9,8,7,6,5,4,3,2]) &&
      Number(digits[13]) === digit([6,5,4,3,2,9,8,7,6,5,4,3,2]);
  }
  function buildInstitutions(items) {
    const wrap = el('div', 'pv34-admin-table-wrap');
    const table = el('table', 'pv34-admin-table');
    const head = el('thead');
    const row = el('tr');
    ['Instituição', 'Sigla', 'Situação'].forEach(t => row.append(el('th', '', t)));
    head.append(row); table.append(head);
    const body = el('tbody');
    for (const item of items) {
      const tr = el('tr');
      [item.nome || 'Não informado', item.sigla || '—', item.status || 'Não informado'].forEach((value, i) => {
        const cell = el('td', i === 2 ? 'pv34-admin-status' : '', String(value));
        tr.append(cell);
      });
      body.append(tr);
    }
    table.append(body); wrap.append(table); return wrap;
  }
  async function carregar() {
    const mount = document.getElementById('provia-admin-instituicoes');
    if (!mount) return;
    mount.replaceChildren(el('p', '', 'Consultando instituições autorizadas...'));
    try {
      const token = await window.PROVIA_NEON_AUTH?.token?.();
      if (!token) throw new Error('Sessão indisponível.');
      const response = await fetch('/api/admin-instituicoes', {
        method: 'GET', headers: { Authorization: 'Bearer ' + token }, cache: 'no-store'
      });
      if (!response.ok) throw new Error('A consulta institucional não foi autorizada.');
      const payload = await response.json();
      if (payload.ok !== true || payload.admin_global !== true || !Array.isArray(payload.instituicoes)) {
        throw new Error('Resposta de autorização inválida.');
      }
      if (!mount.isConnected) return;
      let items = payload.instituicoes;
      let lastUpdated = new Date();
      async function refreshInstitutions() {
        const freshToken = await window.PROVIA_NEON_AUTH?.token?.();
        if (!freshToken) throw new Error('Sessão expirada.');
        const response = await fetch('/api/admin-instituicoes', { method: 'GET', headers: { Authorization: 'Bearer ' + freshToken }, cache: 'no-store' });
        if (!response.ok) throw new Error('Não foi possível atualizar as instituições.');
        const data = await response.json();
        if (data.ok !== true || data.admin_global !== true || !Array.isArray(data.instituicoes)) throw new Error('Resposta inválida da API.');
        return { instituicoes: data.instituicoes, consultedAt: new Date() };
      }
      const shell = el('div', 'pv34-admin-shell');
      const side = el('aside', 'pv34-admin-sidebar');
      side.append(el('div', 'pv34-admin-brand', 'PROVIA'));
      side.append(el('p', 'pv34-admin-sidecaption', 'CENTRAL DO PROPRIETÁRIO'));
      const nav = el('nav', 'pv34-admin-nav');
      nav.setAttribute('aria-label', 'Áreas da Administração Global');
      const main = el('main', 'pv34-admin-main');
      const intro = el('div', 'pv34-admin-intro');
      intro.append(el('p', 'pv34-admin-kicker', 'ADMINISTRAÇÃO GLOBAL'));
      intro.append(el('h2', '', 'Central de gestão da plataforma'));
      intro.append(el('p', '', 'Ambiente de controle PROVIA. Dados institucionais obtidos da API autorizada; demais recursos dependem de integração e homologação.'));
      main.append(intro);
      const content = el('div', 'pv34-admin-content');
      main.append(content);
      const buttons = [];
      let activeArea = null;
      let activeGeneration = 0;
      let institutionRequestId = 0;
      function showArea(id) {
        activeArea = id;
        const generation = ++activeGeneration;
        buttons.forEach(b => { b.classList.toggle('is-active', b.dataset.area === id); b.setAttribute('aria-current', b.dataset.area === id ? 'page' : 'false'); });
        content.replaceChildren();
        if (id === 'visao') {
          const cards = el('div', 'pv34-admin-cards');
          const c1 = el('section', 'pv34-admin-card');
          c1.append(el('span', '', 'Instituições cadastradas'), el('strong', '', String(items.length)), el('small', '', 'Consulta real da API'));
          const c2 = el('section', 'pv34-admin-card');
          c2.append(el('span', '', 'Instituições ativas'), el('strong', '', String(items.filter(i => String(i.status || '').toUpperCase() === 'ATIVA').length)), el('small', '', 'Calculado a partir da lista recebida'));
          cards.append(c1, c2); content.append(cards);
          content.append(el('h3', '', 'Instituições vinculadas'), buildInstitutions(items));
        } else if (id === 'instituicoes') {
          const heading = el('h3', '', 'Instituições cadastradas (' + items.length + ')');
          const toolbar = el('div', 'pv34-admin-toolbar');
          const search = el('input', 'pv34-admin-search');
          search.type = 'search'; search.placeholder = 'Buscar por instituição ou sigla'; search.setAttribute('aria-label', 'Buscar instituições');
          const status = el('select', 'pv34-admin-filter');
          status.setAttribute('aria-label', 'Filtrar situação');
          const statuses = [...new Set(items.map(i => String(i.status || 'Não informado')))].sort();
          for (const [value, label] of [['', 'Todas as situações'], ...statuses.map(v => [v, v])]) {
            const option = el('option', '', label); option.value = value; status.append(option);
          }
          const refresh = el('button', 'pv34-admin-refresh', 'Atualizar dados');
          refresh.type = 'button';
          const result = el('div', 'pv34-admin-results');
          const feedback = el('p', 'pv34-admin-note');
          feedback.setAttribute('role', 'status');
          function renderResults() {
            const term = search.value.trim().toLocaleLowerCase('pt-BR');
            const filtered = items.filter(i =>
              (!status.value || String(i.status || 'Não informado') === status.value) &&
              [i.nome, i.sigla].some(v => String(v || '').toLocaleLowerCase('pt-BR').includes(term))
            );
            result.replaceChildren(filtered.length ? buildInstitutions(filtered) : el('p', 'pv34-admin-empty', 'Nenhuma instituição corresponde aos filtros.'));
            feedback.textContent = filtered.length + ' de ' + items.length + ' instituições · Última consulta: ' + lastUpdated.toLocaleTimeString('pt-BR');
          }
          search.addEventListener('input', renderResults);
          status.addEventListener('change', renderResults);
          refresh.addEventListener('click', async () => {
            const requestId = ++institutionRequestId;
            refresh.disabled = true; feedback.textContent = 'Atualizando consulta autorizada...';
            try {
              const updated = await refreshInstitutions();
              if (activeArea !== 'instituicoes' || generation !== activeGeneration || requestId !== institutionRequestId || !result.isConnected) return;
              items = updated.instituicoes;
              lastUpdated = updated.consultedAt;
              heading.textContent = 'Instituições cadastradas (' + items.length + ')';
              const current = status.value;
              status.replaceChildren();
              for (const [value, label] of [['', 'Todas as situações'], ...[...new Set(items.map(i => String(i.status || 'Não informado')))].sort().map(v => [v, v])]) {
                const option = el('option', '', label); option.value = value; status.append(option);
              }
              status.value = current;
              renderResults();
            } catch (_) {
              if (activeArea === 'instituicoes' && generation === activeGeneration && requestId === institutionRequestId && result.isConnected)
                feedback.textContent = 'Falha ao atualizar. Os dados anteriores foram mantidos.';
            } finally { if (requestId === institutionRequestId) refresh.disabled = false; }
          });
          const createButton = el('button', 'pv34-admin-refresh', 'Cadastrar instituição');
          createButton.type = 'button';
          const createPanel = el('section', 'pv34-admin-pending');
          createPanel.hidden = true;
          const createForm = el('form', 'pv34-admin-form');
          const fields = [['nome','Nome da instituição','text'],['sigla','Sigla','text'],['cnpj','CNPJ (14 dígitos)','text']];
          const inputs = {};
          for (const [key,label,type] of fields) {
            const group = el('label', 'pv34-admin-field');
            group.append(el('span','',label));
            const input = el('input','pv34-admin-search'); input.type=type; input.required=key!=='cnpj'; input.maxLength=key==='nome'?200:key==='sigla'?40:18;
            group.append(input); createForm.append(group); inputs[key]=input;
          }
          inputs.cnpj.addEventListener('input', () => { inputs.cnpj.setCustomValidity(''); createFeedback.textContent=''; });
          const typeLabel=el('label','pv34-admin-field');
          typeLabel.append(el('span','','Tipo de instituição'));
          const typeInput=el('select','pv34-admin-filter');
          for (const type of ['FACULDADE','UNIVERSIDADE','CENTRO_UNIVERSITARIO','INSTITUTO','ESCOLA','OUTRO']) {
            const opt=el('option','',type.replaceAll('_',' ')); opt.value=type; typeInput.append(opt);
          }
          typeLabel.append(typeInput);createForm.append(typeLabel);
          const saveButton=el('button','pv34-admin-refresh','Salvar instituição');saveButton.type='submit';
          const createFeedback=el('p','pv34-admin-note');createFeedback.setAttribute('role','status');
          createForm.append(saveButton,createFeedback);
          createPanel.append(el('h3','','Nova instituição'),createForm);
          createButton.addEventListener('click',()=>{createPanel.hidden=!createPanel.hidden;});
          createForm.addEventListener('submit',async event=>{
            event.preventDefault();
            if (activeArea!=='instituicoes' || generation!==activeGeneration) return;
            if (!cnpjValido(inputs.cnpj.value)) {
              createFeedback.textContent='CNPJ inválido. Confira os 14 dígitos e os verificadores, ou deixe o campo vazio.';
              inputs.cnpj.setCustomValidity('CNPJ inválido. Confira os dígitos ou deixe vazio.');
              inputs.cnpj.reportValidity();
              return;
            }
            inputs.cnpj.setCustomValidity('');
            saveButton.disabled=true;createFeedback.textContent='Cadastrando instituição...';
            try {
              const token=await window.PROVIA_NEON_AUTH?.token?.();
              if(!token) throw new Error('Sessão indisponível');
              const response=await fetch('/api/admin-cadastrar-instituicao',{
                method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
                body:JSON.stringify({nome:inputs.nome.value,sigla:inputs.sigla.value,cnpj:inputs.cnpj.value,tipo:typeInput.value})
              });
              const data=await response.json();
              if(!response.ok || data.ok!==true) throw new Error(data.erro||'Cadastro não autorizado');
              if(activeArea!=='instituicoes'||generation!==activeGeneration||!createPanel.isConnected)return;
              createFeedback.textContent='Instituição cadastrada com sucesso.';
              createForm.reset();
              const updated=await refreshInstitutions();
              if(activeArea!=='instituicoes'||generation!==activeGeneration||!result.isConnected)return;
              items=updated.instituicoes;lastUpdated=updated.consultedAt;
              heading.textContent='Instituições cadastradas ('+items.length+')';
              status.replaceChildren();
              for(const value of ['',...[...new Set(items.map(i=>String(i.status||'Não informado')))].sort()]){
                const option=el('option','',value||'Todas as situações');option.value=value;status.append(option);
              }
              search.value='';renderResults();
            }catch(error){if(activeArea==='instituicoes'&&generation===activeGeneration&&createPanel.isConnected)createFeedback.textContent='Falha no cadastro: '+error.message;}
            finally{saveButton.disabled=false;}
          });
          toolbar.append(search, status, refresh, createButton);
          content.append(heading, toolbar, createPanel, result, feedback);
          renderResults();
          content.append(el('p', 'pv34-admin-note', 'Consulta e filtros em tempo real sobre dados autorizados. Cadastro disponível exclusivamente para Administrador Global na homologação. Edição e ativação permanecem indisponíveis.'));
        } else if (id === 'usuarios') {
          const heading = el('h3', '', 'Usuários e vínculos institucionais');
          const note = el('p', 'pv34-admin-note', 'Consulta autorizada somente leitura. Nenhum cadastro ou vínculo pode ser alterado nesta etapa.');
          const search = el('input', 'pv34-admin-search');
          search.type = 'search'; search.placeholder = 'Buscar por nome, e-mail, instituição ou perfil';
          search.setAttribute('aria-label', 'Buscar usuários e vínculos');
          const refresh = el('button', 'pv34-admin-refresh', 'Atualizar usuários');
          refresh.type = 'button';
          const feedback = el('p', 'pv34-admin-note'); feedback.setAttribute('role', 'status');
          const result = el('div', 'pv34-admin-results');
          const toolbar = el('div', 'pv34-admin-toolbar'); toolbar.append(search, refresh);
          content.append(heading, note, toolbar, feedback, result);
          let users = [];
          let userRequestId = 0;
          function renderUsers() {
            const term = search.value.trim().toLocaleLowerCase('pt-BR');
            const filtered = users.filter(u => [u.nome, u.email, u.instituicao_nome, u.perfil, u.status, u.vinculo_status]
              .some(v => String(v || '').toLocaleLowerCase('pt-BR').includes(term)));
            if (!filtered.length) {
              result.replaceChildren(el('p', 'pv34-admin-empty', users.length ? 'Nenhum usuário corresponde à busca.' : 'Nenhum usuário retornado pela API.'));
            } else {
              const wrap = el('div', 'pv34-admin-table-wrap');
              const table = el('table', 'pv34-admin-table');
              const head = el('thead'); const tr = el('tr');
              ['Usuário', 'E-mail', 'Situação', 'Instituição', 'Perfil', 'Vínculo'].forEach(v => tr.append(el('th', '', v)));
              head.append(tr); table.append(head);
              const body = el('tbody');
              filtered.forEach(u => {
                const row = el('tr');
                [u.nome, u.email, u.status, u.instituicao_nome, u.perfil, u.vinculo_status]
                  .forEach(v => row.append(el('td', '', String(v || '—'))));
                body.append(row);
              });
              table.append(body); wrap.append(table); result.replaceChildren(wrap);
            }
            feedback.textContent = filtered.length + ' de ' + users.length + ' registros de usuário/vínculo';
          }
          async function loadUsers() {
            const requestId = ++userRequestId;
            refresh.disabled = true; feedback.textContent = 'Consultando usuários autorizados...';
            try {
              const authToken = await window.PROVIA_NEON_AUTH?.token?.();
              if (!authToken) throw new Error('Sessão indisponível');
              const response = await fetch('/api/admin-usuarios-vinculos', {
                method: 'GET', headers: { Authorization: 'Bearer ' + authToken }, cache: 'no-store'
              });
              if (!response.ok) throw new Error('Consulta não autorizada ou permissão pendente (' + response.status + ')');
              const payload = await response.json();
              if (payload.ok !== true || payload.admin_global !== true || !Array.isArray(payload.usuarios)) throw new Error('Resposta inválida');
              if (activeArea !== 'usuarios' || generation !== activeGeneration || requestId !== userRequestId || !result.isConnected) return;
              users = payload.usuarios; renderUsers();
            } catch (error) {
              if (activeArea !== 'usuarios' || generation !== activeGeneration || requestId !== userRequestId || !result.isConnected) return;
              users = [];
              feedback.textContent = 'Consulta indisponível: ' + error.message + '. Nenhum dado fictício foi exibido.';
              result.replaceChildren();
            } finally { if (requestId === userRequestId) refresh.disabled = false; }
          }
          search.addEventListener('input', renderUsers);
          refresh.addEventListener('click', loadUsers);
          loadUsers();
        } else {
          const a = areas.find(a => a[0] === id);
          const panel = el('section', 'pv34-admin-pending');
          panel.append(el('h3', '', a[1]), el('p', '', a[2]), el('p', 'pv34-admin-note', 'Módulo previsto na estrutura aprovada. Integração funcional ainda não homologada nesta versão; nenhuma operação ou dado foi simulado.'));
          content.append(panel);
        }
      }
      for (const [id, label] of areas) {
        const b = el('button', 'pv34-admin-navitem', label);
        b.type = 'button'; b.dataset.area = id;
        b.addEventListener('click', () => showArea(id));
        buttons.push(b); nav.append(b);
      }
      side.append(nav); shell.append(side, main);
      mount.replaceChildren(shell);
      const legacyHeading = mount.closest('.panel');
      if (legacyHeading) legacyHeading.classList.add('pv34-admin-host');
      showArea('visao');
    } catch (error) {
      if (mount.isConnected) mount.replaceChildren(el('p', 'pv34-admin-error', 'Não foi possível carregar a Administração Global. Verifique sua sessão e as permissões de acesso.'));
      console.error('PROVIA Admin:', error.message);
    }
  }
  // O legado pode reconstruir o painel depois do carregamento inicial.
  // Reaplica a central REV.34 apenas quando o host for recriado, sem
  // interferir na autenticacao ou nos demais ambientes.
  let mounting = false;
  let currentMount = null;
  function ensureAdminPanel() {
    let mount = document.getElementById('provia-admin-instituicoes');
    // Compatibilidade: algumas rotas do legado recriam o painel sem o ID
    // usado pela extensão. Reconhecer somente a tela administrativa real.
    if (!mount) {
      const app = document.getElementById('app');
      const heading = app && [...app.querySelectorAll('h1,h2,h3')].find(node =>
        node.textContent.trim() === 'Administração Global — PROVIA');
      const panel = heading && heading.closest('.panel');
      if (panel && /Instituições cadastradas/.test(panel.textContent)) {
        mount = document.createElement('div');
        mount.id = 'provia-admin-instituicoes';
        panel.replaceChildren(mount);
        panel.classList.add('pv34-admin-host');
      }
    }
    if (!mount || mounting) return;
    if (mount === currentMount && mount.querySelector('.pv34-admin-shell')) return;
    if (mount.querySelector('.pv34-admin-shell')) { currentMount = mount; return; }
    mounting = true;
    currentMount = mount;
    Promise.resolve(carregar()).catch(error => {
      console.error('PROVIA REV.34: falha ao montar painel', error);
    }).finally(() => { mounting = false; });
  }
  if (typeof carregarInstituicoesAdmin === 'function') carregarInstituicoesAdmin = carregar;
  function startObserver() {
    const app = document.getElementById('app');
    if (!app) return;
    const observer = new MutationObserver(() => ensureAdminPanel());
    observer.observe(app, { childList: true, subtree: true });
    ensureAdminPanel();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startObserver, { once: true });
  else startObserver();
})();
