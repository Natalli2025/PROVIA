-- CANDIDATA: nao aplicar em producao. Revisar proprietario e grants antes de executar.
BEGIN;
DO $ BEGIN IF current_user <> 'neondb_owner' THEN RAISE EXCEPTION 'Proprietario de migracao invalido'; END IF; END $;
CREATE FUNCTION provia.rev34_registrar_usuario()
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO pg_catalog, pg_temp
AS $$
DECLARE v_auth uuid := provia.auth_usuario_id(); v_id uuid; v_nome text; v_email text; v_status text;
BEGIN
 IF v_auth IS NULL THEN RAISE EXCEPTION 'Identidade ausente' USING ERRCODE='42501'; END IF;
 SELECT btrim(a.name), lower(btrim(a.email)) INTO v_nome,v_email
 FROM neon_auth."user" a WHERE a.id=v_auth AND a."emailVerified" IS TRUE AND a.banned IS NOT TRUE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Identidade nao elegivel' USING ERRCODE='42501'; END IF;
 IF length(v_nome) NOT BETWEEN 1 AND 200 OR length(v_email) NOT BETWEEN 1 AND 254 THEN
 RAISE EXCEPTION 'Dados invalidos' USING ERRCODE='22023'; END IF;
 INSERT INTO provia.usuarios(auth_id,nome,email,status)
 VALUES(v_auth,v_nome,v_email,'PENDENTE')
 ON CONFLICT (auth_id) DO NOTHING;
 SELECT id,status INTO v_id,v_status FROM provia.usuarios WHERE auth_id=v_auth AND lower(btrim(email))=v_email;
 IF NOT FOUND OR v_status NOT IN ('PENDENTE','ATIVO') THEN
 RAISE EXCEPTION 'Cadastro indisponivel' USING ERRCODE='42501'; END IF;
 RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION provia.rev34_registrar_usuario() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION provia.rev34_registrar_usuario() TO provia_api;
COMMIT;
