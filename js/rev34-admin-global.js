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
      const items = payload.instituicoes;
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
      function showArea(id) {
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
          content.append(el('h3', '', 'Instituições cadastradas (' + items.length + ')'), buildInstitutions(items));
          content.append(el('p', 'pv34-admin-note', 'Cadastro, edição e ativação exigem endpoints próprios e validação de permissões no servidor; não estão habilitados nesta tela.'));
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
  if (typeof carregarInstituicoesAdmin === 'function') carregarInstituicoesAdmin = carregar;
})();
