'use strict';
const { validateRev34Environment } = require('../src/server/rev34-environment');
const { Client } = require('pg');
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
  if(!validateRev34Environment().ok) return res.status(503).json({ok:false,erro:'Ambiente de homologação não configurado'});
  let authId;
  try { authId=await verificarToken(req); } catch(e) { return res.status(e.status===401?401:503).json({ok:false,erro:'Sessão inválida ou indisponível'}); }
  const body=req.body && typeof req.body==='object' && !Array.isArray(req.body)?req.body:{};
  const nome=typeof body.nome==='string'?body.nome.trim():'';
  const sigla=typeof body.sigla==='string'?body.sigla.trim():'';
  const cnpj=typeof body.cnpj==='string'?body.cnpj.trim():'';
  const tipo=typeof body.tipo==='string'?body.tipo.trim():'FACULDADE';
  if(!nome || nome.length>200 || !sigla || sigla.length>40 || !validarCnpj(cnpj) || !['FACULDADE','UNIVERSIDADE','CENTRO_UNIVERSITARIO','INSTITUTO','ESCOLA','OUTRO'].includes(tipo))
    return res.status(400).json({ok:false,erro:'Confira nome, sigla, CNPJ válido e tipo.'});
  if (!process.env.DATABASE_URL) return res.status(503).json({ok:false,erro:'Banco de homologação indisponível'});
  const client=new Client({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:5000,query_timeout:5000});
  let tx=false;
  try {
    await client.connect(); await client.query('BEGIN'); tx=true;
    await client.query('SET LOCAL ROLE provia_api');
    await client.query("SELECT set_config('app.usuario_auth_id',$1,true)",[authId]);
    const permission=await client.query('SELECT provia.usuario_e_admin_global() AS autorizado');
    if(permission.rows[0]?.autorizado!==true) {await client.query('ROLLBACK');tx=false;return res.status(403).json({ok:false,erro:'Acesso restrito ao Administrador Global'});}
    const result=await client.query('SELECT * FROM provia.admin_cadastrar_instituicao($1,$2,$3,$4)',[nome,sigla,cnpj,tipo]);
    await client.query('COMMIT');tx=false;
    return res.status(201).json({ok:true,instituicao:result.rows[0]});
  } catch(error) {
    if(tx) await client.query('ROLLBACK').catch(()=>{});
    console.error('PROVIA cadastro instituição:',error.code||error.name);
    if(error.code==='23505') return res.status(409).json({ok:false,erro:'Já existe uma instituição com esses dados únicos (sigla ou CNPJ).'});
    if(error.code==='22023') return res.status(400).json({ok:false,erro:'Dados inválidos'});
    if(error.code==='42501') return res.status(403).json({ok:false,erro:'Acesso não autorizado'});
    return res.status(503).json({ok:false,erro:'Não foi possível cadastrar a instituição'});
  } finally {await client.end().catch(()=>{});}
};
module.exports.validarCnpj = validarCnpj;
