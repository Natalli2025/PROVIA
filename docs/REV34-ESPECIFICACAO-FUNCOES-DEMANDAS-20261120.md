# PROVIA REV.34 — Especificação de funções de demandas (PROPOSTA)
Data: 2026-11-20. Branch de auditoria. Documento de arquitetura, **não executa SQL nem autoriza deploy**.

## Base verificada no Neon homologação
- demandas: id UUID, codigo VARCHAR UNIQUE opcional, titulo/descricao obrigatórios, origem CHECK (COMUNIDADE, EMPRESA, ORGAO_PUBLICO, INSTITUICAO), usuario_solicitante_id obrigatório, instituicao_origem_id, organizacao_origem_id, instituicao_responsavel_id opcionais, status CHECK (RECEBIDA, EM_TRIAGEM, EM_ANALISE, APROVADA, REJEITADA, CONVERTIDA_PROJETO, ARQUIVADA), prioridade CHECK (BAIXA,NORMAL,ALTA,URGENTE), timestamps.
- demanda_historico: demanda_id, usuario_responsavel_id, status_anterior, status_novo, justificativa, data_inicio, data_fim, criado_em. CHECK data_fim >= data_inicio; não há índice único parcial para período aberto.
- Não existem triggers personalizados no schema provia; provia_api possui SELECT em demandas e nenhum DML direto nas duas tabelas.
- Perfis institucionais: ADMIN_INSTITUICAO, COORDENADOR, PROFESSOR, ALUNO, COLABORADOR. Organizações: ADMIN_ORGANIZACAO, REPRESENTANTE. Vínculos possuem status ATIVO/PENDENTE/SUSPENSO/INATIVO.
- Identidade é obtida de provia.auth_usuario_id(), configuração app.usuario_auth_id estabelecida pela API após JWT verificado. Funções SECURITY DEFINER existentes usam search_path pg_catalog,pg_temp e schema qualificado.

## Função 1: provia.rev34_criar_demanda
**Assinatura candidata (sujeita a revisão):**
`provia.rev34_criar_demanda(p_titulo text, p_descricao text, p_origem text, p_instituicao_responsavel_id uuid, p_instituicao_origem_id uuid DEFAULT NULL, p_organizacao_origem_id uuid DEFAULT NULL, p_categoria text DEFAULT NULL, p_idempotency_key uuid DEFAULT NULL) RETURNS uuid`

**Regras:**
1. Rejeitar identidade ausente, usuário suspenso/inativo, origem inconsistente, instituição/organização inativa e vínculo insuficiente.
2. Derivar usuario_solicitante_id do auth UUID verificado; nunca aceitar ID de solicitante do cliente.
3. Para a primeira versão, autorizar cadastro institucional com vínculo ATIVO e instituição responsável ATIVA; definir explicitamente quais perfis podem criar antes da implementação. Cadastro externo requer contrato separado e não entra automaticamente.
4. Validar tamanho, conteúdo e campos opcionais no banco e na API. Status inicial fixo RECEBIDA; prioridade NORMAL, salvo regra futura aprovada.
5. Na mesma transação: INSERT demandas + INSERT demanda_historico(status_anterior NULL,status_novo RECEBIDA,data_inicio now(),data_fim NULL,autor). Se falhar histórico, reverter criação.
6. Protocolo/codigo: definir algoritmo transacional sem colisões; não supor que o campo opcional seja gerado automaticamente.
7. Idempotência: chave requer tabela/índice próprio e escopo de solicitante/instituição; não implementar promessa de idempotência sem estrutura aprovada.
8. Expor EXECUTE apenas a provia_api, REVOKE PUBLIC; SECURITY DEFINER com search_path restrito e nomes qualificados; manter DML direto negado.

## Função 2: provia.rev34_transicionar_demanda
**Assinatura candidata:**
`provia.rev34_transicionar_demanda(p_demanda_id uuid, p_status_esperado text, p_status_novo text, p_justificativa text DEFAULT NULL) RETURNS uuid`

**Regras:**
1. Exigir identidade válida e vínculo ativo de coordenação/admin institucional na instituição responsável; admin global somente conforme política explícita.
2. SELECT FOR UPDATE da demanda antes da validação; comparar status atual com p_status_esperado; divergência -> erro de conflito, API HTTP 409.
3. Rejeitar transição não permitida e exigir justificativa para rejeição/devolução, conforme regras aprovadas.
4. Fechar exatamente um período aberto no histórico (data_fim), inserir novo período, atualizar demandas.status e atualizado_em na mesma transação.
5. Se histórico estiver ausente/inconsistente, falhar fechado; não tentar correção silenciosa.
6. Regras candidatas: RECEBIDA->EM_TRIAGEM; EM_TRIAGEM->EM_ANALISE|REJEITADA; EM_ANALISE->APROVADA|REJEITADA|EM_TRIAGEM; APROVADA->CONVERTIDA_PROJETO|ARQUIVADA; REJEITADA->ARQUIVADA; CONVERTIDA_PROJETO->ARQUIVADA; ARQUIVADA terminal. **Não codificar sem aprovação funcional.**
7. CONVERTIDA_PROJETO exige contrato transacional com provia.projetos; não mudar status sem projeto criado e vínculo persistido.
8. Mesmas restrições SECURITY DEFINER/EXECUTE e logging mínimo da função 1.

## Invariantes e migrações candidatas
- Um único histórico com data_fim IS NULL por demanda (índice UNIQUE parcial após auditar linhas existentes).
- Histórico aberto deve refletir status da demanda; não basta CHECK isolado.
- Restringir alteração direta de histórico e demandas por todos os papéis de API.
- Avaliar índices por instituição_responsavel_id, status, criado_em para consultas; medir antes.
- Antes de qualquer DDL, verificar dados, FKs, triggers, funções, permissões, bloqueios e plano de rollback.

## Testes de aceitação
- Sem JWT 401, perfil sem autorização 403, recurso invisível 404, entrada inválida 400, conflito/transição proibida 409.
- Criar demanda institucional autorizada -> demanda + histórico inicial; falha intermediária -> rollback.
- Professor ALFA não escreve BETA; coordenador BETA não altera ALFA; usuário suspenso/instituição inativa negados.
- Repetição concorrente da mesma transição -> somente uma aprovada; histórico com no máximo um período aberto.
- Falha de criação de projeto impede CONVERTIDA_PROJETO.
- Executar primeiro em branch Neon temporária, depois homologação somente após autorização expressa; testes HTTP reais e aprovação de merge separados.

## Decisões pendentes
A. Quais perfis podem criar demandas institucionais? B. Organizações externas poderão cadastrar diretamente e com qual validação? C. Como é escolhida a instituição responsável quando demanda vem da comunidade? D. Quem pode triar/reabrir? E. Formato de protocolo e chave de idempotência? F. Conversão para projeto e reversões?

**Status:** especificação proposta, sem implementação, migration, alterações de RLS ou deploy.
