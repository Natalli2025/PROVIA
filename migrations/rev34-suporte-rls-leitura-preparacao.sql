-- REV34 suporte: executar somente apos migracao de tabelas em branch homologacao.
BEGIN;
CREATE POLICY suporte_chamados_select_vinculo ON provia.suporte_chamados FOR SELECT TO provia_api USING (provia.usuario_e_admin_global() OR provia.usuario_pertence_instituicao(instituicao_id));
CREATE POLICY suporte_mensagens_select_vinculo ON provia.suporte_mensagens FOR SELECT TO provia_api USING (EXISTS (SELECT 1 FROM provia.suporte_chamados c WHERE c.id=chamado_id AND (provia.usuario_e_admin_global() OR provia.usuario_pertence_instituicao(c.instituicao_id)) AND (visibilidade='CLIENTE' OR provia.usuario_e_admin_global())));
CREATE POLICY suporte_historico_select_vinculo ON provia.suporte_historico FOR SELECT TO provia_api USING (EXISTS (SELECT 1 FROM provia.suporte_chamados c WHERE c.id=chamado_id AND (provia.usuario_e_admin_global() OR provia.usuario_pertence_instituicao(c.instituicao_id))));
CREATE POLICY suporte_anexos_select_vinculo ON provia.suporte_anexos FOR SELECT TO provia_api USING (EXISTS (SELECT 1 FROM provia.suporte_chamados c WHERE c.id=chamado_id AND (provia.usuario_e_admin_global() OR provia.usuario_pertence_instituicao(c.instituicao_id))));
GRANT SELECT ON provia.suporte_chamados,provia.suporte_mensagens,provia.suporte_historico,provia.suporte_anexos TO provia_api;
COMMIT;