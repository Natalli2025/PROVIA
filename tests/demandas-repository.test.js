'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { listarDemandasInstituicao, obterDemandaInstituicao } = require('../src/server/demandas-repository');
const ALFA='11111111-1111-4111-8111-111111111111';
const BETA='22222222-2222-4222-8222-222222222222';
const DEMANDA='33333333-3333-4333-8333-333333333333';
test('lista demandas usando parametros SQL e filtro por instituicao', async () => {
  const calls=[];
  const client={query:async(sql,params)=>{calls.push({sql,params});return {rows:[{id:DEMANDA}]};}};
  const result=await listarDemandasInstituicao(client,ALFA,{limit:10,offset:5});
  assert.equal(result.length,1);
  assert.deepEqual(calls[0].params,[ALFA,10,5]);
  assert.match(calls[0].sql,/instituicao_responsavel_id = \$1/);
});
test('busca nao retorna demanda fora do escopo',async()=>{
  const client={query:async(sql,params)=>{assert.deepEqual(params,[BETA,DEMANDA]);return {rows:[]};}};
  assert.equal(await obterDemandaInstituicao(client,BETA,DEMANDA),null);
});
test('rejeita id nao UUID antes de consultar',async()=>{
  const client={query:()=>{throw Error('Nao deve consultar');}};
  await assert.rejects(()=>listarDemandasInstituicao(client,"' OR TRUE --"),/UUID/);
});
test('rejeita paginacao excessiva',async()=>{
  const client={query:()=>{throw Error('Nao deve consultar');}};
  await assert.rejects(()=>listarDemandasInstituicao(client,ALFA,{limit:1000}),/Paginacao/);
});
