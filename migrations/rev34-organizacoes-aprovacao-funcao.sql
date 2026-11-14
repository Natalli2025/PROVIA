-- REV34: funcoes de negocio para aprovacao externa, em branch temporaria primeiro.
-- Executar somente apos revisar privilegios, transacoes e identidade Neon Auth.
-- Nao expor diretamente sem JWT validado no servidor e SET LOCAL ROLE provia_api.
CREATE OR REPLACE FUNCTION provia.rev34_decidir_solicitacao_externa(
  p_solicitacao uuid, p_acao text, p_justificativa text DEFAULT NULL
) RETURNS TABLE (solicitacao_id uuid, novo_status text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE
  v_auth uuid;
  v_ator uuid;
  v_s provia.solicitacoes_organizacao_instituicao%ROWTYPE;
  v_status text;
  v_global boolean;
  v_inst boolean;
BEGIN
  v_auth := provia.auth_usuario_id();
  IF v_auth IS NULL THEN RAISE EXCEPTION 'NAO_AUTENTICADO' USING ERRCODE='28000'; END IF;
  SELECT u.id INTO v_ator FROM provia.usuarios u
   WHERE u.auth_id=v_auth AND u.status='ATIVO';
  IF v_ator IS NULL THEN RAISE EXCEPTION 'ATOR_INATIVO' USING ERRCODE='42501'; END IF;
  IF p_acao NOT IN ('APROVAR_GLOBAL','REJEITAR_GLOBAL','APROVAR_INSTITUICAO','REJEITAR_INSTITUICAO')
     OR p_acao IS NULL THEN RAISE EXCEPTION 'ACAO_INVALIDA' USING ERRCODE='22023'; END IF;
  IF p_justificativa IS NOT NULL AND length(p_justificativa)>2000 THEN
    RAISE EXCEPTION 'JUSTIFICATIVA_INVALIDA' USING ERRCODE='22023';
  END IF;
  IF p_acao LIKE 'REJEITAR_%' AND nullif(btrim(p_justificativa),'') IS NULL THEN
    RAISE EXCEPTION 'JUSTIFICATIVA_OBRIGATORIA' USING ERRCODE='22023';
  END IF;
  SELECT * INTO v_s FROM provia.solicitacoes_organizacao_instituicao
   WHERE id=p_solicitacao FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'SOLICITACAO_NAO_ENCONTRADA' USING ERRCODE='P0002'; END IF;
  SELECT EXISTS(SELECT 1 FROM provia.administradores_plataforma a
     WHERE a.usuario_id=v_ator AND a.perfil='ADMIN_GLOBAL' AND a.status='ATIVO')
    INTO v_global;
  SELECT EXISTS(SELECT 1 FROM provia.usuario_instituicoes ui
     JOIN provia.instituicoes i ON i.id=ui.instituicao_id
     WHERE ui.usuario_id=v_ator AND ui.instituicao_id=v_s.instituicao_id
       AND ui.perfil='ADMIN_INSTITUICAO' AND ui.status='ATIVO' AND i.status='ATIVA')
    INTO v_inst;
  IF v_s.status='PENDENTE_GLOBAL' AND p_acao IN ('APROVAR_GLOBAL','REJEITAR_GLOBAL') AND v_global THEN
    v_status := CASE WHEN p_acao='APROVAR_GLOBAL' THEN 'PENDENTE_INSTITUICAO' ELSE 'REJEITADA_GLOBAL' END;
    UPDATE provia.solicitacoes_organizacao_instituicao
      SET status=v_status, aprovado_global_por=v_ator, aprovado_global_em=now(),
          justificativa_decisao=p_justificativa, atualizado_em=now()
      WHERE id=p_solicitacao;
  ELSIF v_s.status='PENDENTE_INSTITUICAO' AND p_acao IN ('APROVAR_INSTITUICAO','REJEITAR_INSTITUICAO') AND v_inst THEN
    v_status := CASE WHEN p_acao='APROVAR_INSTITUICAO' THEN 'APROVADA' ELSE 'REJEITADA_INSTITUICAO' END;
    UPDATE provia.solicitacoes_organizacao_instituicao
      SET status=v_status, decidido_instituicao_por=v_ator, decidido_instituicao_em=now(),
          justificativa_decisao=p_justificativa, atualizado_em=now()
      WHERE id=p_solicitacao;
  ELSE
    RAISE EXCEPTION 'ACESSO_OU_TRANSICAO_NEGADA' USING ERRCODE='42501';
  END IF;
  INSERT INTO provia.solicitacoes_organizacao_historico
    (solicitacao_id,ator_usuario_id,acao,status_anterior,status_novo,justificativa)
  VALUES (p_solicitacao,v_ator,p_acao,v_s.status,v_status,p_justificativa);
  RETURN QUERY SELECT p_solicitacao,v_status;
END;
$fn$;
REVOKE ALL ON FUNCTION provia.rev34_decidir_solicitacao_externa(uuid,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION provia.rev34_decidir_solicitacao_externa(uuid,text,text) TO provia_api;
