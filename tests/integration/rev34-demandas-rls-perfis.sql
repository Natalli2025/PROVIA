-- Executar somente na branch temporaria br-soft-shape-b5roshjq.
-- Complementa os sete cenarios de rev34-demandas-rls.sql.
-- admin instituicao ALFA; expected rows: 2
BEGIN;
WITH a AS (SELECT u.id FROM provia.usuarios u JOIN provia.usuario_instituicoes ui ON ui.usuario_id=u.id JOIN provia.instituicoes i ON i.id=ui.instituicao_id WHERE i.sigla='TST-ALFA' LIMIT 1),
b AS (SELECT u.id FROM provia.usuarios u JOIN provia.usuario_instituicoes ui ON ui.usuario_id=u.id JOIN provia.instituicoes i ON i.id=ui.instituicao_id WHERE i.sigla='TST-BETA' LIMIT 1),
ia AS (SELECT id FROM provia.instituicoes WHERE sigla='TST-ALFA'),
ib AS (SELECT id FROM provia.instituicoes WHERE sigla='TST-BETA')
INSERT INTO provia.demandas (codigo,titulo,descricao,origem,usuario_solicitante_id,instituicao_origem_id,instituicao_responsavel_id)
SELECT 'RLS34TEST-A-own','Teste temporario','Fixture rollback','INSTITUICAO',a.id,ia.id,ia.id FROM a,ia
UNION ALL SELECT 'RLS34TEST-A-other','Teste temporario','Fixture rollback','INSTITUICAO',b.id,ib.id,ia.id FROM b,ia,ib
UNION ALL SELECT 'RLS34TEST-B-own','Teste temporario','Fixture rollback','INSTITUICAO',b.id,ib.id,ib.id FROM b,ib
UNION ALL SELECT 'RLS34TEST-origin-only','Teste temporario','Fixture rollback','INSTITUICAO',a.id,ia.id,ib.id FROM a,ia,ib
UNION ALL SELECT 'RLS34TEST-unassigned','Teste temporario','Fixture rollback','INSTITUICAO',a.id,ia.id,NULL::uuid FROM a,ia;
SELECT set_config('app.usuario_auth_id',(SELECT u.auth_id::text FROM provia.usuarios u JOIN provia.usuario_instituicoes ui ON ui.usuario_id=u.id JOIN provia.instituicoes i ON i.id=ui.instituicao_id WHERE i.sigla='TST-ALFA' LIMIT 1),true) IS NOT NULL AS identity_set;
UPDATE provia.usuario_instituicoes SET perfil='ADMIN_INSTITUICAO' WHERE usuario_id=(SELECT ui.usuario_id FROM provia.usuario_instituicoes ui JOIN provia.instituicoes i ON i.id=ui.instituicao_id WHERE i.sigla='TST-ALFA' LIMIT 1);
SET LOCAL ROLE provia_api;
DO $test$ BEGIN
  IF (SELECT count(*) FROM provia.demandas WHERE codigo LIKE 'RLS34TEST-%') <> 2 THEN
    RAISE EXCEPTION 'RLS assertion failed: admin instituicao ALFA';
  END IF;
END $test$;
ROLLBACK;

-- usuario suspenso; expected rows: 0
BEGIN;
WITH a AS (SELECT u.id FROM provia.usuarios u JOIN provia.usuario_instituicoes ui ON ui.usuario_id=u.id JOIN provia.instituicoes i ON i.id=ui.instituicao_id WHERE i.sigla='TST-ALFA' LIMIT 1),
b AS (SELECT u.id FROM provia.usuarios u JOIN provia.usuario_instituicoes ui ON ui.usuario_id=u.id JOIN provia.instituicoes i ON i.id=ui.instituicao_id WHERE i.sigla='TST-BETA' LIMIT 1),
ia AS (SELECT id FROM provia.instituicoes WHERE sigla='TST-ALFA'),
ib AS (SELECT id FROM provia.instituicoes WHERE sigla='TST-BETA')
INSERT INTO provia.demandas (codigo,titulo,descricao,origem,usuario_solicitante_id,instituicao_origem_id,instituicao_responsavel_id)
SELECT 'RLS34TEST-A-own','Teste temporario','Fixture rollback','INSTITUICAO',a.id,ia.id,ia.id FROM a,ia
UNION ALL SELECT 'RLS34TEST-A-other','Teste temporario','Fixture rollback','INSTITUICAO',b.id,ib.id,ia.id FROM b,ia,ib
UNION ALL SELECT 'RLS34TEST-B-own','Teste temporario','Fixture rollback','INSTITUICAO',b.id,ib.id,ib.id FROM b,ib
UNION ALL SELECT 'RLS34TEST-origin-only','Teste temporario','Fixture rollback','INSTITUICAO',a.id,ia.id,ib.id FROM a,ia,ib
UNION ALL SELECT 'RLS34TEST-unassigned','Teste temporario','Fixture rollback','INSTITUICAO',a.id,ia.id,NULL::uuid FROM a,ia;
SELECT set_config('app.usuario_auth_id',(SELECT u.auth_id::text FROM provia.usuarios u JOIN provia.usuario_instituicoes ui ON ui.usuario_id=u.id JOIN provia.instituicoes i ON i.id=ui.instituicao_id WHERE i.sigla='TST-ALFA' LIMIT 1),true) IS NOT NULL AS identity_set;
UPDATE provia.usuarios SET status='SUSPENSO' WHERE id=(SELECT ui.usuario_id FROM provia.usuario_instituicoes ui JOIN provia.instituicoes i ON i.id=ui.instituicao_id WHERE i.sigla='TST-ALFA' LIMIT 1);
SET LOCAL ROLE provia_api;
DO $test$ BEGIN
  IF (SELECT count(*) FROM provia.demandas WHERE codigo LIKE 'RLS34TEST-%') <> 0 THEN
    RAISE EXCEPTION 'RLS assertion failed: usuario suspenso';
  END IF;
