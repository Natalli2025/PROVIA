# PROVIA REV.34 — Auditoria SQL: funções, privilégios e gatilhos
Data: 2026-11-20. Ambiente: Neon homologação, projeto mute-moon-56118321, branch br-lively-cloud-b53hds9q. Consultas somente SELECT aos catálogos; sem DDL/DML.

## Inventário confirmado
- 12 funções em provia; 11 SECURITY DEFINER, 1 SECURITY INVOKER (auth_usuario_id).
- As 11 SECURITY DEFINER têm SET search_path=pg_catalog,pg_temp.
- As 12 têm EXECUTE efetivo para provia_api; nenhuma concessão EXECUTE a PUBLIC no ACL verificado.
- Zero gatilhos personalizados (pg_trigger, NOT tgisinternal) nas tabelas do schema provia.
- provia_api: SELECT em demandas; sem privilégios diretos sobre demanda_historico; sem INSERT/UPDATE/DELETE em demandas.
- provia_backend: membro de provia_api com SET TRUE, INHERIT FALSE; USAGE no schema provia.
- provia_backend_login: membro de neon_superuser; possui BYPASSRLS e não deve alimentar API de usuário.
- RLS em demandas ativa, política SELECT rev34_demandas_select chama provia.rev34_pode_ler_demanda(instituicao_responsavel_id,usuario_solicitante_id).
- Nenhuma função de criação/transição de demandas identificada pelo inventário das 12 funções.

## Estrutura relevante
- demandas: status inicial RECEBIDA; status CHECK RECEBIDA, EM_TRIAGEM, EM_ANALISE, APROVADA, REJEITADA, CONVERTIDA_PROJETO, ARQUIVADA; solicitante obrigatório, instituição responsável opcional.
- demanda_historico: status anterior/novo, responsável, data_inicio, data_fim, justificativa; CHECK data_fim >= data_inicio. Não foi identificada restrição de unicidade de período aberto.
- Código GET /api/v1/demandas: JWT, ambiente/feature flag, BEGIN READ ONLY, SET LOCAL ROLE provia_api, set_config de auth ID validado, autorização por instituição, RLS.

## Riscos e interpretação
1. **Alto:** escrita de demandas/histórico não implementada; não conceder DML direto a provia_api. Preferir funções SECURITY DEFINER com validação de autorização e schema qualificado.
2. **Alto:** ausência de trigger de histórico exige escrita transacional em função única, ou trigger cuidadosamente revisado; evitar histórico inconsistente.
3. **Alto:** concorrência pode produzir períodos de status simultâneos; avaliar índice único parcial WHERE data_fim IS NULL e lock da linha de demanda, após testar dados existentes.
4. **Crítico se mal configurado:** conexão privilegiada provia_backend_login tem BYPASSRLS; garantir que DATABASE_URL da API use apenas provia_backend e role local restrito.
5. **Alto:** auth_usuario_id() lê configuração de sessão; não é prova criptográfica. Identidade deve vir exclusivamente do JWT validado no servidor e não de parâmetros do cliente.
6. **Médio:** função rev34_pode_ler_demanda limita professor/aluno a próprias demandas e coordenador/admin institucional às demandas da instituição; autorização de escrita exige regras próprias.
7. **Pendente:** auditar corpo de todas as 11 funções SECURITY DEFINER, privilégios de schema neon_auth, índices, bloqueios, integridade e dados existentes antes de aprovar migrations.

## Decisão
**Aprovado para desenho e testes; não aprovado para escrita em homologação ou deploy.**
Sequência: validar matriz de perfis e transições -> definir contrato SQL -> testes negativos em branch temporária -> implementar migration e função transacional na branch temporária -> teste de concorrência/RLS/rollback -> aprovação para homologação -> API protegida e feature flag -> testes HTTP com contas reais.
