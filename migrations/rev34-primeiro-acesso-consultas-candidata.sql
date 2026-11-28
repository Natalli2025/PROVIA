BEGIN;
DO $ BEGIN IF current_user <> 'neondb_owner' THEN RAISE EXCEPTION 'Proprietario de migracao invalido'; END IF; END $;
CREATE FUNCTION provia.rev34_listar_instituicoes_cadastro()
RETURNS TABLE(id uuid,nome varchar,sigla varchar)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp AS $$
 SELECT i.id,i.nome,i.sigla FROM provia.instituicoes i
 WHERE i.status='ATIVA' AND EXISTS (
 SELECT 1 FROM provia.usuarios u JOIN neon_auth."user" a ON a.id=u.auth_id
 WHERE u.auth_id=provia.auth_usuario_id() AND u.status IN ('PENDENTE','ATIVO')
 AND a."emailVerified" IS TRUE AND a.banned IS NOT TRUE
 AND lower(btrim(a.email))=lower(btrim(u.email)))
 ORDER BY i.nome,i.id LIMIT 200;
$$;
REVOKE ALL ON FUNCTION provia.rev34_listar_instituicoes_cadastro() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION provia.rev34_listar_instituicoes_cadastro() TO provia_api;
CREATE FUNCTION provia.rev34_listar_vinculos_pendentes(p_instituicao uuid)
RETURNS TABLE(vinculo_id uuid,nome varchar,perfil varchar,criado_em timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp AS $
BEGIN
 IF NOT EXISTS (SELECT 1 FROM provia.usuarios gestor JOIN neon_auth."user" ga ON ga.id=gestor.auth_id JOIN provia.usuario_instituicoes g ON g.usuario_id=gestor.id JOIN provia.instituicoes i ON i.id=g.instituicao_id WHERE gestor.auth_id=provia.auth_usuario_id() AND gestor.status='ATIVO' AND ga."emailVerified" IS TRUE AND ga.banned IS NOT TRUE AND lower(btrim(ga.email))=lower(btrim(gestor.email)) AND g.instituicao_id=p_instituicao AND g.perfil='ADMIN_INSTITUICAO' AND g.status='ATIVO' AND i.status='ATIVA') THEN
 RAISE EXCEPTION 'Operacao nao autorizada' USING ERRCODE='42501'; END IF;
 RETURN QUERY SELECT ui.id,u.nome,ui.perfil,ui.criado_em FROM provia.usuario_instituicoes ui
 JOIN provia.usuarios u ON u.id=ui.usuario_id
 JOIN neon_auth."user" a ON a.id=u.auth_id
 JOIN provia.instituicoes i ON i.id=ui.instituicao_id
 WHERE ui.instituicao_id=p_instituicao AND ui.status='PENDENTE'
 AND ui.perfil IN ('ALUNO','PROFESSOR','COORDENADOR') AND i.status='ATIVA'
 AND u.status IN ('PENDENTE','ATIVO') AND a."emailVerified" IS TRUE AND a.banned IS NOT TRUE
 AND lower(btrim(a.email))=lower(btrim(u.email))
 AND EXISTS (SELECT 1 FROM provia.usuarios gestor
 JOIN neon_auth."user" ga ON ga.id=gestor.auth_id
 JOIN provia.usuario_instituicoes g ON g.usuario_id=gestor.id
 WHERE gestor.auth_id=provia.auth_usuario_id() AND gestor.status='ATIVO'
 AND gestor.id<>u.id AND ga."emailVerified" IS TRUE AND ga.banned IS NOT TRUE
 AND lower(btrim(ga.email))=lower(btrim(gestor.email))
 AND g.instituicao_id=i.id AND g.perfil='ADMIN_INSTITUICAO' AND g.status='ATIVO')
 ORDER BY ui.criado_em,ui.id LIMIT 200;
END;
$;
REVOKE ALL ON FUNCTION provia.rev34_listar_vinculos_pendentes(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION provia.rev34_listar_vinculos_pendentes(uuid) TO provia_api;
COMMIT;
