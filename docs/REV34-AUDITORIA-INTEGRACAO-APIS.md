# REV.34 — Auditoria de integração de APIs (14/11/2026)

Escopo: somente leitura do código e verificação SQL na branch temporária Neon. Sem alterações em REV.33, main ou produção.

## Inventário verificado
- `api/health.js`: GET público, retorna estado da API; não consulta banco.
- `api/db-health.js`: GET público, consulta Neon com DATABASE_URL e retorna apenas conexão ativa/indisponível.
- `api/v1/demandas.js`: usa `api/_auth.js` (JWT Neon Auth) e `src/server/demandas-handler.js`; GET somente, verifica ambiente e feature flag, inicia BEGIN READ ONLY, SET LOCAL ROLE provia_api, define identidade de sessão e consulta escopo institucional sob RLS.
- Aprovação externa: `src/server/aprovacao-organizacoes-service.js` e função SQL `provia.rev34_decidir_solicitacao_externa` existem, **mas não há endpoint HTTP de aprovação conectado**. O serviço JS existente faz UPDATE direto e não deve ser exposto ao papel provia_api.
- Neon temporário `br-plain-cake-b5642a7h`: função SECURITY DEFINER presente, provia_api EXECUTE=true, SELECT/UPDATE na tabela de solicitações=false; zero solicitações.
- Vercel connector: list_projects no time fornecido retornou lista vazia; não confirma deployments/Preview. Não tratar código versionado como teste HTTP real.

## Bloqueios de integração
1. Preparar handler HTTP POST que valide Neon Auth JWT, método, payload, limite de tamanho, ambiente e flag de aprovação específica.
2. Executar `BEGIN`, `SET LOCAL ROLE provia_api`, `set_config('app.usuario_auth_id', authId, true)` com identidade exclusivamente do token validado; chamar apenas função SQL com parâmetros; COMMIT/ROLLBACK e tratamento de erros sem revelar dados internos.
3. Conferir identidade e privilégios da função SECURITY DEFINER; revisar riscos de configuração de GUC e permissão EXECUTE; validar testes reais com identidades Neon Auth e ALFA/BETA antes de expor.
4. Implantar migration apenas na homologação REV.34 depois da bateria de testes isolados. Não usar a branch temporária como DATABASE_URL de produção.
5. Testar HTTP real 401/403/405/400/200, repetição, rollback e isolamento; validar Preview e suas variáveis com acesso correto ao projeto Vercel.
6. Portal e integração acadêmica dependem dessas autorizações e APIs.

**Conclusão:** integração de leitura de demandas está implementada em código, mas não foi verificada ponta a ponta nesta auditoria. Integração HTTP de aprovação externa está pendente. Nenhuma liberação para produção.
