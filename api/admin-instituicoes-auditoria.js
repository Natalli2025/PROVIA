'use strict';
const { Client } = require('pg');
const { verificarToken } = require('./_auth');
const { validateRev34Environment } = require('../src/server/rev34-environment');
module.exports=async function handler(req,res){
 res.setHeader('Cache-Control','no-store');res.setHeader('Allow','GET');
 const send=(status,codigo)=>res.status(status).json({ok:false,codigo});
 if(req.method!=='GET')return send(405,'METODO_NAO_PERMITIDO');
 if(!validateRev34Environment().ok || process.env.PROVIA_ADMIN_INSTITUICOES_WRITE_ENABLED!=='true')return send(503,'AMBIENTE_NAO_HOMOLOGADO');
 let authId;
 try{authId=await verificarToken(req);}catch(e){return send(e.status===503?503:401,'NAO_AUTENTICADO');}
 const client=new Client({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:5000,query_timeout:5000});
 let tx=false;
 try{
  await client.connect();await client.query('BEGIN');tx=true;
  await client.query('SET LOCAL ROLE provia_api');
  await client.query("SELECT set_config('app.usuario_auth_id',$1,true)",[authId]);
  const result=await client.query('SELECT * FROM provia.rev34_admin_consultar_auditoria_instituicoes($1::integer)',[50]);
  await client.query('COMMIT');tx=false;
  return res.status(200).json({ok:true,eventos:result.rows});
 }catch(e){
  if(tx)await client.query('ROLLBACK').catch(()=>{});
  return send(e.code==='42501'?403:503,e.code==='42501'?'ACESSO_NEGADO':'CONSULTA_INDISPONIVEL');
 }finally{await client.end().catch(()=>{});}
};
