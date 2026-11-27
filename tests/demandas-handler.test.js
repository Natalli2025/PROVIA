'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createDemandasHandler, parseQuery } = require('../src/server/demandas-handler');
const institution = '11111111-1111-4111-8111-111111111111';
const user = '22222222-2222-4222-8222-222222222222';
const demand = '33333333-3333-4333-8333-333333333333';
const env = { PROVIA_ENV: 'develop-rev34', PROVIA_NEON_BRANCH_ID: 'br-lively-cloud-b53hds9q',
  NEON_AUTH_BASE_URL: 'https://ep-spring-dew-b5fekedu.neonauth.c-7.us-east-2.aws.neon.tech/neondb/auth',
  DATABASE_URL: 'postgresql://provia_backend:p@ep-spring-dew-b5fekedu.c-7.us-east-2.aws.neon.tech/neondb?sslmode=require',
  PROVIA_DEMANDAS_READ_ENABLED: 'true' };
const response = () => ({ headers: {}, setHeader(k,v) { this.headers[k]=v; }, status(s) { this.statusCode=s; return this; }, json(b) { this.body=b; return this; } });
function setup(options={}) {
  const calls=[];
  const client={ async connect(){calls.push('connect');}, async end(){calls.push('end');}, async query(sql,args){
    calls.push({sql,args});
    if(sql.includes('AS seguro')) return {rows:[{seguro: options.unsafeRole !== true}]};
    if(sql.includes('AS permitido')) return {rows:[{permitido: options.allowed !== false}]};
    if(sql.includes('FROM provia.demandas')) { if(options.fail) throw Error('private SQL details'); return {rows:options.rows||[]}; }
    return {rows:[]};
  }};
  const handler=createDemandasHandler({ env:{...env,...options.env}, verifyToken: async()=>{calls.push('verify'); if(options.authError) throw Object.assign(Error('secret'),{status:401});return user;}, createClient:()=>client });
  return {handler,calls};
}
const request=(query={instituicao_id:institution},method='GET')=>({method,query,headers:{}});
test('GET verifies identity, scope and read-only transaction before parameterized demand query',async()=>{
  const {handler,calls}=setup({rows:[{id:demand}]}); const res=response(); await handler(request(),res);
  assert.equal(res.statusCode,200); assert.equal(res.body.demandas.length,1); assert.equal(res.headers['Cache-Control'],'no-store');
  assert.deepEqual(calls.slice(0,4),['verify','connect',{sql:'BEGIN READ ONLY',args:undefined},{sql:'SET LOCAL ROLE provia_api',args:undefined}]);
  assert.deepEqual(calls.find(x=>x.sql?.includes('set_config')).args,[user]);
  assert.ok(calls.some(x=>x.sql?.includes('AS seguro')));
  assert.deepEqual(calls.find(x=>x.sql?.includes('FROM provia.demandas')).args,[institution,25,0]);
  assert.equal(calls.at(-1),'end');
});
test('writes, disabled environment, invalid token and query cannot touch DB',async()=>{
  for(const [options,req,status] of [ [{},request({},'POST'),405], [{env:{PROVIA_DEMANDAS_READ_ENABLED:'false'}},request(),503],
    [{env:{VERCEL_ENV:'production'}},request(),503], [{authError:true},request(),401], [{},request({instituicao_id:institution,limit:'101'}),400] ]) {
    const {handler,calls}=setup(options); const res=response(); await handler(req,res); assert.equal(res.statusCode,status); assert.ok(!calls.includes('connect'));
  }
});
test('cross-tenant request rolls back and never queries demands',async()=>{
  const {handler,calls}=setup({allowed:false}); const res=response();await handler(request(),res);
  assert.equal(res.statusCode,403);assert.ok(calls.some(x=>x.sql==='ROLLBACK'));assert.ok(!calls.some(x=>x.sql?.includes('FROM provia.demandas')));
});
test('hidden demand returns 404; SQL failure is rolled back without disclosing internals',async()=>{
  for(const [options,status] of [[{},404],[{fail:true},503]]){
    const {handler,calls}=setup(options);const res=response();await handler(request({instituicao_id:institution,demanda_id:demand}),res);
    assert.equal(res.statusCode,status);assert.ok(!JSON.stringify(res.body).includes('private'));
    if(options.fail)assert.ok(calls.some(x=>x.sql==='ROLLBACK'));
    assert.equal(calls.at(-1),'end');
  }
});
test('query rejects arrays, duplicate keys, unexpected fields, invalid UUID and negative pagination',()=>{
  for(const query of [{instituicao_id:[institution]}, {instituicao_id:institution,offset:'-1'}, {instituicao_id:institution,role:'ADMIN_GLOBAL'}, {instituicao_id:'invalid'}])assert.throws(()=>parseQuery({query}));
  assert.throws(()=>parseQuery({url:'/?instituicao_id='+institution+'&instituicao_id='+institution}));
});

test('privileged DB session fails closed before identity context or demand reads',async()=>{
 const {handler,calls}=setup({unsafeRole:true});const res=response();await handler(request(),res);
 assert.equal(res.statusCode,503);
 assert.ok(calls.some(x=>x.sql==='ROLLBACK'));
 assert.ok(!calls.some(x=>x.sql?.includes('set_config')));
 assert.ok(!calls.some(x=>x.sql?.includes('FROM provia.demandas')));
});
