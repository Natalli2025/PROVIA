'use strict';
// Execute ONLY on disposable Neon branch br-curly-queen-b5uoz7l8.
// DATABASE_URL must be direct Neon endpoint; never commit credentials.
const { Client } = require('pg');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const BRANCH='br-curly-queen-b5uoz7l8';
const AUTH='ec8f949c-5584-4c54-8909-92b222bd262f';
const USER='4faa58c9-2e84-44ab-b7c5-e6562405c88c';
const INST='5e5d826d-18df-4a16-a443-c2f4c81eba75';
const url=process.env.DATABASE_URL;
if (!url || process.env.PROVIA_TEST_NEON_BRANCH_ID!==BRANCH ||
    process.env.PROVIA_TEST_ALLOW_WRITE!=='YES_TEMP_ONLY')
 throw Error('Branch temporaria e autorizacao explicita obrigatorias');
const parsed=new URL(url);
if (!parsed.hostname.endsWith('.neon.tech') || parsed.hostname.includes('-pooler.') ||
    !['require','verify-full'].includes(parsed.searchParams.get('sslmode')))
 throw Error('Exige conexao direta Neon com TLS');
// Pin the endpoint to the explicitly authorized branch, never to production.
const EXPECTED_ENDPOINT=process.env.PROVIA_TEST_EXPECTED_ENDPOINT;
if (!EXPECTED_ENDPOINT || !/^[a-z0-9-]+$/.test(EXPECTED_ENDPOINT) ||
    ![EXPECTED_ENDPOINT+'.c-7.us-east-2.aws.neon.tech',EXPECTED_ENDPOINT+'-pooler.c-7.us-east-2.aws.neon.tech'].includes(parsed.hostname) ||
    parsed.pathname!=='/neondb')
 throw Error('Endpoint Neon da branch isolada nao confirmado');
const make=()=>new Client({connectionString:url,connectionTimeoutMillis:10000,
  query_timeout:20000,statement_timeout:20000});
const admin=make(),a=make(),b=make(),check=make();
let id=null,linkId=null;
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function start(c) {
 await c.query('BEGIN');
 await c.query('SET LOCAL ROLE provia_api');
 await c.query("SELECT set_config('app.usuario_auth_id',$1,true)",[AUTH]);
}
async function safeRollback(c){try{await c.query('ROLLBACK')}catch{}}
async function safeEnd(c){try{await c.end()}catch{}}
async function main(){
 await Promise.all([admin.connect(),a.connect(),b.connect(),check.connect()]);
 const exists=await admin.query(
  "SELECT 1 FROM provia.usuario_instituicoes WHERE usuario_id=$1 AND instituicao_id=$2 AND perfil='COORDENADOR' AND status='ATIVO'",[USER,INST]);
 assert.equal(exists.rowCount,0,'Fixture exige usuario sem vinculo COORDENADOR existente');
 const link=await admin.query(
  "INSERT INTO provia.usuario_instituicoes(usuario_id,instituicao_id,perfil,status) VALUES ($1,$2,'COORDENADOR','ATIVO') RETURNING id",[USER,INST]);
 linkId=link.rows[0].id;
 await admin.query('BEGIN');
 await admin.query("SELECT set_config('app.usuario_auth_id',$1,true)",[AUTH]);
 const created=await admin.query(
  "SELECT provia.rev34_criar_demanda($1,$2,'INSTITUICAO',$3,$3) AS id",
  ['TESTE-REV34-'+randomUUID(),'Teste persistencia de duas conexoes PostgreSQL',INST]);
 id=created.rows[0].id;
 await admin.query('COMMIT');
 const pidA=(await a.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
 const pidB=(await b.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
 assert.notEqual(pidA,pidB,'Conexoes precisam de PIDs distintos');
 await start(a);await start(b);
 await a.query("SELECT provia.rev34_transicionar_demanda($1,'RECEBIDA','EM_TRIAGEM',NULL)",[id]);
 let settled=false;
 const pending=b.query("SELECT provia.rev34_transicionar_demanda($1,'RECEBIDA','EM_TRIAGEM',NULL)",[id])
  .then(()=>({ok:true}),error=>({ok:false,error})).finally(()=>{settled=true});
 await pause(750);
 assert.equal(settled,false,'Conexao B nao aguardou o COMMIT de A');
 const blocked=await check.query('SELECT pg_blocking_pids($1) AS blockers',[pidB]);
 assert.ok(blocked.rows[0].blockers.includes(pidA),'B nao esta bloqueada por A');
 await a.query('COMMIT');
 const second=await pending;
 assert.equal(second.ok,false,'Conexao B nao pode realizar segunda transicao');
 assert.equal(second.error.code,'40001','Esperado conflito SQLSTATE 40001');
 await safeRollback(b);
 const state=await check.query(
  "SELECT d.status,count(h.id)::int AS historicos,count(h.id) FILTER (WHERE h.data_fim IS NULL)::int AS abertos FROM provia.demandas d JOIN provia.demanda_historico h ON h.demanda_id=d.id WHERE d.id=$1 GROUP BY d.status",[id]);
 assert.equal(state.rowCount,1,'Demanda nao persistiu entre conexoes');
 assert.deepEqual(state.rows[0],{status:'EM_TRIAGEM',historicos:2,abertos:1});
 console.log(JSON.stringify({resultado:'PASSOU',branch:BRANCH,pidA,pidB,demanda:id,estado:state.rows[0]}));
}
(async()=>{
 let failure;
 try{await main()}catch(e){failure=e;console.error('FALHOU:',e.message)}
 finally{
  await Promise.all([safeRollback(a),safeRollback(b),safeRollback(admin)]);
  if(id){
   try{
    await admin.query('DELETE FROM provia.demanda_historico WHERE demanda_id=$1',[id]);
    await admin.query('DELETE FROM provia.demandas WHERE id=$1',[id]);
   }catch(e){console.error('Limpeza da demanda falhou:',e.message);failure ||=e}
  }
  if(linkId){
   try{await admin.query('DELETE FROM provia.usuario_instituicoes WHERE id=$1',[linkId])}
   catch(e){console.error('Limpeza do vinculo falhou:',e.message);failure ||=e}
  }
  await Promise.all([safeEnd(a),safeEnd(b),safeEnd(check),safeEnd(admin)]);
 }
 if(failure)process.exitCode=1;
})();
