# PROVIA REV.34 — Plano técnico de ativação institucional

Estado: preparação; não aplicar em produção sem homologação e autorização.

## Responsabilidades
- Administração Global: cria/edita instituição cliente, contrato, plano, direitos comerciais e responsável institucional inicial.
- Instituição: gerencia coordenadores, professores e alunos conforme RBAC acadêmico existente.
- Nenhuma instituição pode criar outra instituição cliente ou conceder a si recursos comerciais.

## Fluxo de ativação
1. Administrador Global autenticado cria instituição, inicialmente INATIVA.
2. API valida nome, tipo, CNPJ (quando informado), unicidade e autorização ADMIN_GLOBAL.
3. Banco registra a instituição e trilha de auditoria, sem modificar tabelas acadêmicas existentes.
4. Administrador Global informa responsável inicial (identidade e e-mail verificados), por fluxo de convite autenticado e vínculo institucional.
5. Somente após contrato e aceite, a instituição passa a ATIVA e seus usuários podem operar conforme perfis.
6. Suspensão deve bloquear novos acessos conforme política contratual, preservando histórico, projetos e entregas.

## Separação de conceitos
- Instituição: cliente e ambiente lógico.
- Contrato: vigência e condições.
- Plano/pacote: oferta comercial.
- Funcionalidade: recurso de uma sala.
- Direito institucional: concessão efetiva, com origem, início e fim.
- Versão: release técnico; não concede automaticamente direito comercial.
- Liberação: decisão auditável por instituição e recurso.

## Modelo aditivo proposto (ainda não aplicado)
- provia.planos: id, codigo, nome, status.
- provia.funcionalidades: id, codigo, sala, nome, status.
- provia.plano_funcionalidades: plano_id, funcionalidade_id, limites.
- provia.contratos_institucionais: id, instituicao_id, plano_id, inicio, fim, status, referencia_contratual.
- provia.instituicao_funcionalidades: id, instituicao_id, funcionalidade_id, habilitada, inicio, fim, origem_contrato_id, concedido_por, criado_em.
- provia.versoes_plataforma: id, codigo, status, publicada_em, notas.
- provia.instituicao_versoes: instituicao_id, versao_id, autorizada_em, autorizada_por, contrato_id.
- provia.instituicao_administradores_iniciais: instituicao_id, usuario_id, status_convite, criado_em (avaliar reutilização de usuario_instituicoes antes de criar).

## Segurança e critérios de aceite
- RLS por instituição em todos os dados comerciais e acadêmicos pertinentes; escrita comercial exclusivamente via ADMIN_GLOBAL.
- API usa JWT validado, SET LOCAL ROLE provia_api, app.usuario_auth_id e transação.
- Não retornar detalhes de contratos de outras instituições.
- Nenhum upgrade automático de pacote quando versão nova é publicada.
- Correções de segurança independem da concessão de módulos premium.
- Registrar quem criou, alterou, ativou, suspendeu e autorizou cada direito.
- Testar administrador global, administrador de instituição A, instituição B, sessão sem auth, usuário inativo e tentativa de manipulação de IDs.
- Homologar em Neon branch br-lively-cloud-b53hds9q e Preview Vercel antes de habilitar flags.
- Não excluir ou sobrescrever projetos, demandas, atividades, entregas ou históricos da REV.33.

## Pendências técnicas
- Confirmar a função provia.rev34_admin_salvar_instituicao, permissões, unicidade e auditoria na homologação.
- Confirmar suporte a CNPJ alfanumérico futuro antes de endurecer regra comercial.
- Criar fluxo seguro de convite e vínculo do responsável inicial.
- Preparar migrações aditivas idempotentes, revisar constraints, índices, RLS e grants.
- Testes automatizados de autorização, API, CNPJ, duplicidade, contratos e feature flags.
- Só então habilitar PROVIA_ADMIN_INSTITUICOES_WRITE_ENABLED na Preview.
