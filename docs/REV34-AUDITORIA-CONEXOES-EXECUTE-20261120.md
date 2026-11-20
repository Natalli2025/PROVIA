# PROVIA REV.34 — Auditoria de conexões e EXECUTE (20/11/2026)

**Escopo:** branch isolada `audit/rev34-regressao-estatica-20261118`; Neon homologação `br-lively-cloud-b53hds9q`. Somente leitura no banco; sem merge.

## Evidências PostgreSQL
1. As 12 funções no esquema `provia` (11 `SECURITY DEFINER`, uma `SECURITY INVOKER`) possuem ACL explícita `{neondb_owner=X/neondb_owner,provia_api=X/neondb_owner}`. Não aparece `PUBLIC` nessas ACLs.
2. `provia_backend` não tem `EXECUTE` efetivo nessas funções, nem SELECT efetivo nas 19 tabelas. O fluxo da API depende de `SET LOCAL ROLE provia_api`.
3. `provia_backend_login` tem `BYPASSRLS` e SELECT efetivo nas 19 tabelas; deve permanecer fora das conexões de API voltadas a usuários.
4. `provia.auth_usuario_id()` lê `current_setting('app.usuario_auth_id',true)`. O banco confia no contexto da sessão; portanto, o backend deve derivar essa identidade exclusivamente de token verificado e nunca de dados enviados pelo cliente.
5. ACL do esquema `provia`: USAGE para `provia_api` e `provia_backend`, sem concessão PUBLIC explícita.

## Evidências de código na branch auditada
- `src/server/rev34-environment.js` exige `DATABASE_URL` de `provia_backend`, endpoint de branch permitido e `PROVIA_ENV=develop-rev34`, recusando `VERCEL_ENV=production`.
- `api/admin-cadastrar-instituicao.js`, `api/admin-instituicoes.js` e `api/admin-usuarios-vinculos.js`: validam ambiente e token; iniciam transação, fazem `SET LOCAL ROLE provia_api` e definem `app.usuario_auth_id` a partir do token verificado.
- `api/db-health.js`: usa `DATABASE_URL` sem chamar `validateRev34Environment()`; embora sua resposta pública não inclua detalhes da conexão, o guard de ambiente é inconsistente.
- `api/_auth.js`: delega validação de JWT a `src/server/neon-session`; validar o código do verificador e suas claims em etapa subsequente.

## Prioridades
**P1**: inventário completo das rotas que usam `DATABASE_URL` ou credenciais privilegiadas; corrigir guard de ambiente em `db-health` somente após avaliação de compatibilidade da REV.34.
**P1**: testes de autorização negativos para `SECURITY DEFINER` com identidade ausente, não-admin e vínculos de outras instituições.
**P1**: garantir que `provia_backend_login` não é usado em variáveis Vercel da REV.34; verificar metadados sem revelar valores.
**P2**: unificar validação CNPJ e documentar paginação para `admin_listar_usuarios_vinculos`.

## Restrições
Não alterar Neon, REV.33, `main`/produção V7, nem fazer merge sem autorização expressa.
