-- PROVIA REV.34: vinculo pendente de administrador institucional
-- Somente homologacao; nao ativa convite nem cria identidade.
BEGIN;
CREATE TABLE IF NOT EXISTS provia.instituicao_admin_auditoria (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 instituicao_id uuid NOT NULL REFERENCES provia.instituicoes(id),
 usuario_id uuid NOT NULL REFERENCES provia.usuarios(id),
 ator_auth_id uuid NOT NULL,
 operacao text NOT NULL CHECK (operacao IN ('VINCULO_PENDENTE')),
 criado_em timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE provia.instituicao_admin_auditoria ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION provia.rev34_admin_vincular_responsavel(
 p_instituicao_id uuid,p_usuario_id uuid
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,pg_temp AS $fn$
DECLARE v_auth uuid; v_id uuid; v_status text;
BEGIN
 IF NOT provia.usuario_e_admin_global() THEN
  RAISE EXCEPTION 'Acesso negado' USING ERRCODE='42501';
 END IF;
 v_auth:=provia.auth_usuario_id();
 IF v_auth IS NULL THEN RAISE EXCEPTION 'Sem identidade' USING ERRCODE='42501'; END IF;
 IF p_instituicao_id IS NULL OR p_usuario_id IS NULL THEN
  RAISE EXCEPTION 'Parametros invalidos' USING ERRCODE='22023';
 END IF;
 PERFORM 1 FROM provia.instituicoes WHERE id=p_instituicao_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Instituicao nao encontrada' USING ERRCODE='P0002'; END IF;
 SELECT status INTO v_status FROM provia.usuarios
 WHERE id=p_usuario_id AND auth_id IS NOT NULL;
 IF NOT FOUND OR v_status NOT IN ('ATIVO','PENDENTE') THEN
  RAISE EXCEPTION 'Usuario indisponivel' USING ERRCODE='P0002';
 END IF;
 INSERT INTO provia.usuario_instituicoes(usuario_id,instituicao_id,perfil,status)
 VALUES(p_usuario_id,p_instituicao_id,'ADMIN_INSTITUICAO','PENDENTE')
 ON CONFLICT (usuario_id,instituicao_id,perfil) DO NOTHING RETURNING id INTO v_id;
 IF v_id IS NULL THEN RAISE EXCEPTION 'Vinculo existente' USING ERRCODE='23505'; END IF;
 INSERT INTO provia.instituicao_admin_auditoria(instituicao_id,usuario_id,ator_auth_id,operacao)
 VALUES(p_instituicao_id,p_usuario_id,v_auth,'VINCULO_PENDENTE');
 RETURN v_id;
END $fn$;
REVOKE ALL ON FUNCTION provia.rev34_admin_vincular_responsavel(uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION provia.rev34_admin_vincular_responsavel(uuid,uuid) TO provia_api;
COMMIT;
