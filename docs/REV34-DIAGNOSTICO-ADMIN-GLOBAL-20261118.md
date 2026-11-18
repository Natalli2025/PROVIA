# PROVIA REV.34 — Diagnóstico da Administração Global (18/11/2026)

## Evidência no código implantado
Branch: `audit/rev34-regressao-estatica-20261118`.
Arquivo: `js/legado/aplicacao-principal.js` (blob `db3093875f5f7ba81dd27bd2f31224e810c3a9b4`).

A função `render()` trata `st.page === 'admin-global'` e, quando `proviaAuthState.autenticado` e `admin_global` são verdadeiros, monta somente um painel com título, parágrafo e contêiner `#provia-admin-instituicoes`. A função `carregarInstituicoesAdmin()` chama GET `/api/admin-instituicoes`, gera o título "Instituições cadastradas" e um parágrafo por instituição. Não há, nesse fluxo, renderização de navegação lateral, cartões, indicadores, contratos ou central de atendimento.

A API `api/admin-instituicoes.js` é somente GET; exige JWT, ambiente homologado, `provia_api` e `provia.usuario_e_admin_global()`; retorna instituições de `provia.admin_listar_instituicoes()`. Não oferece operações de gestão por essa rota.

## Diagnóstico
A tela simplificada é o comportamento codificado no frontend, não um problema de CSS nem ausência de dados da listagem. O login real e a lista ALFA/BETA apresentados no Preview confirmam apenas autenticação e leitura institucional, não os módulos completos do painel.

A extração conservadora do HTML para `css/legado` e `js/legado` preservou o conteúdo existente; portanto, não há evidência de que a modularização tenha removido um painel completo dessa mesma versão. É necessário localizar o artefato aprovado original (ou seu commit/branch) antes de declarar "restauração" ou reproduzir seu layout.

## Critérios para recuperação
1. Localizar a implementação visual aprovada em commit/branch/artefato de referência, distinguindo protótipo de código funcional.
2. Comparar o painel aprovado com o bloco `admin-global` atual e mapear rotas/APIs reais de cada módulo.
3. Integrar incrementalmente somente na branch experimental, sem inventar dados ou conceder permissões pelo frontend.
4. Preservar autenticação, isolamento de Neon, `develop-rev33`, produção V7 e produção Neon.
5. Executar CI e homologação real de navegador, incluindo perfis e RLS ALFA/BETA, antes de qualquer promoção.

**Status:** causa da tela vazia identificada; recuperação visual ainda não executada, por faltar identificar o código-fonte exato do painel anteriormente aprovado.
