-- CANDIDATA. Aplicar somente apos revisao e homologacao da migracao de identidade.
BEGIN;
DO $ BEGIN IF current_user <> 'neondb_owner' THEN RAISE EXCEPTION 'Proprietario de migracao invalido'; END IF; END $;
CREATE FUNCTION provia.rev34_solicitar_vinculo(p_instituicao_id uuid,p_perfil text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO pg_catalog, pg_temp
AS $$
DECLARE v_auth uuid := provia.auth_usuario_id(); v_usuario uuid; v_id uuid; v_status text;
BEGIN
 IF v_auth IS NULL THEN RAISE EXCEPTION 'Identidade ausente' USING ERRCODE='42501'; END IF;
 IF p_instituicao_id IS NULL OR p_perfil IS NULL OR p_perfil NOT IN ('ALUNO','PROFESSOR','COORDENADOR') THEN
 RAISE EXCEPTION 'Solicitacao invalida' USING ERRCODE='22023'; END IF;
 SELECT u.id INTO v_usuario FROM provia.usuarios u
 JOIN neon_auth."user" a ON a.id=u.auth_id
 WHERE u.auth_id=v_auth AND u.status IN ('PENDENTE','ATIVO')
 AND a."emailVerified" IS TRUE AND a.banned IS NOT TRUE
 AND lower(btrim(a.email))=lower(btrim(u.email))
 FOR UPDATE OF u;
 IF NOT FOUND THEN RAISE EXCEPTION 'Identidade nao elegivel' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM provia.instituicoes WHERE id=p_instituicao_id AND status='ATIVA' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Instituicao indisponivel' USING ERRCODE='22023'; END IF;
 INSERT INTO provia.usuario_instituicoes(usuario_id,instituicao_id,perfil,status)
 VALUES(v_usuario,p_instituicao_id,p_perfil,'PENDENTE')
 ON CONFLICT (usuario_id,instituicao_id,perfil) DO NOTHING;
 SELECT id,status INTO v_id,v_status FROM provia.usuario_instituicoes
 WHERE usuario_id=v_usuario AND instituicao_id=p_instituicao_id AND perfil=p_perfil;
 IF NOT FOUND OR v_status NOT IN ('PENDENTE','ATIVO') THEN
 RAISE EXCEPTION 'Vinculo indisponivel' USING ERRCODE='42501'; END IF;
 RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION provia.rev34_solicitar_vinculo(uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION provia.rev34_solicitar_vinculo(uuid,text) TO provia_api;
CREATE FUNCTION provia.rev34_meus_vinculos()
RETURNS TABLE(vinculo_id uuid,instituicao_id uuid,perfil varchar,status varchar)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
AS $$
 SELECT ui.id,ui.instituicao_id,ui.perfil,ui.status
 FROM provia.usuario_instituicoes ui JOIN provia.usuarios u ON u.id=ui.usuario_id
 JOIN neon_auth."user" a ON a.id=u.auth_id
 WHERE u.auth_id=provia.auth_usuario_id() AND u.status IN ('PENDENTE','ATIVO')
 AND a."emailVerified" IS TRUE AND a.banned IS NOT TRUE
 AND lower(btrim(a.email))=lower(btrim(u.email));
$$;
REVOKE ALL ON FUNCTION provia.rev34_meus_vinculos() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION provia.rev34_meus_vinculos() TO provia_api;
COMMIT;
