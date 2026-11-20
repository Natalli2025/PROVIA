-- PROVIA REV.34 | CANDIDATA NAO APLICADA | EXECUTAR SOMENTE APOS APROVACAO
-- Escopo deliberadamente restrito: demandas institucionais de coordenadores/admins ativos.
-- Sem suporte a origens externas, idempotencia, conversao em projeto ou reabertura.
-- Preflight obrigatório: validar períodos abertos e histórico legado antes de CREATE INDEX.
BEGIN;

CREATE UNIQUE INDEX rev34_demanda_historico_um_aberto_idx
ON provia.demanda_historico(demanda_id) WHERE data_fim IS NULL;

CREATE FUNCTION provia.rev34_criar_demanda(
 p_titulo text, p_descricao text, p_origem text, p_instituicao_responsavel_id uuid,
 p_instituicao_origem_id uuid DEFAULT NULL, p_organizacao_origem_id uuid DEFAULT NULL,
 p_categoria text DEFAULT NULL, p_idempotency_key uuid DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO pg_catalog, pg_temp
AS $fn$
DECLARE v_usuario uuid; v_id uuid; v_agora timestamptz := clock_timestamp();
BEGIN
 IF provia.auth_usuario_id() IS NULL THEN RAISE EXCEPTION 'Sem identidade' USING ERRCODE='42501'; END IF;
 IF p_origem IS DISTINCT FROM 'INSTITUICAO' OR p_instituicao_responsavel_id IS NULL
    OR p_instituicao_origem_id IS DISTINCT FROM p_instituicao_responsavel_id
    OR p_organizacao_origem_id IS NOT NULL OR p_idempotency_key IS NOT NULL THEN
   RAISE EXCEPTION 'Escopo de criacao nao habilitado' USING ERRCODE='22023';
 END IF;
 IF length(btrim(coalesce(p_titulo,''))) NOT BETWEEN 5 AND 200
    OR length(btrim(coalesce(p_descricao,''))) NOT BETWEEN 10 AND 10000
    OR length(coalesce(p_categoria,'')) > 100 THEN
   RAISE EXCEPTION 'Dados invalidos' USING ERRCODE='22023';
 END IF;
 SELECT u.id INTO v_usuario FROM provia.usuarios u
 JOIN provia.usuario_instituicoes ui ON ui.usuario_id=u.id
 JOIN provia.instituicoes i ON i.id=ui.instituicao_id
 WHERE u.auth_id=provia.auth_usuario_id() AND u.status='ATIVO'
   AND ui.status='ATIVO' AND ui.perfil IN ('ADMIN_INSTITUICAO','COORDENADOR')
   AND i.status='ATIVA' AND i.id=p_instituicao_responsavel_id
 LIMIT 1;
 IF v_usuario IS NULL THEN RAISE EXCEPTION 'Acesso negado' USING ERRCODE='42501'; END IF;
 INSERT INTO provia.demandas(titulo,descricao,categoria,origem,usuario_solicitante_id,
   instituicao_origem_id,instituicao_responsavel_id,status,prioridade,criado_em,atualizado_em)
 VALUES (btrim(p_titulo),btrim(p_descricao),nullif(btrim(p_categoria),''),
   'INSTITUICAO',v_usuario,p_instituicao_origem_id,p_instituicao_responsavel_id,
   'RECEBIDA','NORMAL',v_agora,v_agora) RETURNING id INTO v_id;
 INSERT INTO provia.demanda_historico(demanda_id,usuario_responsavel_id,status_anterior,
   status_novo,data_inicio,criado_em)
 VALUES(v_id,v_usuario,NULL,'RECEBIDA',v_agora,v_agora);
 RETURN v_id;
END
$fn$;

CREATE FUNCTION provia.rev34_transicionar_demanda(
 p_demanda_id uuid, p_status_esperado text, p_status_novo text,
 p_justificativa text DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO pg_catalog, pg_temp
AS $fn$
DECLARE v_demanda provia.demandas%ROWTYPE; v_usuario uuid; v_abertos integer;
        v_agora timestamptz := clock_timestamp();
BEGIN
 IF provia.auth_usuario_id() IS NULL OR p_demanda_id IS NULL THEN
   RAISE EXCEPTION 'Identidade ou demanda ausente' USING ERRCODE='42501';
 END IF;
 SELECT * INTO v_demanda FROM provia.demandas WHERE id=p_demanda_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Demanda nao encontrada' USING ERRCODE='P0002'; END IF;
 SELECT u.id INTO v_usuario FROM provia.usuarios u
 JOIN provia.usuario_instituicoes ui ON ui.usuario_id=u.id
 JOIN provia.instituicoes i ON i.id=ui.instituicao_id
 WHERE u.auth_id=provia.auth_usuario_id() AND u.status='ATIVO'
   AND ui.status='ATIVO' AND ui.perfil IN ('ADMIN_INSTITUICAO','COORDENADOR')
   AND i.status='ATIVA' AND i.id=v_demanda.instituicao_responsavel_id
 LIMIT 1;
 IF v_usuario IS NULL THEN RAISE EXCEPTION 'Acesso negado' USING ERRCODE='42501'; END IF;
 IF v_demanda.status IS DISTINCT FROM p_status_esperado THEN
   RAISE EXCEPTION 'Conflito de status' USING ERRCODE='40001';
 END IF;
 IF NOT (
   (v_demanda.status='RECEBIDA' AND p_status_novo='EM_TRIAGEM') OR
   (v_demanda.status='EM_TRIAGEM' AND p_status_novo IN ('EM_ANALISE','REJEITADA')) OR
   (v_demanda.status='EM_ANALISE' AND p_status_novo IN ('APROVADA','REJEITADA'))
 ) THEN RAISE EXCEPTION 'Transicao nao habilitada' USING ERRCODE='22023'; END IF;
 IF p_status_novo='REJEITADA' AND length(btrim(coalesce(p_justificativa,''))) < 10 THEN
   RAISE EXCEPTION 'Justificativa obrigatoria' USING ERRCODE='22023';
 END IF;
 IF length(coalesce(p_justificativa,'')) > 2000 THEN
   RAISE EXCEPTION 'Justificativa excede limite' USING ERRCODE='22023';
 END IF;
 SELECT count(*) INTO v_abertos FROM provia.demanda_historico
 WHERE demanda_id=p_demanda_id AND data_fim IS NULL;
 IF v_abertos <> 1 OR NOT EXISTS(
   SELECT 1 FROM provia.demanda_historico
   WHERE demanda_id=p_demanda_id AND data_fim IS NULL AND status_novo=v_demanda.status
 ) THEN RAISE EXCEPTION 'Historico inconsistente' USING ERRCODE='23514'; END IF;
 UPDATE provia.demanda_historico SET data_fim=greatest(v_agora,data_inicio)
 WHERE demanda_id=p_demanda_id AND data_fim IS NULL;
 INSERT INTO provia.demanda_historico(demanda_id,usuario_responsavel_id,status_anterior,
   status_novo,justificativa,data_inicio,criado_em)
 VALUES(p_demanda_id,v_usuario,v_demanda.status,p_status_novo,
   nullif(btrim(p_justificativa),''),v_agora,v_agora);
 UPDATE provia.demandas SET status=p_status_novo,atualizado_em=v_agora WHERE id=p_demanda_id;
 RETURN p_demanda_id;
END
$fn$;

REVOKE ALL ON FUNCTION provia.rev34_criar_demanda(text,text,text,uuid,uuid,uuid,text,uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION provia.rev34_transicionar_demanda(uuid,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION provia.rev34_criar_demanda(text,text,text,uuid,uuid,uuid,text,uuid) TO provia_api;
GRANT EXECUTE ON FUNCTION provia.rev34_transicionar_demanda(uuid,text,text,text) TO provia_api;
COMMIT;
