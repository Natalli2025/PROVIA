# PROVIA REV.34 — Revisão de APIs (20/11/2026)

Branch examinada: `audit/rev34-regressao-estatica-20261118`. Inspeção estática, sem chamadas HTTP de produção e sem alterações no Neon.

## Rotas examinadas diretamente
| Arquivo | Método | JWT | Guard REV34 | Banco/role | Avaliação |
|---|---|---|---|---|---|
| api/health.js | GET | Não | Não | Não acessa banco | Informativo |
| api/db-health.js | GET | Não | **Não** | DATABASE_URL, role original | Padronizar guard, limitar logging |
| api/me.js | GET | Sim | Sim | Transação, SET LOCAL ROLE provia_api, identidade JWT | Padrão adequado; revisar BEGIN READ ONLY |
| api/admin-instituicoes.js | GET | Sim | Sim | BEGIN READ ONLY, provia_api | Autorização dupla admin |
| api/admin-usuarios-vinculos.js | GET | Sim | Sim | BEGIN READ ONLY, provia_api | Autorização dupla admin |
| api/admin-cadastrar-instituicao.js | POST | Sim | Sim | BEGIN, provia_api | Escrita mediada por função, CNPJ validado na API |

## Módulos auxiliares examinados
- `api/_auth.js`: valida Bearer via `src/server/neon-session.js`.
- `src/server/neon-session.js`: jose `jwtVerify`, JWKS remoto, `EdDSA`, emissor e audiência explícitos, expiração e sub UUID; não registrar token.
- `src/server/rev34-environment.js`: exige ambiente não-produção, perfil de homologação e DATABASE_URL com usuário `provia_backend`.
- `src/server/rev34-profile.js`: lista fechada de branches e endpoint Neon Auth.

## Ações sugeridas
1. Adicionar `validateRev34Environment()` ao `api/db-health.js` e teste de falha fechada, **após confirmar compatibilidade com o uso esperado do endpoint**.
2. Evitar logar identidade detalhada da conexão em `db-health` salvo necessidade operacional.
3. Usar `BEGIN READ ONLY` em `api/me.js` para reforçar intenção de consulta.
4. Manter `SET LOCAL ROLE provia_api` e identidade exclusivamente derivada do JWT.
5. Inventariar demais rotas por árvore completa do repositório e verificar configuração efetiva Vercel. A busca textual de `DATABASE_URL` não retornou resultados; **esta lista não é um inventário exaustivo**.
6. Executar testes HTTP de autorização negativa e de segregação ALFA/BETA/GAMA em ambiente de homologação, após preparar cenários sem mutação de dados.

## Limites
Esta revisão é estática. Não comprova o comportamento de todos os endpoints em execução, nem a configuração atual das variáveis da Vercel. Nenhum merge ou alteração de banco foi realizado.
