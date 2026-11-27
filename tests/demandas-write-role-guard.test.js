'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createDemandasWriteHandler}=require('../src/server/demandas-write-handler');
const env={PROVIA_ENV:'develop-rev34',PROVIA_NEON_BRANCH_ID:'br-lively-cloud-b53hds9q',NEON_AUTH_BASE_URL:'https://ep-spring-dew-b5fekedu.neonauth.c-7.us-east-2.aws.neon.tech/neondb/auth',DATABASE_URL:'postgresql://provia_backend:p@ep-spring-dew-b5fekedu.c-7.us-east-2.aws.neon.tech/neondb?sslmode=require',PROVIA_DEMANDAS_WRITE_ENABLED:'true'};
const uuid='11111111-1111-4111-8111-111111111111';
const response=()=>({setHeader(){},status(n){this.statusCode=n;return this},json(b){this.body=b;return this}});
test('POST demand rejects privileged DB session before identity context and writes',async()=>{
 const calls=[];
 const client={async connect(){},async end(){},async query(sql,args){calls.push({sql,args});if(sql.includes('AS seguro'))return {rows:[{seguro:false}]};return {rows:[]}}};
 const handler=createDemandasWriteHandler({action:'criar',env,verifyToken:async()=>uuid,createClient:()=>client});
 const req={method:'POST',headers:{'content-type':'application/json'},body:{titulo:'Demanda teste',descricao:'Descricao suficiente para validar',origem:'INSTITUICAO',instituicao_responsavel_id:uuid,instituicao_origem_id:uuid}};
 const res=response();await handler(req,res);
 assert.equal(res.statusCode,503);
 assert.ok(calls.some(x=>x.sql==='ROLLBACK'));
 assert.ok(!calls.some(x=>x.sql.includes('set_config')));
 assert.ok(!calls.some(x=>x.sql.includes('rev34_criar_demanda')));
});
test('POST demand permits least-privilege role and calls parameterized SQL',async()=>{
 const calls=[];
 const client={async connect(){},async end(){},async query(sql,args){calls.push({sql,args});if(sql.includes('AS seguro'))return {rows:[{seguro:true}]};if(sql.includes('rev34_criar_demanda'))return {rows:[{id:uuid}]};return {rows:[]}}};
 const handler=createDemandasWriteHandler({action:'criar',env,verifyToken:async()=>uuid,createClient:()=>client});
 const req={method:'POST',headers:{'content-type':'application/json'},body:{titulo:'Demanda teste',descricao:'Descricao suficiente para validar',origem:'INSTITUICAO',instituicao_responsavel_id:uuid,instituicao_origem_id:uuid}};
 const res=response();await handler(req,res);
 assert.equal(res.statusCode,201);assert.equal(res.body.demanda_id,uuid);
 assert.ok(calls.some(x=>x.sql.includes('rev34_criar_demanda')&&x.args.length===7));
});
