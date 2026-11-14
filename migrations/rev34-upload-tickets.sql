-- PROVIA REV.34: execute ONLY on isolated develop-rev34 branch after review.
-- No production changes. Do not grant access to browser roles.
CREATE TABLE IF NOT EXISTS provia.upload_tickets (
  token_hash char(64) PRIMARY KEY,
  instituicao_id uuid NOT NULL REFERENCES provia.instituicoes(id),
  entrega_id uuid NOT NULL REFERENCES provia.atividade_entregas(id),
  usuario_id uuid NOT NULL REFERENCES provia.usuarios(id),
  armazenamento_chave text NOT NULL UNIQUE,
  nome_original varchar(255) NOT NULL,
  tipo_mime varchar(255) NOT NULL,
  tamanho_bytes bigint NOT NULL CHECK (tamanho_bytes BETWEEN 1 AND 20971520),
  expira_em timestamptz NOT NULL,
  consumido_em timestamptz,
  criado_em timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT upload_tickets_token_hash_format CHECK (token_hash ~ '^[0-9a-f]{64}$')
);
CREATE INDEX IF NOT EXISTS upload_tickets_expira_em_idx
  ON provia.upload_tickets (expira_em);
ALTER TABLE provia.upload_tickets ENABLE ROW LEVEL SECURITY;
-- No policies: only a separately reviewed, least-privilege server role
-- should be granted INSERT and UPDATE/SELECT for this table.
