# PROVIA REV.34 — Homologação de arquivos e publicação (13/11/2026)

## Confirmado por consultas reais
- Supabase projeto `iacqalrehoqicsjhfehy` (organização PROVIA): ativo.
- Bucket `provia-arquivos-dev`: privado, 20 MiB, seis MIME types permitidos; nenhuma política pública de `storage.objects` foi encontrada.
- Neon projeto `mute-moon-56118321`, branch **somente REV.34** `br-wandering-rain-b555ej81`: tabela `provia.entrega_arquivos` contém `entrega_id`, `enviado_por_id`, `nome_original`, `tipo_mime`, `tamanho_bytes`, `armazenamento_provedor`, `armazenamento_chave`.
- Código de adaptação Supabase Storage em `src/storage/supabase.js`; testes de provider e fail-closed adicionados.
- GitHub workflow do commit `db310cfc...`: nenhum run retornado pelo endpoint de workflow de PR; **não considerar testes executados**.

## Bloqueios para homologação
1. **Autenticação backend**: validar sessão Neon Auth criptograficamente no servidor; não confiar em `ctx.verified` recebido de cliente. Mapear `auth_id` → `provia.usuarios.id`, verificar usuário ATIVO, vínculo institucional ATIVO, participação na entrega e permissão de anexar.
2. **Ticket de upload**: persistir no Neon chave aleatória, instituição, entrega, usuário, tipo, tamanho, expiração e consumo único. Validar ticket na confirmação. URL assinada não equivale a autorização para registrar metadados.
3. **Metadados**: criar transação autorizada `saveVerifiedFile` com idempotência e verificação de entrega; gravar `armazenamento_provedor='SUPABASE_STORAGE'`. Evitar objetos órfãos.
4. **Download**: autorização server-side por instituição/entrega/arquivo; URL assinada curta. Sem política de leitura pública.
5. **Credenciais**: configurar `SUPABASE_STORAGE_URL=https://iacqalrehoqicsjhfehy.supabase.co`, `SUPABASE_STORAGE_BUCKET=provia-arquivos-dev`, `SUPABASE_STORAGE_SECRET_KEY` **somente no Vercel Preview, branch develop-rev34**, nunca no repositório, navegador ou produção. Confirmar `DATABASE_URL` da branch Neon REV.34.
6. **Testes reais**: `npm ci && npm test`; upload PDF pequeno, HEAD/listagem, download autenticado, tentativa anônima negada, instituição cruzada negada, MIME e tamanho inválidos negados, duplicidade negada, exclusão autorizada. Não enviar documentos reais antes da homologação.
7. **Vercel**: integração conectada não listou projetos da equipe `provia6`; resolver escopo/conexão antes de publicar, sem criar cópia inadvertida nem modificar V7.

## Critério de encerramento
Marcar **APROVADO** somente após testes executados com logs, rota publicada em Preview REV.34 e verificação dos controles acima. Até lá, `api/v1/demandas.js` deve continuar respondendo 503 (fail-closed).

## Isolamento
Neon é banco principal; Supabase é apenas armazenamento de arquivos. Nenhuma alteração em REV.33, V7, Neon production ou ORIDIA.
