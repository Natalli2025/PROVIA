-- REV34 auditoria institucional (homologacao)
CREATE OR REPLACE FUNCTION provia.rev34_admin_consultar_auditoria_instituicoes(p_limite integer DEFAULT 50)
RETURNS TABLE(id bigint,instituicao_id uuid,ator_auth_id uuid,operacao text,criado_em timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $fn$
BEGIN
 IF NOT provia.usuario_e_admin_global() THEN
  RAISE EXCEPTION 'Acesso negado' USING ERRCODE='42501';
 END IF;
 RETURN QUERY
 SELECT a.id,a.instituicao_id,a.ator_auth_id,a.operacao,a.criado_em
 FROM provia.instituicoes_auditoria a
 ORDER BY a.criado_em DESC,a.id DESC
 LIMIT LEAST(GREATEST(COALESCE(p_limite,50),1),100);
END $fn$;
REVOKE ALL ON FUNCTION provia.rev34_admin_consultar_auditoria_instituicoes(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION provia.rev34_admin_consultar_auditoria_instituicoes(integer) TO provia_api;
