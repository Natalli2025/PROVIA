'use strict';
const { validateRev34Environment } = require('./rev34-environment');
const { assertUuid } = require('./demandas-repository');
const { createDemandasHandler } = require('./demandas-handler');

function parseBody(body) {
 if (!body || typeof body !== 'object' || Array.isArray(body)) throw new TypeError('body');
 const keys=['titulo','descricao','origem','instituicao_responsavel_id','instituicao_origem_id','organizacao_origem_id','categoria'];
 if (Object.keys(body).some(k=>!keys.includes(k))) throw new TypeError('fields');
 if (typeof body.titulo!=='string' || body.titulo.trim().length<5 || body.titulo.trim().length>200) throw new TypeError('titulo');
 if (typeof body.descricao!=='string' || body.descricao.trim().length<10 || body.descricao.trim().length>10000) throw new TypeError('descricao');
 if (body.origem!=='INSTITUICAO') throw new TypeError('origem');
 assertUuid(body.instituicao_responsavel_id,'instituicao_responsavel_id');
 assertUuid(body.instituicao_origem_id,'instituicao_origem_id');
 if (body.instituicao_origem_id!==body.instituicao_responsavel_id || body.organizacao_origem_id!=null) throw new TypeError('escopo');
 if (body.categoria!=null && (typeof body.categoria!=='string' || body.categoria.length>100)) throw new TypeError('categoria');
 return body;
}
function parseTransition(body) {
 if (!body || typeof body!=='object' || Array.isArray(body)) throw new TypeError('body');
 if (Object.keys(body).some(k=>!['demanda_id','status_esperado','status_novo','justificativa'].includes(k))) throw new TypeError('fields');
 assertUuid(body.demanda_id,'demanda_id');
 if (!['RECEBIDA','EM_TRIAGEM','EM_ANALISE'].includes(body.status_esperado)) throw new TypeError('status_esperado');
 if (!['EM_TRIAGEM','EM_ANALISE','APROVADA','REJEITADA'].includes(body.status_novo)) throw new TypeError('status_novo');
 if (body.justificativa!=null && (typeof body.justificativa!=='string' || body.justificativa.length>2000)) throw new TypeError('justificativa');
 return body;
}
function createDemandasWriteHandler({verifyToken,createClient,env=process.env}) {
 return async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Allow','POST');
  const send=(status,codigo)=>res.status(status).json({ok:false,codigo});
  if(req.method!=='POST') return send(405,'METODO_NAO_PERMITIDO');
  if(!validateRev34Environment(env).ok || env.PROVIA_DEMANDAS_WRITE_ENABLED!=='true') return send(503,'ESCRITA_NAO_HABILITADA');
  let authId, body, action;
  try{authId=await verifyToken(req);assertUuid(authId,'authId')}catch(e){return send(e.status===503?503:401,e.status===503?'AUTH_NAO_CONFIGURADO':'NAO_AUTENTICADO')}
  try{
   action=req.url?.split('?')[0]?.endsWith('/transicionar')?'transicionar':'criar';
   body=action==='criar'?parseBody(req.body):parseTransition(req.body);
  }catch{return send(400,'PARAMETROS_INVALIDOS')}
  let client,tx=false;
  try{
   client=createClient();await client.connect();await client.query('BEGIN');tx=true;
   await client.query('SET LOCAL ROLE provia_api');
   await client.query("SELECT set_config('app.usuario_auth_id',$1,true)",[authId]);
   const result=action==='criar'
    ?await client.query('SELECT provia.rev34_criar_demanda($1,$2,$3,$4,$5,$6,$7,NULL) AS id',
      [body.titulo,body.descricao,body.origem,body.instituicao_responsavel_id,body.instituicao_origem_id,null,body.categoria??null])
    :await client.query('SELECT provia.rev34_transicionar_demanda($1,$2,$3,$4) AS id',
      [body.demanda_id,body.status_esperado,body.status_novo,body.justificativa??null]);
   await client.query('COMMIT');tx=false;
   return res.status(action==='criar'?201:200).json({ok:true,demanda_id:result.rows[0].id});
  }catch(e){
   if(tx)await client.query('ROLLBACK').catch(()=>{});
   if(e.code==='42501')return send(403,'ACESSO_NEGADO');
   if(e.code==='40001')return send(409,'CONFLITO_STATUS');
   if(e.code==='22023'||e.code==='23514')return send(409,'TRANSICAO_INVALIDA');
   if(e.code==='P0002')return send(404,'DEMANDA_NAO_ENCONTRADA');
   return send(503,'ESCRITA_INDISPONIVEL');
  }finally{if(client)await client.end().catch(()=>{})}
 };
}
module.exports={createDemandasWriteHandler,parseBody,parseTransition};
