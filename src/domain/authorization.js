'use strict';
// PROVIA REV.34 — helper puro. Apenas uma camada adicional:
// a API deve obter a identidade de sessão validada no servidor e consultar vínculos no Neon.
const ROLES = Object.freeze(['ADMIN_GLOBAL','ADMIN_INSTITUICAO','COORDENADOR','PROFESSOR','ALUNO','ORGANIZACAO_EXTERNA']);
const MANAGE_DEMANDAS = new Set(['ADMIN_GLOBAL','ADMIN_INSTITUICAO','COORDENADOR']);
function authorizeInstitution({sessionUserId, institutionId, memberships, allowedRoles}) {
  if (typeof sessionUserId !== 'string' || !sessionUserId.trim()) return {ok:false,code:'UNAUTHENTICATED'};
  if (typeof institutionId !== 'string' || !institutionId.trim()) return {ok:false,code:'INVALID_SCOPE'};
  if (!Array.isArray(memberships) || !Array.isArray(allowedRoles)) return {ok:false,code:'INVALID_CONTEXT'};
  const eligible = memberships.some(m => m && m.usuario_id===sessionUserId && m.instituicao_id===institutionId && m.status==='ATIVO' && allowedRoles.includes(m.perfil));
  return eligible ? {ok:true} : {ok:false,code:'FORBIDDEN'};
}
function authorizeDemandTriage(ctx) {
  return authorizeInstitution({...ctx,allowedRoles:['ADMIN_INSTITUICAO','COORDENADOR']});
}
module.exports={ROLES,MANAGE_DEMANDAS,authorizeInstitution,authorizeDemandTriage};
