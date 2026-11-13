# PROVIA — Plano técnico da REV.34 para V1.0

Estado: planejamento técnico inicial (não representa implementação concluída).
Branch exclusiva: develop-rev34.
Base GitHub: develop-rev33 @ cb49751cfb3e2a02dceac433afeb5c3296977513.
Banco isolado: Neon project mute-moon-56118321, branch develop-rev34 (parent develop-rev33).
Regra: não alterar main, develop-rev33, produção V7 ou Neon production.

## Princípios
1. Preservar o Design Orbit REV.33 e os fluxos operacionais aprovados.
2. Separar UI, autenticação, autorização, serviços de API, regras de domínio e acesso a dados.
3. Toda operação multi-institucional valida o vínculo institucional no servidor; não confiar em IDs enviados pelo navegador.
4. Registrar transições de status em tabelas de histórico com autor, início, fim e justificativa.
5. Arquivos binários em storage privado; Neon guarda apenas metadados, chave e provedor.
6. Migrações versionadas, reversíveis quando possível, e executadas apenas na branch de desenvolvimento após revisão.
7. Nenhuma publicação de REV.34 na Vercel até confirmar projeto, branch, variáveis e isolamento de ambientes.

## Oito módulos e critérios de aceite
1. Administração institucional: instituições, perfis, vínculos, ativação e isolamento entre instituições.
2. Demandas: submissão interna/externa, origem, prioridade, acompanhamento e protocolo.
3. Triagem: decisões da coordenação, justificativas, histórico e conversão em projeto.
4. Projetos: múltiplos coordenadores/professores, objetivos, cronograma, participantes e estados.
5. Inscrições: candidaturas de alunos, seleção, bloqueio de duplicidade por equipe/projeto.
6. Atividades e entregas: tarefas, responsáveis, prazos, versões, avaliação e arquivos privados.
7. Indicadores e vitrine: métricas por instituição e divulgação apenas de projetos autorizados.
8. Auditoria e documentação: rastreabilidade, testes, API, diagramas e manual.

## Inventário do banco confirmado em develop-rev33
15 tabelas no schema provia:
administradores_plataforma, atividade_entregas, atividade_historico,
demanda_historico, demandas, entrega_arquivos, instituicoes,
organizacoes_externas, projeto_atividades, projeto_historico,
projeto_participantes, projetos, usuario_instituicoes,
usuario_organizacoes, usuarios.

RLS habilitada: administradores_plataforma, instituicoes, projetos.
Políticas SELECT identificadas: instituicoes_select_vinculo e projetos_select_instituicao, ambas para provia_api.
RLS desabilitada nas demais 12 tabelas. É necessário verificar grants, funções SECURITY DEFINER, claims e o caminho de acesso da API antes de propor novas políticas.

## Estrutura-alvo sugerida (não criada ainda)
- api/health.js e api/db-health.js: manter compatibilidade.
- api/v1/: endpoints por domínio (instituicoes, demandas, triagens, projetos, inscricoes, atividades, entregas, indicadores).
- src/auth/: integração Neon Auth e validação de sessão no servidor.
- src/server/: conexão Neon, transações, validação, permissões e tratamento de erros.
- src/domain/: estados, regras e serviços de negócio.
- src/ui/: componentes visuais Design Orbit e telas por perfil.
- src/shared/: contratos, constantes e utilitários compartilhados.
- db/migrations/: migrações SQL versionadas.
- tests/: integração de API, autorização multi-institucional e fluxos ponta a ponta.
- docs/: arquitetura, contratos de API, matriz de acesso, diagramas e evidências.

Esta é uma estrutura de destino, não autorização para mover ou excluir arquivos existentes automaticamente.

## Ordem de execução
Fase A: inventário completo de arquivos, dependências, telas, endpoints e esquema SQL; comparar com V7.
Fase B: testes de segurança e matriz de autorização por papel e instituição.
Fase C: modularização incremental e testes de regressão do frontend.
Fase D: API de demandas/triagem/projetos/inscrições.
Fase E: atividades/entregas/storage/histórico.
Fase F: indicadores/vitrine e documentação acadêmica.
Fase G: homologação de oito módulos, validação LGPD e preview isolado na Vercel.

## Bloqueios atuais
- Conector Vercel não listou projetos na equipe consultada: confirmar vinculação antes de criar preview.
- Inventário completo do index.html ainda não foi obtido pela ferramenta de leitura: não presumir funcionalidade concluída.
- Não ativar RLS indiscriminadamente: primeiro mapear acessos legítimos e testes ALFA/BETA/sem sessão.
- Não copiar credenciais ou DATABASE_URL para arquivos versionados.
