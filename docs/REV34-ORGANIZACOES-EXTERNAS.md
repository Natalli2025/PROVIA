# PROVIA REV.34 — organizações externas (preparação isolada)

Branch: `rev34-organizacoes-externas-preparacao`, derivada de `rev34-modularizacao-validacao`. Sem alterações em main, REV.33, Vercel ou banco.

## Estruturas verificadas no Neon de homologação
- `provia.organizacoes_externas`: tipos EMPRESA, ORGAO_PUBLICO, ONG, ASSOCIACAO, COOPERATIVA, OUTRO; estados PENDENTE, ATIVA, INATIVA.
- `provia.usuario_organizacoes`: papéis ADMIN_ORGANIZACAO e REPRESENTANTE; estados PENDENTE, ATIVO, SUSPENSO, INATIVO.
- `provia.demandas`: organização de origem, solicitante e instituição responsável, com estado RECEBIDA inicial.

## Preparado no código
`src/server/organizacoes-externas.js` valida identificadores e paginação, resolve vínculo de usuário ATIVO a organização ATIVA e vínculo ATIVO, e restringe a leitura à organização **e ao solicitante autenticado**. SQL parametrizado. Testes em `tests/organizacoes-externas.test.js`.

## Limites de segurança
Este módulo não publica rotas HTTP, não altera RLS e não concede SELECT às organizações. As consultas somente poderão ser usadas após migration específica e política RLS testada na branch temporária. Não usar `provia_backend_login` ou BYPASSRLS. A verificação de JWT deve ocorrer no servidor; não aceitar IDs de usuário enviados pelo cliente como identidade. O campo `organizacao_id` é apenas escopo solicitado, não prova de autorização.

## Próximos passos
1. Definir aprovação de organizações e representantes, incluindo política de vínculo e tratamento de duplicidade de CNPJ.
2. Criar migration aditiva de RLS e GRANT de leitura externa, com teste ALFA/BETA, organizações A/B e solicitantes distintos na branch temporária Neon.
3. Implementar endpoint GET autenticado em transação READ ONLY e `SET LOCAL ROLE provia_api`.
4. Projetar envio de demandas com autorização, histórico e triagem institucional, sem abrir escrita irrestrita.
5. Validar contas reais e fluxo ponta a ponta no Preview; revisar LGPD e auditoria.
6. Executar `npm test` e GitHub Actions da branch; não considerar esta etapa homologada antes disso.

Nenhum dado foi escrito no banco. Não há merge ou deploy.


## Decisão aprovada em 14/11/2026 — dupla aprovação
A organização externa depende de duas aprovações sucessivas:
1. Administrador Global da PROVIA: aprova ou rejeita o pedido inicial.
2. Administrador da instituição de destino: aprova ou rejeita apenas o vínculo com sua própria instituição.

A máquina de estados pura está em `src/server/aprovacao-organizacoes-externas.js`, com estados PENDENTE_GLOBAL, PENDENTE_INSTITUICAO, APROVADA, REJEITADA_GLOBAL e REJEITADA_INSTITUICAO. Rejeições são terminais nesta versão. Testes em `tests/aprovacao-organizacoes-externas.test.js`.

**Atenção à modelagem:** o status da organização existente só admite PENDENTE, ATIVA, INATIVA. Os novos estados de aprovação **não** devem ser gravados diretamente nessa coluna. É necessária uma tabela de solicitações/vínculos por instituição com trilha de auditoria, responsáveis e timestamps, especialmente porque a mesma organização pode solicitar acesso a mais de uma instituição. A organização não deve se tornar globalmente ATIVA para todas as instituições apenas porque uma aprovou. Também é necessário decidir a governança de representantes e convites.

## Evidência de CI
GitHub Actions: https://github.com/Natalli2025/PROVIA/actions/runs/43634807679
Resultado: 91 testes aprovados, zero falhas, build aprovado. Testes são unitários e de build, sem migração SQL, sem banco, sem deploy e sem homologação real do fluxo.
