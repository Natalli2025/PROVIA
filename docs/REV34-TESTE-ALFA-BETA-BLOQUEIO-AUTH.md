# REV34 — Teste real de aprovacao ALFA/BETA: bloqueio de fixture Neon Auth

Data: 14/11/2026. Branch Neon isolada: `br-plain-cake-b5642a7h`.

## Execucao e resultado
- Ultimo GitHub Actions `43637542025`: sucesso.
- Tentativa de preparar identidades ficticias com UUID arbitrario em `provia.usuarios.auth_id` foi rejeitada pelo banco com SQLSTATE `23503`: FK `usuarios_auth_id_fk` aponta para a tabela de usuarios do Neon Auth (`user`).
- O bloco de teste falhou antes de criar usuarios de teste; a operacao foi revertida automaticamente.
- Verificacao posterior: 0 solicitacoes, 0 historicos; 3 usuarios com auth_id vinculado e 1 administrador global ativo na copia de homologacao.
- Nao foi desativada a FK nem alterada qualquer conta real.

## Proxima preparacao segura
1. Provisionar identidades de teste validas via mecanismo oficial Neon Auth em ambiente isolado (sem reutilizar contas reais).
2. Inserir vinculos `provia.usuarios`, `administradores_plataforma`, `usuario_instituicoes` e `usuario_organizacoes` para os testes.
3. Executar aprovacao global, tentativa externa negada, ALFA autorizada, BETA negada, rejeicao com justificativa, repeticao negada e historico atomico, tudo em transacao revertida.
4. Verificar autorizacao de `provia_api` por sessao autenticada; nao confiar em GUC configuravel pelo navegador.
5. So entao expor endpoint HTTP com Neon Auth JWT validado e papel SQL restrito.

Nao habilitar portal de escrita nem promover para REV33/main/producao.
