# REV.34 — Evidencias de integracao SQL de aprovacao externa

Branch GitHub: `rev34-organizacoes-externas-preparacao`.
Branch Neon temporaria: `br-plain-cake-b5642a7h` (filha de `br-lively-cloud-b53hds9q`).
Nao houve merge em main, REV.33 ou deploy.

## Verificacoes reais em 14/11/2026
- Tabelas `administradores_plataforma`, `solicitacoes_organizacao_instituicao` e `solicitacoes_organizacao_historico` existem.
- Perfis de plataforma: ADMIN_GLOBAL ativo; administrador institucional: vinculo ADMIN_INSTITUICAO ATIVO com instituicao ATIVA.
- Funcao `provia.rev34_decidir_solicitacao_externa(uuid,text,text)` criada apenas na branch temporaria. Executa aprovacao por etapa e registra historico na mesma transacao.
- `provia_api` pode EXECUTE da funcao, mas nao tem UPDATE direto na tabela de solicitacoes.
- Teste SQL sem auth_id: chamada foi recusada com SQLSTATE 28000. Nenhum registro de historico criado.
- Testes automatizados de validacao estatica da funcao adicionados em `tests/aprovacao-organizacoes-sql.test.js`.

## Limites
Ainda faltam testes reais de sucesso com identidades sinteticas e vinculadas (global, ALFA, BETA), isolamento, rejeicoes, concorrencia e rollback. A funcao usa SECURITY DEFINER e exige revisao de privilegios, search_path e auditoria antes de qualquer homologacao. Nunca expor execucao arbitraria de SQL; somente backend que valide JWT e configure identidade da sessao de forma confiavel. A GUC app.usuario_auth_id nao e prova criptografica por si so.

API HTTP de escrita, portal visual, integracao com fluxo academico e homologacao de navegador **nao implementados** nesta etapa.
