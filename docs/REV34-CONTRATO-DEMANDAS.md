# REV.34 — Contrato inicial de domínio: demandas

Implementação inicial em `src/domain/demandas.js` (funções puras, sem banco, sem endpoints HTTP).
Testes propostos em `tests/domain-demandas.test.js` com Node.js `node --test`.

## Estados existentes no banco
RECEBIDA, EM_TRIAGEM, EM_ANALISE, APROVADA, REJEITADA, CONVERTIDA_PROJETO, ARQUIVADA.

## Fluxo inicial proposto (a homologar)
- RECEBIDA → EM_TRIAGEM ou ARQUIVADA
- EM_TRIAGEM → EM_ANALISE, APROVADA, REJEITADA ou ARQUIVADA
- EM_ANALISE → APROVADA, REJEITADA ou EM_TRIAGEM
- APROVADA → CONVERTIDA_PROJETO ou ARQUIVADA
- REJEITADA → EM_TRIAGEM ou ARQUIVADA
- CONVERTIDA_PROJETO e ARQUIVADA são finais neste contrato inicial.

Rejeição e arquivamento exigem justificativa.

## Requisitos antes da API
1. Confirmar transições com as regras acadêmicas e com o professor.
2. Validar sessão Neon Auth no servidor; não confiar no papel enviado pelo cliente.
3. Validar usuário, instituição responsável e escopo de acesso.
4. Atualizar demanda e inserir demanda_historico em uma mesma transação, com bloqueio de concorrência.
5. Verificar que a instituição solicitante e responsável não vazam dados para outras instituições.
6. Testar usuários ALFA, BETA, sem sessão, vínculos inativos e admin global.
7. Não habilitar rota de escrita pública enquanto as políticas de acesso não estiverem homologadas.

Nenhuma migration ou endpoint foi criado nesta etapa.
