-- PROVIA REV.34: estrutura aditiva para aprovacao externa por instituicao.
-- SOMENTE CANDIDATA. Nao executar em REV.33, main ou producao.
-- Executar primeiro em branch Neon temporaria apos revisao e teste.
BEGIN;

CREATE TABLE provia.solicitacoes_organizacao_instituicao (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organizacao_id uuid NOT NULL REFERENCES provia.organizacoes_externas(id),
  instituicao_id uuid NOT NULL REFERENCES provia.instituicoes(id),
  solicitante_usuario_id uuid NOT NULL REFERENCES provia.usuarios(id),
  status varchar(32) NOT NULL DEFAULT 'PENDENTE_GLOBAL'
    CHECK (status IN ('PENDENTE_GLOBAL','PENDENTE_INSTITUICAO','APROVADA','REJEITADA_GLOBAL','REJEITADA_INSTITUICAO')),
  aprovado_global_por uuid REFERENCES provia.usuarios(id),
  aprovado_global_em timestamptz,
  decidido_instituicao_por uuid REFERENCES provia.usuarios(id),
  decidido_instituicao_em timestamptz,
  justificativa_decisao text,
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT solicitacoes_global_par CHECK (
    (aprovado_global_por IS NULL) = (aprovado_global_em IS NULL)
  ),
  CONSTRAINT solicitacoes_instituicao_par CHECK (
    (decidido_instituicao_por IS NULL) = (decidido_instituicao_em IS NULL)
  ),
  CONSTRAINT solicitacoes_etapas_coerentes CHECK (
    (status = 'PENDENTE_GLOBAL' AND aprovado_global_por IS NULL AND decidido_instituicao_por IS NULL)
    OR (status = 'REJEITADA_GLOBAL' AND aprovado_global_por IS NOT NULL AND decidido_instituicao_por IS NULL)
    OR (status = 'PENDENTE_INSTITUICAO' AND aprovado_global_por IS NOT NULL AND decidido_instituicao_por IS NULL)
    OR (status IN ('APROVADA','REJEITADA_INSTITUICAO') AND aprovado_global_por IS NOT NULL AND decidido_instituicao_por IS NOT NULL)
  )
);

-- Uma solicitacao em andamento por par; historico de rejeicoes permanece.
CREATE UNIQUE INDEX solicitacoes_org_inst_pendentes_unico
  ON provia.solicitacoes_organizacao_instituicao (organizacao_id, instituicao_id)
  WHERE status IN ('PENDENTE_GLOBAL','PENDENTE_INSTITUICAO');

-- Uma aprovacao vigente por par; revogacao futura requer fluxo auditado especifico.
CREATE UNIQUE INDEX solicitacoes_org_inst_aprovadas_unico
  ON provia.solicitacoes_organizacao_instituicao (organizacao_id, instituicao_id)
  WHERE status = 'APROVADA';

CREATE INDEX solicitacoes_instituicao_status_idx
  ON provia.solicitacoes_organizacao_instituicao (instituicao_id, status, criado_em DESC);
CREATE INDEX solicitacoes_organizacao_idx
  ON provia.solicitacoes_organizacao_instituicao (organizacao_id, criado_em DESC);

CREATE TABLE provia.solicitacoes_organizacao_historico (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  solicitacao_id uuid NOT NULL REFERENCES provia.solicitacoes_organizacao_instituicao(id) ON DELETE RESTRICT,
  ator_usuario_id uuid NOT NULL REFERENCES provia.usuarios(id),
  acao varchar(32) NOT NULL CHECK (acao IN ('SOLICITAR','APROVAR_GLOBAL','REJEITAR_GLOBAL','APROVAR_INSTITUICAO','REJEITAR_INSTITUICAO')),
  status_anterior varchar(32),
  status_novo varchar(32) NOT NULL,
  justificativa text,
  criado_em timestamptz NOT NULL DEFAULT now(),
  CHECK (status_anterior IS NULL OR status_anterior IN ('PENDENTE_GLOBAL','PENDENTE_INSTITUICAO','APROVADA','REJEITADA_GLOBAL','REJEITADA_INSTITUICAO')),
  CHECK (status_novo IN ('PENDENTE_GLOBAL','PENDENTE_INSTITUICAO','APROVADA','REJEITADA_GLOBAL','REJEITADA_INSTITUICAO'))
);
CREATE INDEX solicitacoes_historico_ordenado_idx
  ON provia.solicitacoes_organizacao_historico (solicitacao_id, criado_em, id);

-- Fechado por padrao: nenhuma politica nem GRANT para provia_api.
ALTER TABLE provia.solicitacoes_organizacao_instituicao ENABLE ROW LEVEL SECURITY;
ALTER TABLE provia.solicitacoes_organizacao_historico ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON provia.solicitacoes_organizacao_instituicao FROM PUBLIC;
REVOKE ALL ON provia.solicitacoes_organizacao_historico FROM PUBLIC;
COMMIT;
