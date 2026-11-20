# PROVIA REV.34 — Auditoria de privilégios e funções (20/11/2026)

Escopo: Neon **homologação** `br-lively-cloud-b53hds9q`; GitHub `audit/rev34-regressao-estatica-20261118`. Inspeção somente leitura; nenhuma migration executada.

## Evidências
- 19 tabelas no esquema `provia`; RLS ativa em 8; apenas `demandas`, `instituicoes` e `projetos` têm políticas SELECT para `provia_api`.
- `has_table_privilege('provia_api',...)`: SELECT somente nessas 3 tabelas; INSERT/UPDATE falso em todas as 19.
- `provia_backend`: sem SELECT direto nas 19 tabelas; `provia_backend_login`: SELECT efetivo nas 19, `rolbypassrls=true`.
- 11 funções `SECURITY DEFINER`, todas pertencentes a `neondb_owner`; `provia_api` tem EXECUTE nas 11.
- Funções administrativas de listagem/cadastro verificam `provia.usuario_e_admin_global()`. `rev34_admin_aceitar_responsabilidade` valida identidade, vínculo pendente e e-mail verificado. `meus_perfis_academicos` restringe vínculos ativos.
- `rev34_admin_salvar_instituicao` permite criação/edição e `rev34_admin_vincular_responsavel` cria vínculo pendente. A presença dessas funções no banco não implica que a interface exponha essas operações.
- APIs verificadas (`api/admin-instituicoes.js`, `api/admin-usuarios-vinculos.js`, `api/admin-cadastrar-instituicao.js`) validam o perfil de ambiente, JWT, executam `SET LOCAL ROLE provia_api` e configuram `app.usuario_auth_id` dentro da transação. `src/server/rev34-environment.js` exige usuário `provia_backend` na URL da conexão.
- A função `admin_cadastrar_instituicao` valida comprimento do CNPJ, mas não seus dígitos verificadores: a API realiza validação mais forte. O acesso direto à função por outro caminho autorizado precisa ser testado.
- A função `admin_listar_usuarios_vinculos` limita o resultado a 500 linhas; prever paginação antes de escalar.

## Riscos e próximos testes
1. **Alta** — Inventariar todas as rotas e segredos que possam usar `provia_backend_login`, inclusive legados, sem revelar credenciais. Confirmar que não é usado em endpoints acessíveis ao usuário.
2. **Alta** — Testar chamadas diretas a cada função `SECURITY DEFINER` como usuário não administrador, sem identidade e com identidades ALFA/BETA/GAMA. O privilégio EXECUTE não significa autorização interna.
3. **Alta** — Verificar comportamento de funções com `search_path` fixo e possíveis caminhos alternativos de escrita. Auditar grants para PUBLIC e demais papéis.
4. **Alta** — Testar isolamento em `demandas`, `projetos` e `instituicoes`, incluindo cenários sem identidade e vínculos inativos.
5. **Média** — Unificar regras de CNPJ entre frontend, API e SQL; validar auditabilidade do cadastro de instituições.
6. **Média** — Projetar paginação segura da consulta de usuários e vínculos.

## Critério de conclusão
Nenhuma mudança de RLS ou privilégios deve ser aplicada sem scripts revisados, testes de regressão e aprovação explícita. Não realizar merge para REV.33/main, nem alterações no Neon de produção.
