'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const sql=fs.readFileSync(path.join(__dirname,'../migrations/rev34-organizacoes-aprovacao-funcao.sql'),'utf8');
test('funcao de decisao exige identidade da sessao',()=>{
 assert.match(sql,/provia\.auth_usuario_id\(\)/);
 assert.match(sql,/NAO_AUTENTICADO/);
 assert.match(sql,/u\.status='ATIVO'/);
});
test('admin global precisa de vinculo ativo na plataforma',()=>{
 assert.match(sql,/administradores_plataforma/);
 assert.match(sql,/a\.perfil='ADMIN_GLOBAL' AND a\.status='ATIVO'/);
});
test('admin institucional precisa de vinculo ativo com a instituicao da solicitacao',()=>{
 assert.match(sql,/ui\.instituicao_id=v_s\.instituicao_id/);
 assert.match(sql,/ui\.perfil='ADMIN_INSTITUICAO' AND ui\.status='ATIVO' AND i\.status='ATIVA'/);
});
test('decisao e historico na mesma funcao e linha bloqueada',()=>{
 assert.match(sql,/FOR UPDATE/);
 assert.match(sql,/INSERT INTO provia\.solicitacoes_organizacao_historico/);
 assert.match(sql,/ACESSO_OU_TRANSICAO_NEGADA/);
});
test('papel de API recebe apenas execucao de funcao, nao grant em tabela',()=>{
 assert.match(sql,/REVOKE ALL ON FUNCTION/);
 assert.match(sql,/GRANT EXECUTE ON FUNCTION .* TO provia_api/);
 assert.doesNotMatch(sql,/GRANT (INSERT|UPDATE|DELETE) ON/);
});
