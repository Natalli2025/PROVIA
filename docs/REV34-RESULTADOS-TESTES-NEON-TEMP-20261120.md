# REV34 — Execução real da migration e testes de integração em Neon temporário
Data: 2026-11-20. Projeto Neon mute-moon-56118321. Branch temporária **br-odd-frost-b55z7bd1**, filha de homologação **br-lively-cloud-b53hds9q**. Sem alterações na homologação principal nem na produção.

## Migration
Fonte: migrations/rev34-demandas-escrita-candidata.sql (branch feat/rev34-demandas-sql-seguranca-20261120). Aplicação em transação por Neon run_sql_transaction: **7 instruções DDL/GRANT bem-sucedidas** (sem BEGIN/COMMIT explícitos porque ferramenta controla transação). Índice único parcial de histórico aberto; funções provia.rev34_criar_demanda e provia.rev34_transicionar_demanda; REVOKE PUBLIC, GRANT EXECUTE provia_api. SELECT de catálogo confirmou ambas SECURITY DEFINER e EXECUTE de provia_api.

## Evidências de integração
- Professor ALFA, sem perfil de coordenação: chamada de criação recusada SQLSTATE 42501.
- Professor ALFA solicitando criação para BETA: recusada SQLSTATE 42501.
- Sessão sem identidade: recusada SQLSTATE 42501.
- Fixture temporária: concedido vínculo COORDENADOR ATIVO ao usuário ALFA **somente dentro da transação de teste**; criação retornou UUID 9a42ff43-b8dc-4be8-8c20-7d48bf2aaf83; transição RECEBIDA -> EM_TRIAGEM retornou o mesmo UUID; histórico: RECEBIDA fechado, EM_TRIAGEM aberto; remoção de histórico, demanda e vínculo no final da mesma transação. SELECT posterior: 0 demandas, 0 vínculos de teste.
- Rollback: em uma transação foi criado vínculo temporário e demanda 'Teste rollback PROVIA'; transição com status esperado APROVADA gerou conflito SQLSTATE 40001; transação revertida; consulta posterior: 0 demandas e 0 vínculos de teste.

## Limitações e pendências antes de aprovação
1. **Concorrência real de duas sessões simultâneas ainda NÃO testada.** Bloqueio FOR UPDATE e índice único não equivalem a evidência de corrida real.
2. Isolamento de coordenador BETA tentando alterar demanda ALFA não foi executado; somente professor ALFA/BETA e professor sem privilégio.
3. RLS de leitura existente não foi novamente validada via HTTP/JWT real; SQL de sessão não substitui teste ponta a ponta.
4. Testes automatizados de contrato foram adicionados ao GitHub, mas CI dessa branch ainda não foi verificado; não alegar testes automatizados aprovados.
5. Migration candidata **não é idempotente** e não deve ser reaplicada cegamente; antes de homologação requer revisão de nomes/índices e plano de rollback.
6. A função atualmente não suporta idempotência, organizações externas, criação por professor/aluno, reabertura, conversão em projeto; status APROVADA é atingível, mas conversão não está implementada.
7. Foi constatado que SELECT direto de demanda_historico por provia_api é negado, como esperado; leitura para inspeção foi realizada após RESET ROLE.

**Parecer:** teste funcional básico e rollback aprovados em ambiente temporário; **homologação ainda bloqueada** até testes de concorrência, isolamento por coordenador, revisão SQL e CI.
