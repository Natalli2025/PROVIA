-- Executar somente na branch temporaria br-soft-shape-b5roshjq, apos a migration.
-- As fixtures e mudancas de perfil sao revertidas por ROLLBACK em cada caso.
-- professor ALFA; expected rows: 1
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

SET LOCAL ROLE provia_api;
DO $test$ BEGIN
  IF (SELECT count(*) FROM provia.demandas WHERE codigo LIKE 'RLS34TEST-%') <> 1 THEN
    RAISE EXCEPTION 'RLS assertion failed: professor ALFA';
  END IF;
END $test$;
ROLLBACK;

-- professor BETA; expected rows: 1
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
SELECT set_config('app.usuario_auth_id',(SELECT u.auth_id::text FROM provia.usuarios u JOIN provia.usuario_instituicoes ui ON ui.usuario_id=u.id JOIN provia.instituicoes i ON i.id=ui.instituicao_id WHERE i.sigla='TST-BETA' LIMIT 1),true) IS NOT NULL AS identity_set;

SET LOCAL ROLE provia_api;
DO $test$ BEGIN
  IF (SELECT count(*) FROM provia.demandas WHERE codigo LIKE 'RLS34TEST-%') <> 1 THEN
    RAISE EXCEPTION 'RLS assertion failed: professor BETA';
  END IF;
END $test$;
ROLLBACK;

-- coordenador ALFA; expected rows: 2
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
UPDATE provia.usuario_instituicoes SET perfil='COORDENADOR' WHERE usuario_id=(SELECT ui.usuario_id FROM provia.usuario_instituicoes ui JOIN provia.instituicoes i ON i.id=ui.instituicao_id WHERE i.sigla='TST-ALFA' LIMIT 1);
SET LOCAL ROLE provia_api;
DO $test$ BEGIN
  IF (SELECT count(*) FROM provia.demandas WHERE codigo LIKE 'RLS34TEST-%') <> 2 THEN
    RAISE EXCEPTION 'RLS assertion failed: coordenador ALFA';
  END IF;
END $test$;
ROLLBACK;

-- aluno ALFA; expected rows: 1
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
UPDATE provia.usuario_instituicoes SET perfil='ALUNO' WHERE usuario_id=(SELECT ui.usuario_id FROM provia.usuario_instituicoes ui JOIN provia.instituicoes i ON i.id=ui.instituicao_id WHERE i.sigla='TST-ALFA' LIMIT 1);
SET LOCAL ROLE provia_api;
DO $test$ BEGIN
  IF (SELECT count(*) FROM provia.demandas WHERE codigo LIKE 'RLS34TEST-%') <> 1 THEN
    RAISE EXCEPTION 'RLS assertion failed: aluno ALFA';
  END IF;
END $test$;
ROLLBACK;

-- vinculo inativo; expected rows: 0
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
UPDATE provia.usuario_instituicoes SET status='INATIVO' WHERE usuario_id=(SELECT ui.usuario_id FROM provia.usuario_instituicoes ui JOIN provia.instituicoes i ON i.id=ui.instituicao_id WHERE i.sigla='TST-ALFA' LIMIT 1);
SET LOCAL ROLE provia_api;
DO $test$ BEGIN
  IF (SELECT count(*) FROM provia.demandas WHERE codigo LIKE 'RLS34TEST-%') <> 0 THEN
    RAISE EXCEPTION 'RLS assertion failed: vinculo inativo';
  END IF;
END $test$;
ROLLBACK;

-- sem identidade; expected rows: 0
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
SELECT set_config('app.usuario_auth_id','',true) = '' AS identity_cleared;

SET LOCAL ROLE provia_api;
DO $test$ BEGIN
  IF (SELECT count(*) FROM provia.demandas WHERE codigo LIKE 'RLS34TEST-%') <> 0 THEN
    RAISE EXCEPTION 'RLS assertion failed: sem identidade';
  END IF;
END $test$;
ROLLBACK;

-- admin global; expected rows: 5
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
SELECT set_config('app.usuario_auth_id',(SELECT u.auth_id::text FROM provia.usuarios u JOIN provia.administradores_plataforma a ON a.usuario_id=u.id WHERE a.status='ATIVO' LIMIT 1),true) IS NOT NULL AS identity_set;

SET LOCAL ROLE provia_api;
DO $test$ BEGIN
  IF (SELECT count(*) FROM provia.demandas WHERE codigo LIKE 'RLS34TEST-%') <> 5 THEN
    RAISE EXCEPTION 'RLS assertion failed: admin global';
  END IF;
END $test$;
ROLLBACK;
