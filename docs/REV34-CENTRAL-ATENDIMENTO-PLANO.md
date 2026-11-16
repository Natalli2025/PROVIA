# PROVIA REV.34 — Central de Atendimento (etapa 1)

## Escopo aprovado
1. Central de atendimento e suporte.
2. Gestão institucional.
3. Gerenciamento de versões e atualizações.

## Estado desta entrega
- Interface inicial de suporte integrada à Administração Global, sem dados fictícios.
- Não há abertura de chamados nem gravação em banco nesta entrega.
- Produção, REV.33 e branches Neon existentes não devem sofrer alterações.

## Contrato funcional proposto (pendente de implementação e homologação)
- Um chamado pertence a uma instituição; abertura por usuário autenticado e vinculado à instituição.
- Campos: identificador UUID, protocolo único gerado pelo servidor, instituição, solicitante, assunto, descrição, categoria, prioridade, status, responsável, datas de abertura/atualização/conclusão.
- Status: ABERTO, EM_ANALISE, EM_ATENDIMENTO, AGUARDANDO_CLIENTE, RESOLVIDO, ENCERRADO.
- Mensagens e alterações de status ficam em histórico imutável com autor e horário.
- Anexos ficam em storage privado; Neon guarda apenas metadados, vínculo e referência.
- Cliente consulta somente chamados de instituições às quais pertence. Equipe de suporte precisa de permissão explícita; ADMIN_GLOBAL tem visão global auditada.
- Cliente não escolhe arbitrariamente a instituição por ID: servidor valida vínculo em cada requisição.
- API exige JWT validado, limites de tamanho, validação de transição de status, controle de acesso e RLS testada com usuários Alfa, Beta e sem vínculo.
- Notificações são consequência da operação persistida, não fonte de verdade.

## Critérios para habilitar a API
1. Confirmar schema atual e grants no Neon de homologação, sem aplicar migrações em produção.
2. Criar migração idempotente para chamados, mensagens, histórico e metadados de anexos.
3. Implementar funções SQL e políticas RLS isoladas por instituição e suporte.
4. Criar endpoints autenticados de listagem, criação, detalhamento, mensagem e atualização de status.
5. Executar testes automatizados de autorização cruzada e trilha de auditoria.
6. Habilitar UI somente após testes de integração com o ambiente isolado.
