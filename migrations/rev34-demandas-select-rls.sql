-- REV.34: leitura somente; aplicar primeiro na branch temporaria de validacao.
-- Nao concede INSERT, UPDATE ou DELETE nem habilita endpoints HTTP.
BEGIN;
CREATE FUNCTION provia.rev34_pode_ler_demanda(p_instituicao uuid, p_solicitante uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $function$
  SELECT provia.usuario_e_admin_global() OR EXISTS (
    SELECT 1 FROM provia.usuarios u
    JOIN provia.usuario_instituicoes ui ON ui.usuario_id=u.id
    JOIN provia.instituicoes i ON i.id=ui.instituicao_id
    WHERE u.auth_id=provia.auth_usuario_id() AND u.status='ATIVO'
      AND ui.status='ATIVO' AND i.status='ATIVA'
      AND i.id=p_instituicao
      AND (ui.perfil IN ('ADMIN_INSTITUICAO','COORDENADOR')
        OR (ui.perfil IN ('PROFESSOR','ALUNO') AND u.id=p_solicitante))
  )
$function$;
REVOKE ALL ON FUNCTION provia.rev34_pode_ler_demanda(uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION provia.rev34_pode_ler_demanda(uuid,uuid) TO provia_api;
ALTER TABLE provia.demandas ENABLE ROW LEVEL SECURITY;
CREATE POLICY rev34_demandas_select ON provia.demandas FOR SELECT TO provia_api USING (provia.rev34_pode_ler_demanda(instituicao_responsavel_id,usuario_solicitante_id));
GRANT SELECT ON provia.demandas TO provia_api;
COMMIT;