END $test$;
ROLLBACK;

-- instituicao inativa; expected rows: 0
BEGIN;
WITH a AS (SELECT u.id FROM provia.usuarios u JOIN provia.usuario_instituicoes ui ON ui.usuario_id=u.id JOIN provia.instituicoes i ON i.id=ui.instituicao_id WHERE i.sigla='TST-ALFA' LIMIT 1),
b AS (SELECT u.id FROM provia.usuarios u JOIN provia.usuario_instituicoes ui ON ui.usuario_id=u.id JOIN provia.instituicoes i ON i.id=ui.instituicao_id WHERE i.sigla='TST-BETA' LIMIT 1),
ia AS (SELECT id FROM provia.instituicoes WHERE sigla='TST-ALFA'),
ib AS (SELECT id FROM provia.instituicoes WHERE sigla='TST-BETA')
INSERT INTO provia.demandas (codigo,titulo,descricao,origem,usuario_solicitante_id,instituicao_origem_id,instituicao_responsavel_id)
SELECT 'RLS34TEST-A-own','Teste temporario','Fixture rollback','INSTITUICAO',a.id,ia.id,ia.id FROM a,ia
UNION ALL SELECT 'RLS34TEST-A-other','Teste temporario','Fixture rollback','INSTITUICAO',b.id,ib.id,ia.id FROM b,ia,ib
UNION ALL SELECT 'RLS34TEST-B-own','Teste temporario','Fixture rollback','INSTITUICAO',b.id,ib.id,ib.id FROM b,ib
UNION ALL SELECT 'RLS34TEST-origin-only','Teste temporario','Fixture rollback','INSTITUICAO',a.id,ia.id,ib.id FROM a,ia,ib
UNION ALL SELECT 'RLS34TEST-unassigned','Teste temporario','Fixture rollback','INSTITUICAO',a.id,ia.id,NULL::uuid FROM a,ia;
SELECT set_config('app.usuario_auth_id',(SELECT u.auth_id::text FROM provia.usuarios u JOIN provia.usuario_instituicoes ui ON ui.usuario_id=u.id JOIN provia.instituicoes i ON i.id=ui.instituicao_id WHERE i.sigla='TST-ALFA' LIMIT 1),true) IS NOT NULL AS identity_set;
UPDATE provia.instituicoes SET status='INATIVA' WHERE sigla='TST-ALFA';
SET LOCAL ROLE provia_api;
DO $test$ BEGIN
  IF (SELECT count(*) FROM provia.demandas WHERE codigo LIKE 'RLS34TEST-%') <> 0 THEN
    RAISE EXCEPTION 'RLS assertion failed: instituicao inativa';
  END IF;
END $test$;
ROLLBACK;

