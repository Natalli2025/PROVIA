'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { parseExternalQuery, getActiveExternalMembership, listOwnExternalDemands } = require('../src/server/organizacoes-externas');
const org = '11111111-1111-4111-8111-111111111111';
const user = '22222222-2222-4222-8222-222222222222';
const demand = '33333333-3333-4333-8333-333333333333';
test('rejeita escopo externo ausente ou malformado', () => {
  assert.throws(() => parseExternalQuery({}));
  assert.throws(() => parseExternalQuery({ organizacao_id: 'invalido' }));
  assert.throws(() => parseExternalQuery({ organizacao_id: org, usuario_id: user }));
});
test('valida paginacao e identificador de demanda', () => {
  assert.deepEqual(parseExternalQuery({ organizacao_id: org, limit:'25', offset:'0' }), {organizationId:org,demandId:undefined,limit:25,offset:0});
  assert.throws(() => parseExternalQuery({ organizacao_id:org,limit:'101' }));
  assert.throws(() => parseExternalQuery({ organizacao_id:org,offset:'-1' }));
  assert.throws(() => parseExternalQuery({ organizacao_id:org,demanda_id:'x' }));
});
test('consulta vinculo ativo somente com identidade autenticada', async () => {
  let params,sql;
  const client={query:async(q,p)=>{sql=q;params=p;return {rows:[{organizacao_id:org,usuario_id:user,papel:'REPRESENTANTE'}]};}};
  const member=await getActiveExternalMembership(client,user,org);
  assert.equal(member.usuario_id,user);
  assert.deepEqual(params,[user,org]);
  assert.match(sql,/uo.status = 'ATIVO'/);
  assert.match(sql,/o.status = 'ATIVA'/);
  assert.match(sql,/u.status = 'ATIVO'/);
});
test('nega organizacao divergente antes de consultar demandas', async () => {
  let calls=0;
  await assert.rejects(listOwnExternalDemands({query:async()=>{calls++;}}, {organizacao_id:org,usuario_id:user},{organizationId:user,limit:25,offset:0}));
  assert.equal(calls,0);
});
test('lista apenas demandas da organizacao e do proprio solicitante', async () => {
  let sql,params;
  const client={query:async(q,p)=>{sql=q;params=p;return {rows:[]};}};
  const result=await listOwnExternalDemands(client,{organizacao_id:org,usuario_id:user},{organizationId:org,limit:25,offset:0});
  assert.deepEqual(result,[]);
  assert.deepEqual(params,[org,user,25,0]);
  assert.match(sql,/organizacao_origem_id = \$1::uuid/);
  assert.match(sql,/usuario_solicitante_id = \$2::uuid/);
});
test('detalhe usa parametros SQL sem interpolar ids', async () => {
  let params;
  const client={query:async(_,p)=>{params=p;return {rows:[]};}};
  const result=await listOwnExternalDemands(client,{organizacao_id:org,usuario_id:user},{organizationId:org,demandId:demand,limit:25,offset:0});
  assert.equal(result,null);
  assert.deepEqual(params,[org,user,demand]);
});
