# PROVIA REV.34 — Armazenamento externo de arquivos (Cloudflare R2)

## Implementado na branch develop-rev34
- `src/storage/r2.js`: cliente S3 compatível com R2, upload/download por URLs assinadas e verificação HEAD.
- `src/storage/file-policy.js`: tipos aceitos, limite de 20 MiB, validação de nome e chave privada por instituição/entrega.
- `src/storage/file-service.js`: preparação de upload e confirmação mediante objeto existente e adaptador de persistência.
- `tests/file-storage.test.js`: testes unitários com storage simulado.
- `package.json`: dependências AWS SDK S3.

Arquitetura: navegador → API autenticada → URL assinada → bucket R2 privado. Neon guarda apenas os metadados em `provia.entrega_arquivos` (nome_original, tipo_mime, tamanho_bytes, armazenamento_provedor, armazenamento_chave, entrega_id, enviado_por_id).

## Configuração necessária (NÃO inserir valores no GitHub)
Criar bucket **privado** no Cloudflare R2, com credenciais restritas ao bucket:
- `R2_ACCOUNT_ID`
- `R2_ACCESS_KEY_ID`
- `R2_SECRET_ACCESS_KEY`
- `R2_BUCKET`

Configurar CORS do bucket apenas para a origem autorizada de preview REV.34, métodos PUT e GET, headers necessários a Content-Type/Content-Length. Não habilitar acesso público. Nunca expor credenciais ao navegador.

## Pendências de integração (bloqueios intencionais)
1. Validar criptograficamente Neon Auth no servidor e criar `trustedContext` exclusivamente no backend.
2. Consultar no Neon o vínculo institucional, a participação na atividade e a permissão de anexar à entrega.
3. Persistir tickets de upload emitidos (chave, tipo, tamanho, instituição, entrega, autor, validade e consumo único); na confirmação, verificar ticket antes de gravar metadados. O serviço atual verifica apenas escopo, objeto e metadados: NÃO deve ser exposto publicamente sem tickets.
4. Implementar `db.saveVerifiedFile` com transação SQL, autorização revalidada, prevenção de duplicatas e referência à entrega.
5. Implementar download com autorização por arquivo e URL assinada de curta duração.
6. Validar tipo real do arquivo (magic bytes), malware quando aplicável, quotas, logs, retenção e exclusão.
7. Confirmar conexão Vercel ao projeto correto, credenciais R2 e DATABASE_URL da branch Neon develop-rev34.
8. Executar testes de integração reais de upload/download, permissões ALFA/BETA e CORS.

**Não existem endpoints públicos de upload/download nesta entrega.** Não houve escrita no Neon nem criação de bucket R2. Código preparado não significa integração operacional concluída.

## Testes
Rodar `npm install` e `npm test` na branch develop-rev34. O workflow GitHub Actions foi configurado; sua aprovação deve ser verificada antes da homologação.

## Compatibilidade
A interface Design Orbit e as rotas existentes permanecem inalteradas. A REV.33, produção V7 e Neon production não foram modificados.
