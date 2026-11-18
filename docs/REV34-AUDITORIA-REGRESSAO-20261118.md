# PROVIA REV.34 — Auditoria de regressão estática (18/11/2026)

## Escopo e isolamento
- Branch de trabalho: `audit/rev34-regressao-estatica-20261118`, derivada de `rev34-modularizacao-validacao`.
- Referência protegida: `develop-rev33` (Design Orbit); produção V7 e Neon de produção não são alvos desta auditoria.
- Inspeção feita via GitHub, sem executar testes, migrations, SQL, deploy ou modificar ambientes.

## Evidências verificadas
1. `index.html` referencia 51 folhas `/css/legado/` na ordem sequencial e os scripts `/js/legado/aplicacao-principal.js`, `/js/neon-auth.bundle.js` e `/js/legado/restauracao-sessao.js`.
2. `docs/REV34-MODULARIZACAO-MANIFESTO.json` registra hashes dos 51 blocos CSS e dois blocos JS extraídos; o JavaScript principal tem 1.644.375 bytes segundo o manifesto. Os hashes não foram recalculados nesta auditoria.
3. `js/legado/restauracao-sessao.js` consulta `/api/me` com Bearer token, recebe perfis e chama `render()` após restauração.
4. `src/auth/neon-auth.js` expõe login, sessão, token, logout e recuperação/redefinição de senha.
5. `api/me.js` exige GET, valida ambiente, verifica token, assume `provia_api` na transação e consulta administração global e perfis acadêmicos.
6. `src/server/demandas-handler.js` aceita somente GET com flag explícita, valida ambiente, autenticação, parâmetros e escopo; usa `BEGIN READ ONLY` e `SET LOCAL ROLE provia_api`.
7. `tests/rev34-auth-isolation.test.js`, `tests/rev34-environment.test.js` e `tests/demandas-handler.test.js` contêm casos automatizados de isolamento, JWT e falhas fechadas. Inspeção do código dos testes não equivale à sua execução.
8. `.github/workflows/rev34-validation.yml` prevê `npm ci`, `npm test` e `npm run build` com Node 24, sem deploy.
9. `docs/REV34-DEMANDAS-RLS-VALIDACAO.md` registra 12 cenários SQL e a aplicação anterior da migração em homologação; não foram verificados logs originais do Neon.
10. `docs/REV34-STATUS-INTEGRACAO.md` registra pendências de login por perfil, testes reais de upload/download e homologação de navegador.

## Lacunas que impedem aprovação
- A consulta de conteúdo de `js/legado/aplicacao-principal.js` retornou vazio pelo conector nesta inspeção; não foi possível verificar diretamente todas as rotas, salas, handlers e dependências internas.
- Não houve execução de `npm test`, `npm run build`, testes HTTP autenticados nem navegação real no Preview.
- Não foram recalculados os hashes do manifesto nem comprovada equivalência visual REV.33/REV.34.
- A configuração de armazenamento ainda precisa de decisão consolidada: existem adaptadores R2 e Supabase, enquanto o documento de status aponta bucket não provisionado.
- Existem dois workflows com configurações distintas (Node 22/npm install e Node 24/npm ci); evitar declarar CI aprovado sem evidência de execução.

## Plano de validação sem risco à produção
1. Verificar no GitHub Actions a execução e os logs do workflow de validação da branch experimental.
2. Executar `npm ci && npm test` e `npm run build` apenas em ambiente isolado, com variáveis públicas de homologação e sem credenciais de produção.
3. Comparar hashes de CSS/JS e estrutura do HTML com o manifesto da modularização.
4. Executar regressão de navegador no Preview: entrada, login/logout, F5, recuperação de senha, menus, todas as salas, layout responsivo e erros de console/rede.
5. Exercitar perfis reais (admin global/institucional, coordenador, professor, aluno) e tentativas de acesso cruzado; preservar dados.
6. Validar GET de demandas sob RLS; manter POST/PUT/PATCH/DELETE bloqueados.
7. Escolher e homologar storage privado antes de habilitar upload/download.

## Parecer
**PENDENTE DE HOMOLOGAÇÃO.** Estrutura e controles estáticos identificados; equivalência funcional, resultados atuais de CI e integração ponta a ponta não comprovados.

## Verificação CI — 18/11/2026 (execução #95)
- GitHub Actions workflow `REV34 - Validacao isolada`, run ID `44314949522`, job ID `134838480195`: **success**.
- Logs examinados: **82 testes executados, 82 aprovados, 0 falhas, 0 ignorados**; `npm run build` concluído com sucesso.
- Novos testes de integridade: hashes SHA-256 e tamanhos de assets, ordem de 51 CSS e referência/ordem dos dois scripts legados: **3/3 aprovados**.
- Avisos não bloqueantes: `punycode` depreciado e ações checkout/setup-node executadas com compatibilidade forçada de Node 24; avaliar atualização futura das actions em PR isolado.
- O workflow não publica deploy e não acessa Neon; não comprova funcionamento no navegador, integração com banco real ou equivalência visual.
- Status separado do commit na Vercel: **failure**; consulta da API do projeto/deployment na equipe `provia6` retornou 404/nenhum projeto visível. **Causa ainda desconhecida**; não atribuir a erro de código sem logs.

### Decisão de engenharia
**GO para manter testes e melhorias não funcionais na branch de auditoria; NO-GO para merge em REV.33, produção V7 ou substituição do Preview de referência.** Critérios mínimos antes de promoção: deploy Preview acessível, ausência de 404 nos assets, teste de navegador das salas e perfis, login/logout/F5, isolamento ALFA/BETA, API HTTP real sob RLS e plano de rollback. Nenhuma mudança de schema, autenticação, runtime ou storage foi autorizada/realizada nesta verificação.
