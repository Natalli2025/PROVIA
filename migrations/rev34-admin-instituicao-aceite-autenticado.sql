-- PROVIA REV.34: aceite autenticado do administrador institucional
-- Executar exclusivamente na homologacao REV.34.
CREATE TABLE IF NOT EXISTS provia.instituicao_admin_aceites (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 vinculo_id uuid NOT NULL UNIQUE REFERENCES provia.usuario_instituicoes(id),
 instituicao_id uuid NOT NULL REFERENCES provia.instituicoes(id),
 usuario_id uuid NOT NULL REFERENCES provia.usuarios(id),
 auth_id uuid NOT NULL,
 aceito_em timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE provia.instituicao_admin_aceites ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION provia.rev34_admin_aceitar_responsabilidade(p_vinculo_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $fn$
DECLARE v_auth uuid; v_usuario uuid; v_instituicao uuid; v_email text; v_verified boolean;
BEGIN
 v_auth:=provia.auth_usuario_id();
 IF v_auth IS NULL OR p_vinculo_id IS NULL THEN
  RAISE EXCEPTION 'Identidade ou vinculo invalido' USING ERRCODE='42501';
 END IF;
 SELECT u.id,ui.instituicao_id,lower(btrim(u.email)),a."emailVerified"
 INTO v_usuario,v_instituicao,v_email,v_verified
 FROM provia.usuario_instituicoes ui
 JOIN provia.usuarios u ON u.id=ui.usuario_id
 JOIN neon_auth."user" a ON a.id=u.auth_id
 JOIN provia.instituicoes i ON i.id=ui.instituicao_id
 WHERE ui.id=p_vinculo_id AND ui.perfil='ADMIN_INSTITUICAO'
 AND ui.status='PENDENTE' AND u.status='ATIVO'
 AND u.auth_id=v_auth AND a."emailVerified" IS TRUE
 AND lower(btrim(a.email))=lower(btrim(u.email))
 AND a.banned IS NOT TRUE AND i.status='ATIVA'
 FOR UPDATE OF ui;
 IF NOT FOUND THEN
  RAISE EXCEPTION 'Vinculo nao elegivel para aceite' USING ERRCODE='42501';
 END IF;
 UPDATE provia.usuario_instituicoes SET status='ATIVO',atualizado_em=now() WHERE id=p_vinculo_id;
 INSERT INTO provia.instituicao_admin_aceites(vinculo_id,instituicao_id,usuario_id,auth_id)
 VALUES(p_vinculo_id,v_instituicao,v_usuario,v_auth);
 RETURN p_vinculo_id;
END $fn$;
REVOKE ALL ON FUNCTION provia.rev34_admin_aceitar_responsabilidade(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION provia.rev34_admin_aceitar_responsabilidade(uuid) TO provia_api;
