# REV.34 — Estrutura de aprovação dupla por instituição

## Situação
Migration candidata: `migrations/rev34-organizacoes-aprovacao-dupla.sql`.
**Somente versionada no GitHub. Não aplicada no Neon.** Branch isolada `rev34-organizacoes-externas-preparacao`. Sem merge em main, sem deploy e sem alteração da REV.33.

## Entidades
1. `provia.solicitacoes_organizacao_instituicao`: uma solicitação de organização para uma instituição específica; registra solicitante, estado, aprovadores, datas e justificativa.
2. `provia.solicitacoes_organizacao_historico`: eventos de solicitação, aprovação e rejeição, com ator e horário.

## Estados
`PENDENTE_GLOBAL` → aprovação global → `PENDENTE_INSTITUICAO` → aprovação da instituição correspondente → `APROVADA`.
Rejeição global → `REJEITADA_GLOBAL`; rejeição institucional → `REJEITADA_INSTITUICAO`.

A aprovação é **por par organização/instituição**, não ativação indiscriminada da organização em todas as instituições. Os estados não são gravados na coluna `organizacoes_externas.status`, que possui outro domínio de valores.

## Restrições
- FK para organização, instituição, solicitante e aprovadores.
- Índices únicos parciais evitam dois pedidos simultâneos e duas aprovações vigentes para o mesmo par.
- Integridade básica entre etapa e campos de aprovadores.
- RLS habilitada sem políticas de acesso; nenhum GRANT novo para `provia_api`.
- Histórico preservado por FK com `ON DELETE RESTRICT`.

## Segurança e pendências antes de executar
- A migration **não** implementa autorizações de escrita, triggers de auditoria, imutabilidade do histórico nem API pública. RLS sem políticas bloqueia acesso comum, mas o proprietário do banco e papéis com BYPASSRLS podem contorná-la. Não usar esses papéis em endpoints.
- Os campos `aprovado_global_por` e `decidido_instituicao_por` registram quem decidiu, incluindo rejeição. Uma futura revisão pode renomeá-los para nomes neutros antes da aplicação.
- A migration não é idempotente. Aplicar uma vez, em branch Neon temporária criada a partir da homologação, após inspeção e validação do SQL.
- Implementar operações atômicas que validem identidade JWT, papel de administrador global e vínculo institucional ativo no banco, bloqueiem concorrência, gravem evento histórico na mesma transação e só liberem acesso após ambas as aprovações.
- A mesma organização pode solicitar aprovação em várias instituições; o status de organização e representante deve ser validado separadamente.
- Definir política de revogação, nova solicitação após rejeição, CNPJ e evidências de auditoria/LGPD.
- Testar SQL e permissões em branch temporária, incluindo ALFA/BETA, atores suspensos, solicitações concorrentes e dupla aprovação, antes de qualquer homologação.
