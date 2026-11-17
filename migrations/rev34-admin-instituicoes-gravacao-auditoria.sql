-- PROVIA REV.34: gestao institucional / homologacao
-- Aplicar apenas em branch Neon de homologacao apos revisar o ambiente.
BEGIN;
CREATE TABLE IF NOT EXISTS provia.instituicoes_auditoria (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 instituicao_id uuid NOT NULL REFERENCES provia.instituicoes(id),
 ator_auth_id uuid NOT NULL,
 operacao text NOT NULL CHECK (operacao IN ('CRIACAO','EDICAO')),
 antes jsonb,
 depois jsonb NOT NULL,
 criado_em timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE provia.instituicoes_auditoria ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION provia.rev34_admin_salvar_instituicao(
 p_id uuid,p_nome text,p_sigla text,p_cnpj text,p_tipo text,p_status text
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $fn$
DECLARE v_id uuid; v_auth uuid; v_antes jsonb; v_depois jsonb;
BEGIN
 IF NOT provia.usuario_e_admin_global() THEN
  RAISE EXCEPTION 'Acesso negado' USING ERRCODE='42501';
 END IF;
 v_auth:=provia.auth_usuario_id();
 IF v_auth IS NULL THEN RAISE EXCEPTION 'Identidade ausente' USING ERRCODE='42501'; END IF;
 IF length(btrim(coalesce(p_nome,''))) NOT BETWEEN 2 AND 180
    OR p_tipo IS NULL OR p_tipo NOT IN ('FACULDADE','UNIVERSIDADE','CENTRO_UNIVERSITARIO','INSTITUTO','ESCOLA','OUTRO')
    OR p_status IS NULL OR p_status NOT IN ('ATIVA','INATIVA')
    OR length(coalesce(p_sigla,''))>30 OR length(coalesce(p_cnpj,''))>18
 THEN RAISE EXCEPTION 'Parametros invalidos' USING ERRCODE='22023'; END IF;
 IF p_cnpj IS NOT NULL AND p_cnpj<>'' AND p_cnpj !~ '^[0-9]{14}$'
 THEN RAISE EXCEPTION 'CNPJ invalido' USING ERRCODE='22023'; END IF;
 IF p_id IS NULL THEN
  INSERT INTO provia.instituicoes(nome,sigla,cnpj,tipo,status)
  VALUES (btrim(p_nome),nullif(btrim(p_sigla),''),nullif(p_cnpj,''),p_tipo,p_status)
  RETURNING id INTO v_id;
 ELSE
  SELECT to_jsonb(i) INTO v_antes FROM provia.instituicoes i WHERE i.id=p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Instituicao inexistente' USING ERRCODE='P0002'; END IF;
  UPDATE provia.instituicoes
   SET nome=btrim(p_nome),sigla=nullif(btrim(p_sigla),''),
       cnpj=nullif(p_cnpj,''),tipo=p_tipo,status=p_status,atualizado_em=now()
   WHERE id=p_id RETURNING id INTO v_id;
 END IF;
 SELECT to_jsonb(i) INTO v_depois FROM provia.instituicoes i WHERE i.id=v_id;
 INSERT INTO provia.instituicoes_auditoria(instituicao_id,ator_auth_id,operacao,antes,depois)
 VALUES(v_id,v_auth,CASE WHEN p_id IS NULL THEN 'CRIACAO' ELSE 'EDICAO' END,v_antes,v_depois);
 RETURN v_id;
END
$fn$;
REVOKE ALL ON FUNCTION provia.rev34_admin_salvar_instituicao(uuid,text,text,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION provia.rev34_admin_salvar_instituicao(uuid,text,text,text,text,text) TO provia_api;
COMMIT;
