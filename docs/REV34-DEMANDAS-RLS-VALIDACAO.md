# REV.34 — RLS de leitura de demandas

Migration candidata: `migrations/rev34-demandas-select-rls.sql`.
Testes reproduzíveis: `tests/integration/rev34-demandas-rls.sql` e `tests/integration/rev34-demandas-rls-perfis.sql`.

Aplicada primeiro na branch temporária `rev34-rls-demandas-validacao-20261114` (`br-soft-shape-b5roshjq`), filha da homologação `br-lively-cloud-b53hds9q`. Após os testes, aplicada também na homologação. Não aplicada em develop-rev34, REV.33 ou produção.

## Regras

- Admin global ativo: leitura administrativa de demandas, inclusive não atribuídas.
- Admin institucional/coordenador ativo: demandas da instituição responsável à qual está vinculado.
- Professor/aluno ativo: somente demandas solicitadas pelo próprio usuário na instituição responsável à qual está vinculado.
- Instituição de origem não concede acesso ao destino.
- Usuário, instituição ou vínculo inativo: acesso institucional negado.
- Organização externa e colaborador: sem concessão nesta política inicial; dependem de contrato próprio.
- Nenhuma permissão de INSERT, UPDATE ou DELETE é concedida.

Função SECURITY DEFINER com search_path restrito e nomes qualificados. EXECUTE removido de PUBLIC e concedido a provia_api. RLS habilitada em demandas e política exclusivamente SELECT; nenhuma rota HTTP foi liberada.

## Testes reais na branch temporária

Cinco demandas sintéticas por transação: própria ALFA, de outro solicitante destinada a ALFA, própria BETA, origem ALFA com destino BETA e não atribuída. Fixtures e alterações de perfil foram revertidas em cada caso.

| Contexto | Esperado | Observado |
| --- | --- | --- |
| Professor ALFA | 1 própria | 1 própria |
| Professor BETA | 1 própria | 1 própria |
| Coordenador ALFA | 2 destinadas a ALFA | 2 destinadas a ALFA |
| Aluno ALFA | 1 própria | 1 própria |
| Vínculo inativo | 0 | 0 |
| Sem identidade | 0 | 0 |
| Admin global | 5 | 5 |
| Admin institucional ALFA | 2 | 2 |
| Usuário suspenso | 0 | 0 |
| Instituição inativa | 0 | 0 |
| Colaborador sem concessão | 0 | 0 |
| Organização externa sem vínculo institucional | 0 | 0 |

Após testes: zero fixtures persistidas; provia_api sem INSERT/UPDATE/DELETE. Banco usado pelo Preview agora tem SELECT sob RLS, confirmado por consulta; segue sem escrita e sem demandas de teste.

## Limites e sequência

SQL de integração foi testado via ferramentas Neon com contexto controlado sob provia_api. Não equivale a JWT dos professores ou ao fluxo HTTP completo. A migration não é idempotente: o segundo uso deve ser recusado, não substituir políticas silenciosamente.

GET implementado com validação JWT, configuração isolada, transação READ ONLY com SET LOCAL ROLE e identidade verificada. POST e demais métodos de escrita continuam desativados. Falta exercício HTTP autenticado com cada perfil real e fluxo próprio para organizações externas.

O processo de criar um endpoint de compute pode consumir cota do Neon. A branch temporária foi preservada para inspeção; não foi excluída automaticamente.

Referência: https://www.postgresql.org/docs/current/ddl-rowsecurity.html
