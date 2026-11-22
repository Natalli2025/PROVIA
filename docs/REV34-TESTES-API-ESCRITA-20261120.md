# REV.34 — Testes do handler de escrita (2026-11-20)

## Escopo executado
Código real `src/server/demandas-write-handler.js` lido do commit de implementação na branch `feat/rev34-demandas-sql-seguranca-20261120` e avaliado em executor JavaScript isolado com mocks de `validateRev34Environment`, `assertUuid`, JWT e cliente SQL. Não houve chamada HTTP real, deploy nem conexão PostgreSQL nesta bateria.

10 cenários executados: criar 201, transicionar 200, payload inválido 400, GET 405, erros SQL 42501→403, 40001→409, 22023→409, 23514→409, P0002→404, 08006→503. **10/10 passaram**.

## Arquivo de regressão
`tests/rev34-demandas-write-handler.test.js` adicionado à branch, com 14 casos planejados de validação, feature flag, autenticação, SQL parametrizado e rollback. **O arquivo de testes ainda não foi executado pelo Node nem no GitHub Actions nesta etapa.** GitHub não retornou workflow runs para o commit de criação dos testes.

## Pendências
1. Rodar `npm test` e `npm run build` em ambiente CI; investigar eventuais falhas.
2. HTTP real com JWT e banco Neon temporário após aprovação da configuração segura.
3. Teste de duas conexões PostgreSQL persistentes (script criado, ainda não executado).
4. Revisar mapeamento de `22023` (entrada inválida vs transição inválida) e padronizar erro de integridade.
5. Confirmar semântica de `req.body` no runtime Vercel e limites de tamanho.
6. Migration não liberada para homologação; V7 e REV.33 preservadas.
