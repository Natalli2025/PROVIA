-- REV.34 ONLY. Apply solely to isolated homologation after review.
-- Requires existing provia.usuario_e_admin_global() and provia_api role.
BEGIN;
CREATE TABLE IF NOT EXISTS provia.admin_instituicoes_auditoria (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 instituicao_id uuid NOT NULL,
 ator_auth_id uuid NOT NULL,
 operacao text NOT NULL CHECK (operacao IN ('CRIAR','ATUALIZAR')),
 antes jsonb,
 depois jsonb NOT NULL,
 criado_em timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON provia.admin_instituicoes_auditoria FROM PUBLIC, provia_api;
ALTER TABLE provia.admin_instituicoes_auditoria ENABLE ROW LEVEL SECURITY;
-- Owner-only SECURITY DEFINER functions access this table; API role has no table grants.
CREATE OR REPLACE FUNCTION provia.rev34_admin_salvar_instituicao(
 p_id uuid, p_nome text, p_sigla text, p_cnpj text, p_tipo text, p_status text
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,provia
AS $$
DECLARE v_id uuid; v_before jsonb; v_after jsonb; v_actor uuid;
BEGIN
 IF NOT provia.usuario_e_admin_global() THEN
   RAISE EXCEPTION 'Acesso negado' USING ERRCODE='42501';
 END IF;
 v_actor := NULLIF(current_setting('app.usuario_auth_id',true),'')::uuid;
 IF v_actor IS NULL THEN RAISE EXCEPTION 'Identidade ausente' USING ERRCODE='28000'; END IF;
 IF p_nome IS NULL OR length(btrim(p_nome)) NOT BETWEEN 2 AND 180
 OR p_tipo NOT IN ('FACULDADE','UNIVERSIDADE','CENTRO_UNIVERSITARIO','INSTITUTO','ESCOLA','OUTRO')
 OR p_status NOT IN ('ATIVA','INATIVA')
 OR (p_sigla IS NOT NULL AND length(p_sigla)>30)
 OR (p_cnpj IS NOT NULL AND length(p_cnpj)>18)
 THEN RAISE EXCEPTION 'Parametros invalidos' USING ERRCODE='22023'; END IF;
 IF p_id IS NULL THEN
   INSERT INTO provia.instituicoes(nome,sigla,cnpj,tipo,status)
   VALUES (btrim(p_nome),NULLIF(btrim(p_sigla),''),NULLIF(btrim(p_cnpj),''),p_tipo,p_status)
   RETURNING id INTO v_id;
 ELSE
   SELECT to_jsonb(i) INTO v_before FROM provia.instituicoes i WHERE i.id=p_id FOR UPDATE;
   IF v_before IS NULL THEN RAISE EXCEPTION 'Instituicao nao encontrada' USING ERRCODE='P0002'; END IF;
   UPDATE provia.instituicoes SET nome=btrim(p_nome),sigla=NULLIF(btrim(p_sigla),''),
   cnpj=NULLIF(btrim(p_cnpj),''),tipo=p_tipo,status=p_status,atualizado_em=now()
   WHERE id=p_id RETURNING id INTO v_id;
 END IF;
 SELECT to_jsonb(i) INTO v_after FROM provia.instituicoes i WHERE i.id=v_id;
 INSERT INTO provia.admin_instituicoes_auditoria(instituicao_id,ator_auth_id,operacao,antes,depois)
 VALUES(v_id,v_actor,CASE WHEN p_id IS NULL THEN 'CRIAR' ELSE 'ATUALIZAR' END,v_before,v_after);
 RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION provia.rev34_admin_salvar_instituicao(uuid,text,text,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION provia.rev34_admin_salvar_instituicao(uuid,text,text,text,text,text) TO provia_api;
CREATE OR REPLACE FUNCTION provia.rev34_admin_consultar_auditoria_instituicoes(p_limite integer DEFAULT 50)
RETURNS TABLE(id uuid, instituicao_id uuid, ator_auth_id uuid, operacao text, criado_em timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,provia
AS $
BEGIN
 IF NOT provia.usuario_e_admin_global() THEN
   RAISE EXCEPTION 'Acesso negado' USING ERRCODE='42501';
 END IF;
 IF NULLIF(current_setting('app.usuario_auth_id',true),'') IS NULL THEN
   RAISE EXCEPTION 'Identidade ausente' USING ERRCODE='28000';
 END IF;
 IF p_limite IS NULL OR p_limite < 1 OR p_limite > 100 THEN
   RAISE EXCEPTION 'Limite invalido' USING ERRCODE='22023';
 END IF;
 RETURN QUERY SELECT a.id,a.instituicao_id,a.ator_auth_id,a.operacao,a.criado_em
 FROM provia.admin_instituicoes_auditoria a ORDER BY a.criado_em DESC,a.id DESC LIMIT p_limite;
END $;
REVOKE ALL ON FUNCTION provia.rev34_admin_consultar_auditoria_instituicoes(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION provia.rev34_admin_consultar_auditoria_instituicoes(integer) TO provia_api;
COMMIT;
