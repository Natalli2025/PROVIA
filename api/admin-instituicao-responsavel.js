'use strict';
const { Client } = require('pg');
const { verificarToken } = require('./_auth');
const { validateRev34Environment } = require('../src/server/rev34-environment');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
module.exports=async function handler(req,res){
 res.setHeader('Cache-Control','no-store');res.setHeader('Allow','POST');
 const send=(status,codigo)=>res.status(status).json({ok:false,codigo});
 if(req.method!=='POST')return send(405,'METODO_NAO_PERMITIDO');
 if(!validateRev34Environment().ok||process.env.PROVIA_ADMIN_INSTITUICOES_WRITE_ENABLED!=='true')return send(503,'AMBIENTE_NAO_HOMOLOGADO');
 if(Number(req.headers['content-length']||0)>4096)return send(413,'CORPO_MUITO_GRANDE');
 let authId,body;
 try{authId=await verificarToken(req);}catch(e){return send(e.status===503?503:401,'NAO_AUTENTICADO');}
 try{
  body=typeof req.body==='string'?JSON.parse(req.body):req.body;
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>!['instituicao_id','usuario_id'].includes(k))||!UUID.test(body.instituicao_id)||!UUID.test(body.usuario_id))return send(400,'PARAMETROS_INVALIDOS');
 }catch{return send(400,'PARAMETROS_INVALIDOS');}
 const client=new Client({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:5000,query_timeout:5000});
 let tx=false;
 try{
  await client.connect();await client.query('BEGIN');tx=true;
  await client.query('SET LOCAL ROLE provia_api');
  await client.query("SELECT set_config('app.usuario_auth_id',$1,true)",[authId]);
  const result=await client.query('SELECT provia.rev34_admin_vincular_responsavel($1::uuid,$2::uuid) AS vinculo_id',[body.instituicao_id,body.usuario_id]);
  await client.query('COMMIT');tx=false;
  return res.status(201).json({ok:true,vinculo_id:result.rows[0].vinculo_id,status:'PENDENTE'});
 }catch(e){
  if(tx)await client.query('ROLLBACK').catch(()=>{});
  const codes={'42501':[403,'ACESSO_NEGADO'],'P0002':[404,'RECURSO_NAO_ENCONTRADO'],'22023':[400,'PARAMETROS_INVALIDOS'],'23505':[409,'VINCULO_EXISTENTE']};
  return send(...(codes[e.code]||[503,'OPERACAO_INDISPONIVEL']));
 }finally{await client.end().catch(()=>{});}
};
