# REV.34 — Repositório de leitura de demandas

Arquivos: `src/server/demandas-repository.js`, `tests/demandas-repository.test.js`.

Implementado: consultas SELECT parametrizadas para listar e obter demandas por `instituicao_responsavel_id`, com validação de UUID e limite de paginação.

**Atenção:** filtro WHERE por instituição não substitui autorização de usuário, RLS ou validação de token. Este módulo é interno e deve ser chamado somente após:
1. Validação criptográfica de sessão/token Neon Auth no servidor;
2. Verificação do vínculo ativo e do papel autorizado;
3. Adoção de um papel PostgreSQL de privilégio mínimo e políticas RLS;
4. Garantia de que o DATABASE_URL é da branch REV.34.

O endpoint `api/v1/demandas.js` continua propositalmente bloqueado (HTTP 503). Nenhuma consulta é publicada.

Testes usam um cliente SQL simulado: não comprovam integração real nem RLS. Nenhuma migration foi aplicada.
