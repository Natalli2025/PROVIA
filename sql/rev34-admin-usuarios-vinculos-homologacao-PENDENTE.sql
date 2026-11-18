-- PROVIA REV.34 - PROPOSTA NAO EXECUTADA.
-- Exclusivo para branch Neon br-lively-cloud-b53hds9q.
-- Revisar e aprovar antes de executar. NUNCA aplicar na producao.
BEGIN;
CREATE OR REPLACE FUNCTION provia.admin_listar_usuarios_vinculos()
RETURNS TABLE (
  id uuid, nome varchar, email varchar, status varchar,
  instituicao_id uuid, instituicao_nome varchar, perfil varchar, vinculo_status varchar
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $function$
BEGIN
  IF NOT provia.usuario_e_admin_global() THEN
    RAISE EXCEPTION 'Acesso administrativo nao autorizado' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT u.id, u.nome, u.email, u.status,
           ui.instituicao_id, i.nome, ui.perfil, ui.status
    FROM provia.usuarios AS u
    LEFT JOIN provia.usuario_instituicoes AS ui ON ui.usuario_id = u.id
    LEFT JOIN provia.instituicoes AS i ON i.id = ui.instituicao_id
    ORDER BY u.nome, i.nome, ui.perfil
    LIMIT 500;
END;
$function$;
REVOKE ALL ON FUNCTION provia.admin_listar_usuarios_vinculos() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION provia.admin_listar_usuarios_vinculos() TO provia_api;
COMMIT;