-- colaborador sem concessao; expected rows: 0
BEGIN;
WITH a AS (SELECT u.id FROM provia.usuarios u JOIN provia.usuario_instituicoes ui ON ui.usuario_id=u.id JOIN provia.instituicoes i ON i.id=ui.instituicao_id WHERE i.sigla='TST-ALFA' LIMIT 1),
b AS (SELECT u.id FROM provia.usuarios u JOIN provia.usuario_instituicoes ui ON ui.usuario_id=u.id JOIN provia.instituicoes i ON i.id=ui.instituicao_id WHERE i.sigla='TST-BETA' LIMIT 1),
ia AS (SELECT id FROM provia.instituicoes WHERE sigla='TST-ALFA'),
ib AS (SELECT id FROM provia.instituicoes WHERE sigla='TST-BETA')
INSERT INTO provia.demandas (codigo,titulo,descricao,origem,usuario_solicitante_id,instituicao_origem_id,instituicao_responsavel_id)
SELECT 'RLS34TEST-A-own','Teste temporario','Fixture rollback','INSTITUICAO',a.id,ia.id,ia.id FROM a,ia
UNION ALL SELECT 'RLS34TEST-A-other','Teste temporario','Fixture rollback','INSTITUICAO',b.id,ib.id,ia.id FROM b,ia,ib
UNION ALL SELECT 'RLS34TEST-B-own','Teste temporario','Fixture rollback','INSTITUICAO',b.id,ib.id,ib.id FROM b,ib
UNION ALL SELECT 'RLS34TEST-origin-only','Teste temporario','Fixture rollback','INSTITUICAO',a.id,ia.id,ib.id FROM a,ia,ib
UNION ALL SELECT 'RLS34TEST-unassigned','Teste temporario','Fixture rollback','INSTITUICAO',a.id,ia.id,NULL::uuid FROM a,ia;
SELECT set_config('app.usuario_auth_id',(SELECT u.auth_id::text FROM provia.usuarios u JOIN provia.usuario_instituicoes ui ON ui.usuario_id=u.id JOIN provia.instituicoes i ON i.id=ui.instituicao_id WHERE i.sigla='TST-ALFA' LIMIT 1),true) IS NOT NULL AS identity_set;
UPDATE provia.usuario_instituicoes SET perfil='COLABORADOR' WHERE usuario_id=(SELECT ui.usuario_id FROM provia.usuario_instituicoes ui JOIN provia.instituicoes i ON i.id=ui.instituicao_id WHERE i.sigla='TST-ALFA' LIMIT 1);
SET LOCAL ROLE provia_api;
DO $test$ BEGIN
  IF (SELECT count(*) FROM provia.demandas WHERE codigo LIKE 'RLS34TEST-%') <> 0 THEN
    RAISE EXCEPTION 'RLS assertion failed: colaborador sem concessao';
  END IF;
END $test$;
ROLLBACK;

-- organizacao externa sem vinculo institucional; expected rows: 0
BEGIN;
WITH a AS (SELECT u.id FROM provia.usuarios u JOIN provia.usuario_instituicoes ui ON ui.usuario_id=u.id JOIN provia.instituicoes i ON i.id=ui.instituicao_id WHERE i.sigla='TST-ALFA' LIMIT 1),
b AS (SELECT u.id FROM provia.usuarios u JOIN provia.usuario_instituicoes ui ON ui.usuario_id=u.id JOIN provia.instituicoes i ON i.id=ui.instituicao_id WHERE i.sigla='TST-BETA' LIMIT 1),
ia AS (SELECT id FROM provia.instituicoes WHERE sigla='TST-ALFA'),
ib AS (SELECT id FROM provia.instituicoes WHERE sigla='TST-BETA')
INSERT INTO provia.demandas (codigo,titulo,descricao,origem,usuario_solicitante_id,instituicao_origem_id,instituicao_responsavel_id)
SELECT 'RLS34TEST-A-own','Teste temporario','Fixture rollback','INSTITUICAO',a.id,ia.id,ia.id FROM a,ia
UNION ALL SELECT 'RLS34TEST-A-other','Teste temporario','Fixture rollback','INSTITUICAO',b.id,ib.id,ia.id FROM b,ia,ib
UNION ALL SELECT 'RLS34TEST-B-own','Teste temporario','Fixture rollback','INSTITUICAO',b.id,ib.id,ib.id FROM b,ib
UNION ALL SELECT 'RLS34TEST-origin-only','Teste temporario','Fixture rollback','INSTITUICAO',a.id,ia.id,ib.id FROM a,ia,ib
UNION ALL SELECT 'RLS34TEST-unassigned','Teste temporario','Fixture rollback','INSTITUICAO',a.id,ia.id,NULL::uuid FROM a,ia;
SELECT set_config('app.usuario_auth_id',(SELECT u.auth_id::text FROM provia.usuarios u JOIN provia.usuario_instituicoes ui ON ui.usuario_id=u.id JOIN provia.instituicoes i ON i.id=ui.instituicao_id WHERE i.sigla='TST-ALFA' LIMIT 1),true) IS NOT NULL AS identity_set;
WITH org AS (INSERT INTO provia.organizacoes_externas(nome,tipo,status) VALUES ('RLS34TEST-ORG','EMPRESA','ATIVA') RETURNING id) INSERT INTO provia.usuario_organizacoes(usuario_id,organizacao_id,papel,status) SELECT (SELECT ui.usuario_id FROM provia.usuario_instituicoes ui JOIN provia.instituicoes i ON i.id=ui.instituicao_id WHERE i.sigla='TST-ALFA' LIMIT 1),id,'REPRESENTANTE','ATIVO' FROM org;
UPDATE provia.usuario_instituicoes SET status='INATIVO' WHERE usuario_id=(SELECT ui.usuario_id FROM provia.usuario_instituicoes ui JOIN provia.instituicoes i ON i.id=ui.instituicao_id WHERE i.sigla='TST-ALFA' LIMIT 1);
SET LOCAL ROLE provia_api;
DO $test$ BEGIN
  IF (SELECT count(*) FROM provia.demandas WHERE codigo LIKE 'RLS34TEST-%') <> 0 THEN
    RAISE EXCEPTION 'RLS assertion failed: organizacao externa sem vinculo institucional';
  END IF;
END $test$;
ROLLBACK;
