-- CANDIDATA: nao executar antes de revisao e testes em homologacao.
BEGIN;
DO $ BEGIN IF current_user <> 'neondb_owner' THEN RAISE EXCEPTION 'Proprietario de migracao invalido'; END IF; END $;
CREATE TABLE provia.vinculos_academicos_auditoria (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 vinculo_id uuid NOT NULL REFERENCES provia.usuario_instituicoes(id),
 ator_auth_id uuid NOT NULL REFERENCES neon_auth."user"(id),
 decisao text NOT NULL CHECK (decisao IN ('APROVADO','REJEITADO')),
 justificativa text NOT NULL CHECK (length(btrim(justificativa)) BETWEEN 1 AND 2000),
 criado_em timestamptz NOT NULL DEFAULT now(),
 UNIQUE(vinculo_id)
);
ALTER TABLE provia.vinculos_academicos_auditoria ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON provia.vinculos_academicos_auditoria FROM PUBLIC, provia_api;
CREATE FUNCTION provia.rev34_decidir_vinculo(p_vinculo_id uuid,p_decisao text,p_justificativa text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp
AS $$
DECLARE v_auth uuid := provia.auth_usuario_id(); v_alvo uuid; v_inst uuid; v_status text; v_perfil text; v_ator uuid;
BEGIN
 IF v_auth IS NULL THEN RAISE EXCEPTION 'Identidade ausente' USING ERRCODE='42501'; END IF;
 IF p_vinculo_id IS NULL OR p_decisao IS NULL OR p_decisao NOT IN ('APROVADO','REJEITADO')
 OR p_justificativa IS NULL OR length(btrim(p_justificativa)) NOT BETWEEN 1 AND 2000 THEN
 RAISE EXCEPTION 'Parametros invalidos' USING ERRCODE='22023'; END IF;
 SELECT usuario_id,instituicao_id,status,perfil INTO v_alvo,v_inst,v_status,v_perfil
 FROM provia.usuario_instituicoes WHERE id=p_vinculo_id;
 IF NOT FOUND OR v_perfil NOT IN ('ALUNO','PROFESSOR','COORDENADOR') THEN
 RAISE EXCEPTION 'Operacao nao autorizada' USING ERRCODE='42501'; END IF;
 -- Serializa alteracoes dos usuarios envolvidos em ordem deterministica.
 PERFORM u.id FROM provia.usuarios u WHERE u.id=v_alvo OR u.auth_id=v_auth ORDER BY u.id FOR UPDATE;
 SELECT u.id INTO v_ator FROM provia.usuarios u JOIN neon_auth."user" a ON a.id=u.auth_id
 WHERE u.auth_id=v_auth AND u.status='ATIVO' AND a."emailVerified" IS TRUE
 AND a.banned IS NOT TRUE AND lower(btrim(a.email))=lower(btrim(u.email));
 IF NOT FOUND OR v_ator=v_alvo THEN RAISE EXCEPTION 'Operacao nao autorizada' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM provia.instituicoes WHERE id=v_inst AND status='ATIVA' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Operacao nao autorizada' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM provia.usuario_instituicoes WHERE usuario_id=v_ator AND instituicao_id=v_inst
 AND perfil='ADMIN_INSTITUICAO' AND status='ATIVO' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Operacao nao autorizada' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM provia.usuarios u JOIN neon_auth."user" a ON a.id=u.auth_id
 WHERE u.id=v_alvo AND u.status IN ('PENDENTE','ATIVO') AND a."emailVerified" IS TRUE
 AND a.banned IS NOT TRUE AND lower(btrim(a.email))=lower(btrim(u.email));
 IF NOT FOUND THEN RAISE EXCEPTION 'Usuario indisponivel' USING ERRCODE='42501'; END IF;
 UPDATE provia.usuario_instituicoes SET status=CASE WHEN p_decisao='APROVADO' THEN 'ATIVO' ELSE 'INATIVO' END,
 atualizado_em=now() WHERE id=p_vinculo_id AND usuario_id=v_alvo AND instituicao_id=v_inst
 AND perfil=v_perfil AND status='PENDENTE';
 IF NOT FOUND THEN RAISE EXCEPTION 'Vinculo ja decidido ou indisponivel' USING ERRCODE='40001'; END IF;
 IF p_decisao='APROVADO' THEN
 IF EXISTS (SELECT 1 FROM provia.usuarios u JOIN provia.usuario_instituicoes ui ON ui.usuario_id=u.id WHERE u.id=v_alvo AND u.status='PENDENTE' AND ui.status='ATIVO' AND ui.id<>p_vinculo_id)
 OR EXISTS (SELECT 1 FROM provia.usuarios u JOIN provia.administradores_plataforma ap ON ap.usuario_id=u.id WHERE u.id=v_alvo AND u.status='PENDENTE' AND ap.status='ATIVO')
 OR EXISTS (SELECT 1 FROM provia.usuarios u JOIN provia.usuario_organizacoes uo ON uo.usuario_id=u.id WHERE u.id=v_alvo AND u.status='PENDENTE' AND uo.status='ATIVO') THEN
 RAISE EXCEPTION 'Privilegios preexistentes requerem revisao' USING ERRCODE='42501'; END IF;
 UPDATE provia.usuarios SET status='ATIVO',atualizado_em=now() WHERE id=v_alvo AND status='PENDENTE';
 END IF;
 INSERT INTO provia.vinculos_academicos_auditoria(vinculo_id,ator_auth_id,decisao,justificativa)
 VALUES(p_vinculo_id,v_auth,p_decisao,btrim(p_justificativa));
 RETURN p_vinculo_id;
END;
$$;
REVOKE ALL ON FUNCTION provia.rev34_decidir_vinculo(uuid,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION provia.rev34_decidir_vinculo(uuid,text,text) TO provia_api;
COMMIT;
