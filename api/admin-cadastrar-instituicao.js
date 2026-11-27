'use strict';
const { validateRev34Environment } = require('../src/server/rev34-environment');
const { HOMOLOG_BRANCH_ID } = require('../src/server/rev34-profile');
const { Client } = require('pg');
const { safeErrorCode } = require('../src/server/safe-error-code');
const { assertLeastPrivilegeSession } = require('../src/server/db-role-guard');
const { verificarToken } = require('./_auth');
function validarCnpj(cnpj) {
  if (!cnpj) return true;
  if (!/^(?:\d{14}|\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2})$/.test(cnpj)) return false;
  const digits = cnpj.replace(/\D/g, '');
  if (/^(\d)\1{13}$/.test(digits)) return false;
  const checksum = (length) => {
    const weights = length === 12 ? [5,4,3,2,9,8,7,6,5,4,3,2] : [6,5,4,3,2,9,8,7,6,5,4,3,2];
    const sum = weights.reduce((acc, weight, i) => acc + Number(digits[i]) * weight, 0);
    const rest = sum % 11;
    return rest < 2 ? 0 : 11 - rest;
  };
  return Number(digits[12]) === checksum(12) && Number(digits[13]) === checksum(13);
}
module.exports = async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Allow','POST');
  if(req.method!=='POST') return res.status(405).json({ok:false,erro:'Método não permitido'});
  const ambiente = validateRev34Environment();
  if(!ambiente.ok || ambiente.branchId !== HOMOLOG_BRANCH_ID) return res.status(503).json({ok:false,erro:'Ambiente de homologação não configurado'});
  if(process.env.PROVIA_ADMIN_WRITE_ENABLED !== 'true') return res.status(503).json({ok:false,erro:'Escrita administrativa nao habilitada'});
  let authId;
  try { authId=await verificarToken(req); } catch(e) { return res.status(e?.status===401?401:503).json({ok:false,erro:'Sessão inválida ou indisponível'}); }
  const contentLength = req.headers?.['content-length'];
  if (contentLength !== undefined) {
    if (typeof contentLength !== 'string' || !/^\d+$/.test(contentLength))
      return res.status(400).json({ok:false,erro:'Tamanho da requisicao invalido'});
    if (Number(contentLength) > 32768)
      return res.status(413).json({ok:false,erro:'Corpo da requisicao excede o limite'});
  }

  const contentType = req.headers?.['content-type'];
  if (typeof contentType !== 'string' || !/^application\/json(?:\s*;|$)/i.test(contentType))
    return res.status(415).json({ok:false,erro:'Tipo de conteudo invalido'});

  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body))
    return res.status(400).json({ok:false,erro:'Corpo da requisicao invalido'});

  const allowedFields = ['nome','sigla','cnpj','tipo'];
  if (Object.keys(body).some(key => !allowedFields.includes(key)))
    return res.status(400).json({ok:false,erro:'Campos nao permitidos'});

  if (!Object.hasOwn(body,'nome') || !Object.hasOwn(body,'sigla') ||
      typeof body.nome !== 'string' || typeof body.sigla !== 'string' ||
      (Object.hasOwn(body,'cnpj') && typeof body.cnpj !== 'string') ||
      (Object.hasOwn(body,'tipo') && typeof body.tipo !== 'string'))
    return res.status(400).json({ok:false,erro:'Tipos de dados invalidos'});

  if (Buffer.byteLength(JSON.stringify(body),'utf8') > 32768)
    return res.status(413).json({ok:false,erro:'Corpo da requisicao excede o limite'});
  const nome=typeof body.nome==='string'?body.nome.trim():'';
  const sigla=typeof body.sigla==='string'?body.sigla.trim():'';
  const cnpj=typeof body.cnpj==='string'?body.cnpj.trim():'';
  const tipo=typeof body.tipo==='string'?body.tipo.trim():'FACULDADE';
  if(!nome || nome.length>200 || !sigla || sigla.length>40 || !validarCnpj(cnpj) || !['FACULDADE','UNIVERSIDADE','CENTRO_UNIVERSITARIO','INSTITUTO','ESCOLA','OUTRO'].includes(tipo))
    return res.status(400).json({ok:false,erro:'Confira nome, sigla, CNPJ válido e tipo.'});
  if (!process.env.DATABASE_URL) return res.status(503).json({ok:false,erro:'Banco de homologação indisponível'});
  let client;
  let tx=false;
  try {
    client=new Client({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:5000,query_timeout:5000});
    await client.connect(); await client.query('BEGIN'); tx=true;
    await client.query('SET LOCAL ROLE provia_api');
    await assertLeastPrivilegeSession(client);
    await client.query("SELECT set_config('app.usuario_auth_id',$1,true)",[authId]);
    const permission=await client.query('SELECT provia.usuario_e_admin_global() AS autorizado');
    if(permission.rows[0]?.autorizado!==true) {await client.query('ROLLBACK');tx=false;return res.status(403).json({ok:false,erro:'Acesso restrito ao Administrador Global'});}
    const result=await client.query('SELECT * FROM provia.admin_cadastrar_instituicao($1,$2,$3,$4)',[nome,sigla,cnpj,tipo]);
    if (!Array.isArray(result.rows) || result.rows.length !== 1 ||
        typeof result.rows[0]?.id !== 'string' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(result.rows[0].id)) {
      throw new Error('PROVIA_INVALID_INSERT_RESULT');
    }
    await client.query('COMMIT');tx=false;
    return res.status(201).json({ok:true,instituicao:result.rows[0]});
  } catch(error) {
    if(tx) await client.query('ROLLBACK').catch(()=>{});
    console.error('PROVIA cadastro instituição:',safeErrorCode(error));
    if(error?.code==='23505') return res.status(409).json({ok:false,erro:'Já existe uma instituição com esses dados únicos (sigla ou CNPJ).'});
    if(error?.code==='22023') return res.status(400).json({ok:false,erro:'Dados inválidos'});
    if(error?.code==='42501') return res.status(403).json({ok:false,erro:'Acesso não autorizado'});
    return res.status(503).json({ok:false,erro:'Não foi possível cadastrar a instituição'});
  } finally {if(client) await client.end().catch(()=>{});}
};
module.exports.validarCnpj = validarCnpj;
