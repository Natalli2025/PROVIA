# PROVIA REV.34 — Arquitetura e segurança de demandas (proposta, sem migração)
Data: 2026-11-20. Escopo: branch de auditoria. **Nenhuma mudança de banco, produção, API ou RLS é autorizada por este documento.**

## Evidências verificadas
- `provia.demandas`: UUID, código único opcional, título, descrição, origem, solicitante obrigatório, instituição/organização de origem opcionais, instituição responsável opcional, status inicial RECEBIDA, prioridade NORMAL.
- `provia.demanda_historico`: demanda, responsável, status anterior/novo, justificativa, início/fim e criação. CHECK exige fim >= início, mas não há restrição observada garantindo apenas um período aberto por demanda.
- Status permitidos: RECEBIDA, EM_TRIAGEM, EM_ANALISE, APROVADA, REJEITADA, CONVERTIDA_PROJETO, ARQUIVADA.
- Origem: COMUNIDADE, EMPRESA, ORGAO_PUBLICO, INSTITUICAO.
- A API `/api/v1/demandas` é GET-only, exige JWT, ambiente isolado, flag PROVIA_DEMANDAS_READ_ENABLED, transação READ ONLY, SET LOCAL ROLE provia_api e identidade JWT. Escrita ainda não autorizada.

## Decisões de arquitetura propostas — dependem de validação funcional
1. Separar comandos de consulta: GET atual continua inalterado; POST de criação e comando de transição de status são novos contratos, inicialmente desabilitados por flags independentes.
2. Toda escrita deve exigir JWT validado, perfil ativo, escopo institucional e verificação no banco via função com privilégio mínimo; nunca confiar em solicitante_id ou perfil enviados pelo navegador.
3. Operação atômica: criar demanda e primeira linha do histórico na mesma transação; transição atualiza status e fecha/abre períodos do histórico na mesma transação.
4. Evitar disputa concorrente: bloquear linha de demanda (`FOR UPDATE`) ou atualização condicional por versão/status; devolver 409 em transição concorrente.
5. Idempotência: definir chave por instituição/solicitante para evitar criação duplicada por retry; não usar título como chave de deduplicação.
6. Respostas mínimas sem PII; logs apenas com código de evento, request ID e latência, sem JWT, SQL sensível ou payload completo.
7. Para origem externa, definir contrato de titularidade e destino; não conceder automaticamente leitura a toda organização externa.
8. Aplicar migrations apenas em branch Neon temporária, após revisão; testar rollback, permissões e RLS, depois homologação com aprovação explícita.

## Máquina de estados candidata (não implementar sem aprovação da coordenação)
- RECEBIDA -> EM_TRIAGEM
- EM_TRIAGEM -> EM_ANALISE | REJEITADA
- EM_ANALISE -> APROVADA | REJEITADA | EM_TRIAGEM
- APROVADA -> CONVERTIDA_PROJETO | ARQUIVADA
- REJEITADA -> ARQUIVADA
- CONVERTIDA_PROJETO -> ARQUIVADA
- ARQUIVADA -> terminal
Definir explicitamente quem pode reabrir uma demanda antes de habilitar essa ação.

## Matriz mínima de testes
- Sem JWT -> 401; JWT inválido/expirado -> 401; ambiente não homologado -> 503; método inválido -> 405.
- Perfil sem permissão ou instituição diversa -> 403; recurso não visível -> 404.
- Dados inválidos -> 400; transição proibida ou conflito de concorrência -> 409.
- Criação autorizada -> 201 + histórico inicial; transição válida -> 200 + períodos consistentes.
- Falha entre gravação da demanda e histórico -> rollback total.
- Professor ALFA não lê/escreve BETA; coordenação BETA não aprova ALFA; admin global somente conforme regra aprovada.
- Dois pedidos concorrentes não produzem duas transições nem dois períodos abertos.

## Bloqueios antes da implementação
1. Validar matriz de autorização por origem, solicitante, coordenação e organização externa.
2. Definir se triagem pode ocorrer sem instituicao_responsavel_id.
3. Definir transições de retorno/reabertura e justificativas obrigatórias.
4. Verificar funções SECURITY DEFINER, grants e gatilhos existentes antes de criar funções ou índices.
5. Executar testes HTTP no Preview correto e com contas reais; CI aprovado não substitui teste de ponta a ponta.

## Ordem segura
Contrato funcional -> inventário SQL de funções/triggers/grants -> implementação de testes negativos -> migration em Neon temporário -> API de criação desabilitada por padrão -> testes integrados -> API de triagem -> homologação institucional -> decisão de merge.
