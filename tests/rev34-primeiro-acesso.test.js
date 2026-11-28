'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createHandler}=require('../src/server/primeiro-acesso-handler');
const {HOMOLOG_BRANCH_ID}=require('../src/server/rev34-environment');
const {ROLE_GUARD_SQL}=require('../src/server/db-role-guard');
const id='12345678-1234-4234-8234-123456789abc';
function fixture(name='usuario',options={}){
 const calls=[];let status,body;
 const env={PROVIA_CADASTRO_WRITE_ENABLED:'true',PROVIA_CADASTRO_READ_ENABLED:'true',PROVIA_VINCULOS_APPROVAL_ENABLED:'true',...options.env};
 const client={async connect(){calls.push('connect');},async end(){calls.push('end');},async query(sql,args){
 calls.push([sql,args]);
 if(sql===ROLE_GUARD_SQL)return {rows:[{seguro:options.safe!==false}]};
 if(sql.includes('provia.rev34_')){if(options.error)throw Object.assign(new Error('secret'),{code:options.error});return {rows:[{id}]};}
 return {rows:[]};
 }};
 const handler=createHandler(name,{env,validateEnvironment:()=>options.environment||{ok:true,branchId:HOMOLOG_BRANCH_ID},verifyToken:async()=>{if(options.authError)throw {status:options.authError};return options.authId??id;},createClient:()=>client});
 const req={method:'POST',headers:{'content-type':'application/json'},body:{},...options.req};
 const res={setHeader(){},status(n){status=n;return this;},json(v){body=v;return this;}};
 return {calls,async run(){await handler(req,res);return {status,body};}};
}
for(const [name,options,expected] of [
 ['disabled',{env:{PROVIA_CADASTRO_WRITE_ENABLED:'false'}},503],
 ['wrong branch',{environment:{ok:true,branchId:'other'}},503],
 ['invalid environment',{environment:{ok:false}},503],
 ['anonymous',{authError:401},401],
 ['auth unavailable',{authError:503},503],
 ['invalid identity',{authId:'bad'},401],
 ['wrong method',{req:{method:'GET'}},405],
 ['wrong content type',{req:{headers:{'content-type':'text/plain'}}},415],
 ['injected privilege',{req:{body:{admin_global:true}}},400],
 ['array body',{req:{body:[]}},400]
]){
 test(name,async()=>{const f=fixture('usuario',options);assert.equal((await f.run()).status,expected);assert.deepEqual(f.calls,[]);});
}
test('registration uses restricted role and authenticated identity',async()=>{
 const f=fixture();assert.equal((await f.run()).status,200);
 assert.deepEqual(f.calls,['connect',['BEGIN',undefined],['SET LOCAL ROLE provia_api',undefined],[ROLE_GUARD_SQL,undefined],["SELECT set_config('app.usuario_auth_id',$1,true)",[id]],['SELECT provia.rev34_registrar_usuario() AS id',[]],['COMMIT',undefined],'end']);
});
test('unsafe role rolls back before identity',async()=>{
 const f=fixture('usuario',{safe:false});assert.equal((await f.run()).status,503);
 assert.ok(f.calls.some(c=>c[0]==='ROLLBACK'));assert.ok(!f.calls.some(c=>Array.isArray(c)&&c[0].includes('set_config')));
});
for(const [code,status] of [['42501',403],['23505',409],['40001',409],['XX000',503]]){
 test('sanitized database error '+code,async()=>{const f=fixture('usuario',{error:code});const r=await f.run();assert.equal(r.status,status);assert.ok(!JSON.stringify(r).includes('secret'));assert.ok(f.calls.some(c=>c[0]==='ROLLBACK'));});
}
test('privileged profile rejected before database',async()=>{
 const f=fixture('solicitar',{req:{body:{instituicao_id:id,perfil:'ADMIN_INSTITUICAO'}}});assert.equal((await f.run()).status,400);assert.deepEqual(f.calls,[]);
});
test('approval requires justification',async()=>{
 const f=fixture('decidir',{req:{body:{vinculo_id:id,decisao:'APROVADO',justificativa:' '}}});assert.equal((await f.run()).status,400);assert.deepEqual(f.calls,[]);
});
test('read uses read-only transaction',async()=>{
 const f=fixture('meus',{req:{method:'GET',query:{}}});assert.equal((await f.run()).status,200);assert.ok(f.calls.some(c=>c[0]==='BEGIN READ ONLY'));
});
