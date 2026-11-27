'use strict';
const { validateRev34Environment, HOMOLOG_BRANCH_ID } = require('./rev34-environment');
const { assertLeastPrivilegeSession } = require('./db-role-guard');
const { assertUuid } = require('./demandas-repository');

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
function createDemandasWriteHandler({verifyToken,createClient,action,env=process.env}) {
 if(!['criar','transicionar'].includes(action)) throw new TypeError('action');
 return async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Allow','POST');
  const send=(status,codigo)=>res.status(status).json({ok:false,codigo});
  if(req.method!=='POST') return send(405,'METODO_NAO_PERMITIDO');
  const ambiente = validateRev34Environment(env); if(!ambiente.ok || ambiente.branchId !== HOMOLOG_BRANCH_ID || env.PROVIA_DEMANDAS_WRITE_ENABLED!=='true') return send(503,'ESCRITA_NAO_HABILITADA');
  let authId, body;
  try{authId=await verifyToken(req);assertUuid(authId,'authId')}catch(e){return send(e.status===503?503:401,e.status===503?'AUTH_NAO_CONFIGURADO':'NAO_AUTENTICADO')}
  try{
   const length=req.headers?.['content-length'];
   if (length !== undefined) {
     if (typeof length !== 'string' || !/^\d+$/.test(length)) {
       return send(400,'PARAMETROS_INVALIDOS');
     }
     if (Number(length) > 32768) {
       return send(413,'CORPO_EXCEDE_LIMITE');
     }
   }

   const contentType=req.headers?.['content-type'];
   if (typeof contentType !== 'string' ||
       !/^application\/json(?:\s*;|$)/i.test(contentType)) {
     return send(415,'TIPO_DE_CONTEUDO_INVALIDO');
   }

   body=action==='criar'?parseBody(req.body):parseTransition(req.body);

   if (action === 'transicionar') {
     const transicoes = {
       RECEBIDA: ['EM_TRIAGEM'],
       EM_TRIAGEM: ['EM_ANALISE', 'REJEITADA'],
       EM_ANALISE: ['APROVADA', 'REJEITADA']
     };

     if (!transicoes[body.status_esperado].includes(body.status_novo)) {
       return send(409,'TRANSICAO_INVALIDA');
     }

     if (body.status_novo === 'REJEITADA' &&
         Array.from((body.justificativa ?? '').trim()).length < 10) {
       return send(409,'TRANSICAO_INVALIDA');
     }
   }

   if (Buffer.byteLength(JSON.stringify(body),'utf8') > 32768) {
     return send(413,'CORPO_EXCEDE_LIMITE');
   }
  }catch{return send(400,'PARAMETROS_INVALIDOS')}
  let client,tx=false;
  try{
   client=createClient();await client.connect();await client.query('BEGIN');tx=true;
   await client.query('SET LOCAL ROLE provia_api');
      await assertLeastPrivilegeSession(client);
   await client.query("SELECT set_config('app.usuario_auth_id',$1,true)",[authId]);
   const result=action==='criar'
    ?await client.query('SELECT provia.rev34_criar_demanda($1,$2,$3,$4,$5,$6,$7,NULL) AS id',
      [body.titulo,body.descricao,body.origem,body.instituicao_responsavel_id,body.instituicao_origem_id,null,body.categoria??null])
    :await client.query('SELECT provia.rev34_transicionar_demanda($1,$2,$3,$4) AS id',
      [body.demanda_id,body.status_esperado,body.status_novo,body.justificativa??null]);
   if (!Array.isArray(result?.rows) || result.rows.length !== 1) {
     throw new Error('PROVIA_INVALID_WRITE_RESULT');
    }
    assertUuid(result.rows[0]?.id, 'demanda_id');
    const demandaId = result.rows[0].id;
    await client.query('COMMIT');tx=false;
   return res.status(action==='criar'?201:200).json({ok:true,demanda_id:demandaId});
  }catch(e){
   if(tx)await client.query('ROLLBACK').catch(()=>{});
   if(e.code==='42501')return send(403,'ACESSO_NEGADO');
   if(e.code==='40001')return send(409,'CONFLITO_STATUS');
   if(e.code==='22023')return send(action==='criar'?400:409,action==='criar'?'PARAMETROS_INVALIDOS':'TRANSICAO_INVALIDA');
   if(e.code==='23514')return send(409,'HISTORICO_INCONSISTENTE');
   if(e.code==='P0002')return send(404,'DEMANDA_NAO_ENCONTRADA');
   return send(503,'ESCRITA_INDISPONIVEL');
  }finally{if(client)await client.end().catch(()=>{})}
 };
}
module.exports={createDemandasWriteHandler,parseBody,parseTransition};
