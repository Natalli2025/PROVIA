'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createNeonTokenVerifier}=require('../src/server/neon-session');
const env={PROVIA_AUTH_ISSUER:'https://ep-icy-resonance-b5tm0osr.neonauth.c-7.us-east-2.aws.neon.tech/neondb/auth',PROVIA_AUTH_AUDIENCE:'provia',PROVIA_AUTH_JWKS_URL:'https://ep-icy-resonance-b5tm0osr.neonauth.c-7.us-east-2.aws.neon.tech/neondb/auth/jwks'};
const user='11111111-1111-4111-8111-111111111111';
test('falha sem configuracao explicita de verificacao',()=>assert.throws(()=>createNeonTokenVerifier({}),/NAO_CONFIGURADA/));
test('rejeita JWKS de dominio diferente',()=>assert.throws(()=>createNeonTokenVerifier({...env,PROVIA_AUTH_JWKS_URL:'https://attacker.invalid/jwks'}),/ORIGEM_INVALIDA/));
test('aceita apenas identidade de token verificado',async()=>{
 let captured;
 const verifier=createNeonTokenVerifier(env,{keyset:{},jwtVerify:async(token,keyset,options)=>{captured=options;assert.equal(token,'abc.def.sig');return {payload:{sub:user,exp:Math.floor(Date.now()/1000)+3600}};}});
 assert.deepEqual(await verifier('Bearer abc.def.sig'),{authUserId:user});
 assert.equal(captured.audience,'provia');
});
test('rejeita cabecalho ausente',async()=>{
 const verifier=createNeonTokenVerifier(env,{keyset:{},jwtVerify:async()=>{throw Error('unexpected');}});
 await assert.rejects(()=>verifier(undefined),/NAO_AUTENTICADO/);
});
test('rejeita token expirado',async()=>{
 const verifier=createNeonTokenVerifier(env,{keyset:{},jwtVerify:async()=>({payload:{sub:user,exp:1}})});
 await assert.rejects(()=>verifier('Bearer abc.def.sig'),/NAO_AUTENTICADO/);
});
test('rejeita token com sub invalido',async()=>{
 const verifier=createNeonTokenVerifier(env,{keyset:{},jwtVerify:async()=>({payload:{sub:'forged',exp:Math.floor(Date.now()/1000)+3600}})});
 await assert.rejects(()=>verifier('Bearer abc.def.sig'),/NAO_AUTENTICADO/);
});
