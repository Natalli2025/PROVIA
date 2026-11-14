'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createApprovalHandler } = require('../src/server/aprovacao-organizacoes-handler');
const id='11111111-1111-4111-8111-111111111111';
const env={ VERCEL_ENV:'preview',PROVIA_ENV:'develop-rev34',PROVIA_NEON_BRANCH_ID:'br-lively-cloud-b53hds9q',DATABASE_URL:'postgresql://provia_backend:secret@ep-spring-dew-b5fekedu.c-7.us-east-2.aws.neon.tech/neondb?sslmode=require',NEON_AUTH_BASE_URL:'https://ep-spring-dew-b5fekedu.neonauth.c-7.us-east-2.aws.neon.tech/neondb/auth',PROVIA_ORGANIZACOES_APROVACAO_ENABLED:'true' };
function mock(overrides={}) {
 const queries=[]; let ended=false;
 const client={connect:async()=>{},query:async(sql,args)=>{queries.push({sql,args});if(overrides.fail && sql.includes('rev34_decidir'))throw Object.assign(new Error('denied'),{code:overrides.fail});return {rows:sql.includes('rev34_decidir')?[{solicitacao_id:id,novo_status:'PENDENTE_INSTITUICAO'}]:[]};},end:async()=>{ended=true}};
 const handler=createApprovalHandler({env:{...env,...overrides.env},verifyToken:async()=>{if(overrides.authError)throw Object.assign(new Error('bad'),{status:overrides.authError});return id;},createClient:()=>client});
 const res={headers:{},setHeader(k,v){this.headers[k]=v;return this},status(s){this.statusCode=s;return this},json(v){this.body=v;return this}};
 const req={method:overrides.method||'POST',headers:{},body:{solicitacao_id:id,acao:'APROVAR_GLOBAL',...overrides.body}};
 return {handler,req,res,queries,ended:()=>ended};
}
test('fails closed without feature flag',async()=>{const m=mock({env:{PROVIA_ORGANIZACOES_APROVACAO_ENABLED:'false'}});await m.handler(m.req,m.res);assert.equal(m.res.statusCode,503);assert.equal(m.queries.length,0)});
test('rejects other methods',async()=>{const m=mock({method:'GET'});await m.handler(m.req,m.res);assert.equal(m.res.statusCode,405)});
test('rejects missing token',async()=>{const m=mock({authError:401});await m.handler(m.req,m.res);assert.equal(m.res.statusCode,401);assert.equal(m.queries.length,0)});
test('rejects invalid request and mandatory rejection reason',async()=>{for(const body of [{acao:'REJEITAR_GLOBAL'},{solicitacao_id:'bad'},{auth_user_id:id},{justificativa:12}]){const m=mock({body});await m.handler(m.req,m.res);assert.equal(m.res.statusCode,400);assert.equal(m.queries.length,0)}});
test('uses verified identity, local restricted role and SQL function',async()=>{const m=mock();await m.handler(m.req,m.res);assert.equal(m.res.statusCode,200);assert.deepEqual(m.queries.map(q=>q.sql),['BEGIN','SET LOCAL ROLE provia_api',"SELECT set_config('app.usuario_auth_id', $1, true)",'SELECT solicitacao_id, novo_status FROM provia.rev34_decidir_solicitacao_externa($1::uuid,$2::text,$3::text)','COMMIT']);assert.deepEqual(m.queries[2].args,[id]);assert.equal(m.ended(),true)});
test('rolls back and maps SQL authorization errors',async()=>{const m=mock({fail:'42501'});await m.handler(m.req,m.res);assert.equal(m.res.statusCode,403);assert.equal(m.queries.at(-1).sql,'ROLLBACK');assert.equal(m.ended(),true)});
test('returns no internal database error on unexpected failure',async()=>{const m=mock({fail:'XX000'});await m.handler(m.req,m.res);assert.equal(m.res.statusCode,503);assert.deepEqual(m.res.body,{ok:false,codigo:'APROVACAO_INDISPONIVEL'})});
