# REV.34 — Auditoria de autorização e contratos de dados (fase 1)

Data: 2026-11-13. Fonte: consultas somente leitura na branch Neon develop-rev33, projeto mute-moon-56118321. Este documento não modifica políticas ou dados.

## Constatações
- 15 tabelas no schema provia da REV.33.
- RLS ativa em administradores_plataforma, instituicoes e projetos.
- pg_policies retornou apenas duas políticas SELECT, ambas destinadas ao papel provia_api: instituicoes_select_vinculo (usuario_pertence_instituicao(id)) e projetos_select_instituicao (usuario_pertence_instituicao(instituicao_id)).
- information_schema.role_table_grants retornou apenas SELECT em instituicoes e projetos para provia_api; não foram retornados grants de tabela para provia_backend nem provia_backend_login. É necessário confirmar herança de papéis, BYPASSRLS e permissões de execução de funções.
- Funções identificadas: admin_listar_instituicoes (SECURITY DEFINER), auth_usuario_id (invoker), meus_perfis_academicos (SECURITY DEFINER), usuario_e_admin_global (SECURITY DEFINER), usuario_pertence_instituicao (SECURITY DEFINER).
- administradores_plataforma possui perfil ADMIN_GLOBAL e vínculo único por usuario_id, mas nenhuma política foi retornada para ela.
- demandas contém origem COMUNIDADE, EMPRESA, ORGAO_PUBLICO, INSTITUICAO e estados RECEBIDA, EM_TRIAGEM, EM_ANALISE, APROVADA, REJEITADA, CONVERTIDA_PROJETO, ARQUIVADA.
- atividade_entregas contém versão positiva e unicidade por (atividade_id, numero_versao).
- entrega_arquivos suporta VERCEL_BLOB, S3, CLOUDFLARE_R2 ou OUTRO; contém chave de armazenamento e metadados.
- Tabelas de histórico de demandas e atividades já modelam status anterior/novo e data_inicio/data_fim.

## Matriz-alvo de acesso — proposta, não implementação
Legenda: G=gerenciar, C=criar, L=ler, E=executar/avaliar, P=próprios dados, -=sem acesso. Toda ação requer vínculo e escopo adequados.

| Recurso | Admin global | Admin instituição | Coordenador | Professor | Aluno | Organização externa |
| --- | --- | --- | --- | --- | --- | --- |
| Instituições | G | L (própria) | L (própria) | L (própria) | L (própria) | - |
| Usuários e vínculos | G | G (instituição) | L (equipe) | L (equipe) | P | P |
| Demandas | G | G (instituição) | G (atribuídas) | C/L (autorizadas) | C/P | C/P |
| Triagem | L | G | G | L (atribuídas) | P (status) | P (status) |
| Projetos | G | G (instituição) | G (atribuídos) | G (atribuídos) | L (autorizados) | L (autorizados) |
| Inscrições | L | G | G | E (projetos) | C/P | - |
| Atividades e entregas | L | G | G | G/E | C/P | L (autorizadas) |
| Indicadores | G | L (instituição) | L (instituição) | L (projetos) | L (publicados) | L (publicados) |
| Auditoria | G | L (instituição) | L (ações permitidas) | P | P | P |

**Importante:** ADMIN_GLOBAL não deve automaticamente permitir visualização irrestrita de documentos privados sem necessidade operacional e registro de acesso. A matriz é um requisito a validar com os fluxos e com a LGPD.

## Riscos a testar antes de escrever endpoints
1. SELECT cross-tenant em demandas, participantes, atividades, entregas e histórico.
2. Execução das funções SECURITY DEFINER por PUBLIC ou papéis não autorizados.
3. JWT ausente, expirado, falsificado e contexto de usuário omitido.
4. Uso de ID de outra instituição em parâmetros e corpos de requisição.
5. Vínculos inativos e troca de instituição durante a sessão.
6. Admin global: concessão, revogação, auditoria e impossibilidade de autoconcessão.
7. Upload e download: URLs privadas, tamanho/tipo, autorização e expiração.
8. Regras de transição de status, concorrência e histórico atômico.
9. Proteção contra duplicidade de inscrições e de versões de entrega.
10. Segredos apenas no ambiente servidor; nunca no bundle do navegador.

## Próxima implementação segura
- Inspecionar definição completa das cinco funções, grants de EXECUTE e herança de papéis.
- Inspecionar rotas e componentes existentes no GitHub para evitar reimplementação e regressão.
- Definir testes ALFA/BETA/sem sessão por tabela e função.
- Só então propor migrations e endpoints na branch develop-rev34, com testes antes de qualquer publicação.

## Controle de mudanças
Produção V7, GitHub develop-rev33 e Neon production não foram modificados por esta auditoria.
