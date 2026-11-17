'use strict';
const { Client } = require('pg');
const { verificarToken } = require('./_auth');
const { validateRev34Environment } = require('../src/server/rev34-environment');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TYPES=new Set(['FACULDADE','UNIVERSIDADE','CENTRO_UNIVERSITARIO','INSTITUTO','ESCOLA','OUTRO']);
const STATES=new Set(['ATIVA','INATIVA']);
// Validacao de CNPJ com digitos verificadores; aceita entrada formatada.
function cnpjValido(valor) {
 const digits=valor.replace(/\\D/g,'');
 if(!/^\\d{14}$/.test(digits)||/^(\\d)\\1{13}$/.test(digits))return false;
 const digito=(base,pesos)=>{const soma=pesos.reduce((acc,peso,i)=>acc+Number(base[i])*peso,0);const resto=soma%11;return resto<2?0:11-resto;};
 const pesos1=[5,4,3,2,9,8,7,6,5,4,3,2];
 const pesos2=[6,...pesos1];
 return digito(digits,pesos1)===Number(digits[12])&&digito(digits,pesos2)===Number(digits[13]);
}
function parseBody(raw) {
 const b=typeof raw==='string'?JSON.parse(raw):raw;
 if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).some(k=>!['id','nome','sigla','cnpj','tipo','status'].includes(k)))throw Error('invalid');
 if(b.id!=null&&(!UUID.test(b.id)))throw Error('invalid id');
 if(typeof b.nome!=='string'||b.nome.trim().length<2||b.nome.trim().length>180||!TYPES.has(b.tipo)||!STATES.has(b.status))throw Error('invalid');
 for(const [k,max] of [['sigla',30],['cnpj',18]])if(b[k]!=null&&(typeof b[k]!=='string'||b[k].length>max))throw Error('invalid');
 if(b.cnpj&& !cnpjValido(b.cnpj))throw Error('invalid cnpj');
 return {id:b.id||null,nome:b.nome.trim(),sigla:b.sigla?.trim()||null,cnpj:b.cnpj?.replace(/\\D/g,'')||null,tipo:b.tipo,status:b.status};
}
module.exports=async function handler(req,res) {
 res.setHeader('Cache-Control','no-store');res.setHeader('Allow','POST');
 const send=(status,codigo)=>res.status(status).json({ok:false,codigo});
 if(req.method!=='POST')return send(405,'METODO_NAO_PERMITIDO');
 if(!validateRev34Environment().ok||process.env.PROVIA_ADMIN_INSTITUICOES_WRITE_ENABLED!=='true')return send(503,'AMBIENTE_NAO_HOMOLOGADO');
 if(Number(req.headers?.['content-length']||0)>8192)return send(413,'CORPO_MUITO_GRANDE');
 let authId,body;
 try {authId=await verificarToken(req);}catch(e){return send(e.status===503?503:401,'NAO_AUTENTICADO');}
 try {if(typeof req.body==='string'&&Buffer.byteLength(req.body)>8192)return send(413,'CORPO_MUITO_GRANDE');body=parseBody(req.body);}catch{return send(400,'PARAMETROS_INVALIDOS');}
 const client=new Client({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:5000,query_timeout:5000});
 let tx=false;
 try {
  await client.connect();await client.query('BEGIN');tx=true;
  await client.query('SET LOCAL ROLE provia_api');
  await client.query("SELECT set_config('app.usuario_auth_id',$1,true)",[authId]);
  const result=await client.query('SELECT provia.rev34_admin_salvar_instituicao($1::uuid,$2::text,$3::text,$4::text,$5::text,$6::text) AS id',[body.id,body.nome,body.sigla,body.cnpj,body.tipo,body.status]);
  await client.query('COMMIT');tx=false;
  return res.status(body.id?200:201).json({ok:true,id:result.rows[0].id});
 }catch(e){
  if(tx)await client.query('ROLLBACK').catch(()=>{});
  const errors={'42501':[403,'ACESSO_NEGADO'],'P0002':[404,'INSTITUICAO_NAO_ENCONTRADA'],'22023':[400,'PARAMETROS_INVALIDOS'],'23505':[409,'DUPLICIDADE']};
  return send(...(errors[e.code]||[503,'OPERACAO_INDISPONIVEL']));
 }finally{await client.end().catch(()=>{});}
};
