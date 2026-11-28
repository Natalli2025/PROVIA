'use strict';
const { Client } = require('pg');
const { assertLeastPrivilegeSession } = require('./db-role-guard');
const { validateRev34Environment,HOMOLOG_BRANCH_ID } = require('./rev34-environment');
const { verificarToken } = require('../../api/_auth');
const uuid = v => typeof v==='string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const routes = Object.freeze({
 usuario:{method:'POST',flag:'PROVIA_CADASTRO_WRITE_ENABLED',sql:'SELECT provia.rev34_registrar_usuario() AS id',keys:[],args:()=>[]},
 instituicoes:{method:'GET',flag:'PROVIA_CADASTRO_READ_ENABLED',sql:'SELECT * FROM provia.rev34_listar_instituicoes_cadastro()',keys:[],args:()=>[]},
 solicitar:{method:'POST',flag:'PROVIA_CADASTRO_WRITE_ENABLED',sql:'SELECT provia.rev34_solicitar_vinculo($1,$2) AS id',keys:['instituicao_id','perfil'],args:b=>uuid(b.instituicao_id)&&['ALUNO','PROFESSOR','COORDENADOR'].includes(b.perfil)?[b.instituicao_id,b.perfil]:null},
 meus:{method:'GET',flag:'PROVIA_CADASTRO_READ_ENABLED',sql:'SELECT * FROM provia.rev34_meus_vinculos()',keys:[],args:()=>[]},
 pendentes:{method:'GET',flag:'PROVIA_VINCULOS_APPROVAL_ENABLED',sql:'SELECT * FROM provia.rev34_listar_vinculos_pendentes($1)',keys:['instituicao_id'],args:b=>uuid(b.instituicao_id)?[b.instituicao_id]:null},
 decidir:{method:'POST',flag:'PROVIA_VINCULOS_APPROVAL_ENABLED',sql:'SELECT provia.rev34_decidir_vinculo($1,$2,$3) AS id',keys:['vinculo_id','decisao','justificativa'],args:b=>uuid(b.vinculo_id)&&['APROVADO','REJEITADO'].includes(b.decisao)&&typeof b.justificativa==='string'&&b.justificativa.trim().length>=1&&b.justificativa.trim().length<=2000?[b.vinculo_id,b.decisao,b.justificativa.trim()]:null}
});
function createHandler(name,deps={}){
 if(!Object.hasOwn(routes,name))throw new Error('UNKNOWN_ROUTE');
 const route=routes[name],env=deps.env||process.env;
 return async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  const fail=(status,codigo)=>res.status(status).json({ok:false,codigo});
  if(req.method!==route.method){res.setHeader('Allow',route.method);return fail(405,'METODO_INVALIDO');}
  const ambiente=(deps.validateEnvironment||validateRev34Environment)(env);
  if(!ambiente.ok||ambiente.branchId!==HOMOLOG_BRANCH_ID||env[route.flag]!=='true')return fail(503,'AMBIENTE_NAO_HOMOLOGADO');
  let authId;
  try{authId=await (deps.verifyToken||verificarToken)(req);if(!uuid(authId))return fail(401,'NAO_AUTENTICADO');}
  catch(e){return fail(e?.status===401?401:503,e?.status===401?'NAO_AUTENTICADO':'AUTH_INDISPONIVEL');}
  let args;
  try{
   if(route.method==='POST'&&!/^application\/json(?:\s*;|$)/i.test(req.headers?.['content-type']||''))return fail(415,'TIPO_INVALIDO');
   const body=route.method==='GET'?(req.query||{}):(req.body??{});
   if(!body||typeof body!=='object'||Array.isArray(body)||Object.getPrototypeOf(body)!==Object.prototype&&Object.getPrototypeOf(body)!==null)return fail(400,'DADOS_INVALIDOS');
   if(Buffer.byteLength(JSON.stringify(body))>8192)return fail(413,'DADOS_EXCEDIDOS');
   if(Object.keys(body).some(k=>!route.keys.includes(k))||route.keys.some(k=>!Object.hasOwn(body,k)))return fail(400,'DADOS_INVALIDOS');
   args=route.args(body);if(!args)return fail(400,'DADOS_INVALIDOS');
  }catch{return fail(400,'DADOS_INVALIDOS');}
  let client,open=false;
  try{
   client=deps.createClient?deps.createClient():new Client({connectionString:env.DATABASE_URL,connectionTimeoutMillis:5000,query_timeout:5000});
   await client.connect();
   await client.query(route.method==='GET'?'BEGIN READ ONLY':'BEGIN');open=true;
   await client.query('SET LOCAL ROLE provia_api');
   await assertLeastPrivilegeSession(client);
   await client.query("SELECT set_config('app.usuario_auth_id',$1,true)",[authId]);
   const result=await client.query(route.sql,args);
   if(route.method==='POST'&&(result.rows.length!==1||!uuid(result.rows[0]?.id)))throw new Error('INVALID_RESULT');
   await client.query('COMMIT');open=false;
   return res.status(200).json({ok:true,dados:route.method==='GET'?result.rows:result.rows[0]});
  }catch(e){
   if(open)await client.query('ROLLBACK').catch(()=>{});
   const codes={'42501':[403,'ACESSO_NEGADO'],'22023':[400,'DADOS_INVALIDOS'],'23505':[409,'CONFLITO'],'40001':[409,'CONFLITO'],'40P01':[409,'CONFLITO']};
   const mapped=Object.hasOwn(codes,e?.code)?codes[e.code]:[503,'OPERACAO_INDISPONIVEL'];
   return fail(...mapped);
  }finally{if(client)await client.end().catch(()=>{});}
 };
}
module.exports={createHandler};
