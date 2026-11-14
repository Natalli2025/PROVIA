# REV.34 — estado da integração

Atualizado em 14/11/2026. Este documento consolida o estado atual; relatórios anteriores com datas e bloqueios são registros históricos.

| Frente | Implementado/verificado | Pendente |
| --- | --- | --- |
| Neon Auth | Login e Administração Global demonstrados pelo usuário; logout e sessão após F5 confirmados; assinaturas JWT e isolamento testados | Login real de cada perfil não administrador |
| Vercel | Preview isolado com variáveis da branch; banco com papel sem BYPASSRLS; nenhum merge em main | Homologação completa pelo navegador |
| REST demandas | GET paginado/detalhe protegido; RLS de leitura na homologação | Exercício HTTP com contas reais; criação e transições de status |
| Perfis | SQL: ALFA/BETA, admin global/institucional, coordenador, professor, aluno, vínculo inativo, usuário suspenso, instituição inativa, colaborador e organização externa sem vínculo | Portal externo e permissões específicas de organizações; testes de cada conta no navegador |
| Arquivos | Adaptadores e serviços de tickets/metadados existentes; dados físicos separados do Neon | Bucket privado ainda não existe, conforme usuário; credenciais, CORS e teste real de upload/download |

## Separação de arquivos e metadados

Os bytes dos arquivos pertencem a um bucket privado externo (R2 é o provedor documentado; não foi provisionado). Neon armazena nome, MIME, tamanho, chave do objeto, provedor, entrega e autor em provia.entrega_arquivos. Não inserir conteúdo binário, base64, credenciais do bucket ou URLs assinadas persistentes nas linhas do banco.

Fluxo planejado: API valida JWT e autorização → emite ticket persistente e URL PUT curta → navegador envia bytes ao bucket → API revalida ticket/participação e verifica objeto → transação grava metadados e consome ticket. Download deve validar novamente a autorização e emitir URL GET curta. Não expor bucket publicamente.

Situação real: zero metadados de arquivos no banco consultado; nenhuma variável de storage na Vercel; nenhum endpoint público de upload/download habilitado. Testes existentes usam storage simulado. Credenciais devem ser configuradas diretamente no serviço/Vercel, nunca no chat ou GitHub.

## Preservação e testes

REV.33 e produção não recebem migrations ou variáveis desta etapa. Testes de dados sintéticos e alterações de perfil ocorreram somente na branch temporária br-soft-shape-b5roshjq com ROLLBACK em cada caso. A migration de leitura não concede escrita em demandas.

A validação SQL controla o contexto de identidade no banco; não se apresenta como login de usuários reais. Evidência visual fornecida pelo usuário é registrada separadamente da verificação automatizada.

O workflow de validação inclui a branch efetivamente utilizada, npm ci, Node 24 e configuração pública de build. Não acessa banco, bucket ou segredos, não aplica migrations e não faz deploy.
