# REV.34 — Diagnóstico de conexão, autenticação e publicação

Data: 2026-11-13. Este relatório descreve verificações reais e bloqueios ainda existentes.

## Neon: conexão resolvida
- Projeto: mute-moon-56118321
- Branch isolada: develop-rev34 / br-wandering-rain-b555ej81
- Compute criado: ep-empty-resonance-b5awk4c8 (read_write; mínimo/máximo 0,25 CU)
- Conexão SQL confirmada: neondb, 15 tabelas no schema provia.
- A criação do compute pode gerar custos; o plano não permitiu configurar suspend_timeout_seconds. Conferir política de suspensão no painel.
- Nenhuma alteração de dados, tabela, RLS ou política foi feita.

## Funções de autorização verificadas na REV.34
- auth_usuario_id(): lê current_setting('app.usuario_auth_id', true)::uuid. Não valida JWT.
- usuario_pertence_instituicao(uuid): SECURITY DEFINER; exige usuário/vínculo/instituição ativos.
- usuario_e_admin_global(): SECURITY DEFINER; exige usuário e administrador ativos.
- meus_perfis_academicos(): SECURITY DEFINER; retorna perfis acadêmicos ativos.
- admin_listar_instituicoes(): SECURITY DEFINER; bloqueia acesso sem admin global.

Todas as cinco funções têm EXECUTE concedido ao papel provia_api; o papel provia_backend não possui EXECUTE direto. provia_api é NOLOGIN e não tem BYPASSRLS. provia_backend_login tem BYPASSRLS e não deve ser usado por endpoints de negócio com escopo de usuário.

## Sequência segura necessária para API real
1. Validar a sessão/token de Neon Auth criptograficamente no servidor (emissor, audiência, expiração, assinatura), usando documentação/SDK aplicável e sem confiar no ID informado pelo cliente.
2. Conectar com papel de privilégio mínimo que possa assumir provia_api; usar transação explícita e SET LOCAL ROLE / SET LOCAL app.usuario_auth_id com identidade extraída de token verificado.
3. Não aceitar contexto de sessão definido diretamente pelo navegador; impedir consultas SQL arbitrárias.
4. Consultar vínculos e perfis dentro da mesma transação; autorizar ação e instituição antes da consulta de dados.
5. Implementar RLS e grants para demandas e dependências após testes ALFA/BETA/sem sessão; nunca usar BYPASSRLS na API.
6. Registrar alteração de status e histórico em transação atômica.
7. Usar DATABASE_URL da branch develop-rev34 exclusivamente em ambiente de preview isolado; verificar endpoint host com Neon antes de habilitar rotas.
8. Executar testes de integração e homologação, sem reutilizar segredos de produção.

## Vercel: bloqueio externo
O conector atual listou a equipe PROVIA (provia6), mas retornou zero projetos tanto no escopo pessoal quanto no escopo da equipe. Consultas ao projeto provia e ao deployment retornaram 404 sob a equipe. Um status Vercel no GitHub não comprova acesso da conexão à configuração do projeto.

Ação necessária do proprietário: conferir no painel Vercel o projeto vinculado ao repositório Natalli2025/PROVIA e conceder ao conector acesso ao escopo correto, ou reconectar Vercel com a conta/equipe proprietária. Não copiar DATABASE_URL em chats ou arquivos versionados.

## GitHub
O workflow .github/workflows/rev34-domain-tests.yml foi criado para npm test na branch develop-rev34. A aprovação efetiva da execução deve ser confirmada no GitHub Actions; criação de testes não equivale a testes aprovados.

## Critério de desbloqueio
Nenhum endpoint de escrita será ativado até autenticação server-side, permissões multi-institucionais, branch de banco verificada, testes aprovados e preview isolado.
