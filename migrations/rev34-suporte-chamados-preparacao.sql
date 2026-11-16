-- PROVIA REV.34 - Central de Atendimento
-- MIGRACAO PREPARADA, NAO EXECUTAR EM PRODUCAO OU REV.33
-- Aplicar somente apos revisao e homologacao na branch Neon br-lively-cloud-b53hds9q.
BEGIN;
CREATE TABLE IF NOT EXISTS provia.suporte_chamados (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 protocolo bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
 instituicao_id uuid NOT NULL REFERENCES provia.instituicoes(id),
 solicitante_auth_id uuid NOT NULL,
 assunto varchar(180) NOT NULL CHECK (char_length(trim(assunto)) >= 5),
 descricao text NOT NULL CHECK (char_length(trim(descricao)) BETWEEN 10 AND 10000),
 categoria varchar(30) NOT NULL DEFAULT 'SUPORTE' CHECK (categoria IN ('SUPORTE','ERRO','DUVIDA','MELHORIA','ACESSO')),
 prioridade varchar(15) NOT NULL DEFAULT 'NORMAL' CHECK (prioridade IN ('BAIXA','NORMAL','ALTA','CRITICA')),
 status varchar(24) NOT NULL DEFAULT 'ABERTO' CHECK (status IN ('ABERTO','EM_ANALISE','EM_ATENDIMENTO','AGUARDANDO_CLIENTE','RESOLVIDO','ENCERRADO')),
 responsavel_auth_id uuid,
 criado_em timestamptz NOT NULL DEFAULT now(),
 atualizado_em timestamptz NOT NULL DEFAULT now(),
 resolvido_em timestamptz,
 encerrado_em timestamptz
);
CREATE INDEX IF NOT EXISTS suporte_chamados_instituicao_status_idx ON provia.suporte_chamados(instituicao_id,status,criado_em DESC);
CREATE TABLE IF NOT EXISTS provia.suporte_mensagens (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 chamado_id uuid NOT NULL REFERENCES provia.suporte_chamados(id),
 autor_auth_id uuid NOT NULL,
 mensagem text NOT NULL CHECK (char_length(trim(mensagem)) BETWEEN 1 AND 10000),
 visibilidade varchar(12) NOT NULL DEFAULT 'CLIENTE' CHECK (visibilidade IN ('CLIENTE','INTERNA')),
 criado_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS suporte_mensagens_chamado_idx ON provia.suporte_mensagens(chamado_id,criado_em);
CREATE TABLE IF NOT EXISTS provia.suporte_historico (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 chamado_id uuid NOT NULL REFERENCES provia.suporte_chamados(id),
 autor_auth_id uuid NOT NULL,
 status_anterior varchar(24),
 status_novo varchar(24) NOT NULL,
 justificativa text,
 criado_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS suporte_historico_chamado_idx ON provia.suporte_historico(chamado_id,criado_em);
CREATE TABLE IF NOT EXISTS provia.suporte_anexos (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 chamado_id uuid NOT NULL REFERENCES provia.suporte_chamados(id),
 mensagem_id uuid REFERENCES provia.suporte_mensagens(id),
 enviado_por_auth_id uuid NOT NULL,
 storage_key text NOT NULL UNIQUE,
 nome_original varchar(255) NOT NULL,
 mime_type varchar(120) NOT NULL,
 tamanho_bytes bigint NOT NULL CHECK (tamanho_bytes > 0 AND tamanho_bytes <= 20971520),
 criado_em timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE provia.suporte_chamados ENABLE ROW LEVEL SECURITY;
ALTER TABLE provia.suporte_mensagens ENABLE ROW LEVEL SECURITY;
ALTER TABLE provia.suporte_historico ENABLE ROW LEVEL SECURITY;
ALTER TABLE provia.suporte_anexos ENABLE ROW LEVEL SECURITY;
-- Fail closed: nenhuma politica nem GRANT concedidos nesta etapa.
-- Proxima migracao deve adicionar funcoes SECURITY DEFINER revisadas,
-- politicas por instituicao, GRANTs minimos e testes Alfa/Beta/sem vinculo.
COMMIT;
