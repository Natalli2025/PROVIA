# REV.34 — Auditoria de Administração Global e aprovações externas

## Verificações no Neon temporário
Branch Neon: br-plain-cake-b5642a7h, filha da homologação REV.34.
- `provia.usuario_e_admin_global()` existe, usa `provia.usuarios` e `provia.administradores_plataforma`, exige usuário ATIVO, perfil ADMIN_GLOBAL e vínculo ATIVO.
- `provia.usuario_instituicoes` contém perfil, status e instituicao_id. Aprovação institucional deve validar ADMIN_INSTITUICAO com vínculo ATIVO e instituição ATIVA.
- Tabelas `solicitacoes_organizacao_instituicao` e `solicitacoes_organizacao_historico` criadas apenas na branch temporária; RLS ligada, sem GRANT ao provia_api, sem políticas.
- Nenhuma regra de gestão global de organizações, delegação, revogação, trilha imutável ou ativação automática foi homologada.

## Código
`src/server/aprovacao-organizacoes-service.js`: função de aprovação transacional, SELECT FOR UPDATE, validação dos vínculos e registro histórico no mesmo commit; rollback no erro. Testes unitários: `tests/aprovacao-organizacoes-service.test.js`.

## Bloqueios de segurança
**Não publicar ou invocar o serviço em produção/Preview.** O serviço pressupõe cliente SQL com permissões de escrita; antes de habilitar endpoints é obrigatório criar papel de execução limitado, funções SQL SECURITY DEFINER cuidadosamente auditadas ou políticas RLS de escrita, sem BYPASSRLS. Também faltam:
- Verificação de autorização efetiva da Administração Global para cada operação (não basta exibir o menu);
- Regras de governança para cadastro de organizações, aprovação/rejeição, revogação e reenvio;
- Proteção contra alterações diretas do histórico, triggers de auditoria e estados;
- Testes SQL reais com usuários ativos/inativos, duas instituições, duas organizações e concorrência;
- Autenticação HTTP Neon Auth, rate limiting, logs e homologação no navegador.

Não alterar main, REV.33, Production nem grants da homologação sem concluir a auditoria.
