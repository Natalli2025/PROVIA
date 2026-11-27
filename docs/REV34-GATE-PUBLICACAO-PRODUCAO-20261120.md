# PROVIA REV.34 — Gate de publicação em produção
Data: 2026-11-20. Estado: **NÃO LIBERADO**.

## Evidências confirmadas
- GitHub Actions REV34 Demandas CI run 44827998048, commit ab8a907: sucesso. Etapas npm test e npm run build concluídas com sucesso.
- Implementação em feat/rev34-demandas-sql-seguranca-20261120; PR #5 draft, sem merge.
- Migration de escrita testada somente em Neon branch temporária br-odd-frost-b55z7bd1; NÃO aplicada à homologação principal nem produção.
- Conector Vercel no escopo team_alM0TnW7kincQ785bgLg1cp7 listou 0 projetos. Sem identificação confiável do projeto de produção e sem Preview autenticado, NÃO realizar deploy.

## Bloqueios de publicação
1. Identificar e validar a equipe/projeto Vercel corretos, produção atual e URL de Preview, sem alterar o projeto existente.
2. Executar testes HTTP reais com JWT válido, inválido e perfis ALFA/BETA contra Preview conectado apenas ao Neon temporário; verificar que DATABASE_URL não usa papel BYPASSRLS.
3. Executar teste de concorrência com duas conexões diretas persistentes (scripts/test-rev34-concorrencia-neon.js), verificar bloqueio, COMMIT, conflito, estado final e limpeza.
4. Revisar migration para produção: backup/restore point, preflight de duplicidade de histórico aberto, privilégios, RLS, índices, plano de rollback e estratégia idempotente.
5. Aprovar contrato funcional de cadastro e triagem; validar interface Design Orbit, acessibilidade e testes ponta a ponta.
6. Publicar primeiro em homologação controlada, com smoke tests e observabilidade. Separar aprovação de homologação da autorização final de produção.
7. Antes do deploy final, criar release tag/commit imutável, conferir env vars e feature flags, plano de reversão e janela de implantação.
8. Produção V7 e REV.33 intocadas até fechamento dos gates e confirmação explícita do release identificado.

## Decisão
**GO para preparação e homologação quando pré-requisitos forem cumpridos; NO-GO para deploy em produção agora.**
