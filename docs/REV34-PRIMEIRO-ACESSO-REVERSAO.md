# REV34 — Reversão do primeiro acesso

Somente homologação: br-lively-cloud-b53hds9q. Nunca executar em produção.

1. Desabilitar PROVIA_CADASTRO_READ_ENABLED, PROVIA_CADASTRO_WRITE_ENABLED e PROVIA_VINCULOS_APPROVAL_ENABLED; verificar respostas 503.
2. Registrar SHA, branch Neon e snapshot anterior à migração. Verificar possibilidade de restauração em branch separada.
3. Se nenhuma operação de cadastro ocorreu, remover exclusivamente as seis funções novas em ordem inversa de instalação, sem CASCADE, mediante autorização explícita. Preservar a tabela de auditoria se contiver registros. Se vazia, sua remoção exige autorização específica.
4. Se houve operações, não apagar vínculos, usuários ou auditoria automaticamente. Reconciliar dados e privilégios com o responsável antes de qualquer reversão de dados.
5. Reverter o código para o SHA anterior à funcionalidade, em preview isolado. Revalidar login, /api/me, demandas e RLS. Não promover para produção.

A reversão não foi executada nem homologada. A aprovação do procedimento depende de teste em branch descartável.
