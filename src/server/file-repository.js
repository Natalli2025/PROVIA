'use strict';
const {assertUuid}=require('./demandas-repository');
const {isUuid}=require('../storage/storage-authorization');

/**
 * Repository is server-only. The caller MUST verify the Neon Auth session and
 * obtain the auth user ID from that session, never from a request body.
 * Queries use the application database role with appropriate RLS/GRANTs.
 */
function assertClient(client) {
  if (!client || typeof client.query!=='function') throw new TypeError('CLIENTE_SQL_INVALIDO');
}
async function resolveDeliveryAccess(client,{authUserId,institutionId,deliveryId,operation='READ'}) {
  if (operation!=='READ' && operation!=='WRITE')
    throw new Error('ACESSO_NEGADO');
  assertClient(client);
  assertUuid(authUserId,'authUserId');
  assertUuid(institutionId,'institutionId');
  assertUuid(deliveryId,'deliveryId');
  const result=await client.query(`
    SELECT u.id AS user_id,
           p.instituicao_id AS institution_id,
           e.id AS delivery_id,
           EXISTS (
             SELECT 1 FROM provia.usuario_instituicoes ui
             WHERE ui.usuario_id=u.id AND ui.instituicao_id=p.instituicao_id
               AND ui.status='ATIVO'
               AND ui.perfil IN ('ADMIN_INSTITUICAO','COORDENADOR')
           ) AS is_manager,
           EXISTS (
             SELECT 1 FROM provia.projeto_participantes pp
             WHERE pp.projeto_id=p.id AND pp.usuario_id=u.id
               AND pp.status='ATIVO'
           ) AS is_participant,
           (e.usuario_autor_id=u.id) AS is_author
    FROM provia.atividade_entregas e
    JOIN provia.projeto_atividades a ON a.id=e.atividade_id
    JOIN provia.projetos p ON p.id=a.projeto_id
    JOIN provia.instituicoes i ON i.id=p.instituicao_id AND i.status='ATIVA'
    JOIN provia.usuarios u ON u.auth_id=$1 AND u.status='ATIVO'
    WHERE e.id=$2 AND p.instituicao_id=$3
      AND EXISTS (
        SELECT 1 FROM provia.usuario_instituicoes ui
        WHERE ui.usuario_id=u.id AND ui.instituicao_id=p.instituicao_id
          AND ui.status='ATIVO'
      )
    LIMIT 2`,[authUserId,deliveryId,institutionId]);

  if (!Array.isArray(result?.rows) || result.rows.length!==1)
    throw new Error('ACESSO_NEGADO');

  const row=result.rows[0];

  if (!row || typeof row!=='object' || Array.isArray(row) ||
      !isUuid(row.user_id) ||
      row.institution_id!==institutionId ||
      row.delivery_id!==deliveryId ||
      typeof row.is_manager!=='boolean' ||
      typeof row.is_participant!=='boolean' ||
      typeof row.is_author!=='boolean' ||
      !(row.is_manager===true ||
        row.is_participant===true ||
        row.is_author===true))
    throw new Error('ACESSO_NEGADO');

  if (operation==='WRITE' && row.is_author!==true)
    throw new Error('ACESSO_NEGADO');

  return Object.freeze({
    verified:true,
    operation,
    authUserId,
    userId:row.user_id,
    institutionId,
    allowedDeliveryIds:Object.freeze([deliveryId])
  });
}
function createAuthorizedFileRepository(client) {
  assertClient(client);
  return {
    async findAuthorizedFile({fileId,deliveryId,institutionId,userId}) {
      [fileId,deliveryId,institutionId,userId].forEach((v,i)=>assertUuid(v,['fileId','deliveryId','institutionId','userId'][i]));
      const result=await client.query(`
        SELECT f.id, f.entrega_id, p.instituicao_id,
               f.armazenamento_provedor, f.armazenamento_chave
        FROM provia.entrega_arquivos f
        JOIN provia.atividade_entregas e ON e.id=f.entrega_id
        JOIN provia.projeto_atividades a ON a.id=e.atividade_id
        JOIN provia.projetos p ON p.id=a.projeto_id
        JOIN provia.instituicoes i ON i.id=p.instituicao_id AND i.status='ATIVA'
        JOIN provia.usuarios u ON u.id=$4 AND u.status='ATIVO'
        WHERE f.id=$1 AND f.entrega_id=$2 AND p.instituicao_id=$3
          AND EXISTS (
            SELECT 1 FROM provia.usuario_instituicoes ui
            WHERE ui.usuario_id=$4 AND ui.instituicao_id=p.instituicao_id
              AND ui.status='ATIVO'
          )
          AND (
            e.usuario_autor_id=$4 OR EXISTS (
              SELECT 1 FROM provia.projeto_participantes pp
              WHERE pp.projeto_id=p.id AND pp.usuario_id=$4 AND pp.status='ATIVO'
            ) OR EXISTS (
              SELECT 1 FROM provia.usuario_instituicoes ui
              WHERE ui.usuario_id=$4 AND ui.instituicao_id=p.instituicao_id
                AND ui.status='ATIVO'
                AND ui.perfil IN ('ADMIN_INSTITUICAO','COORDENADOR')
            )
          )
        LIMIT 2`,[fileId,deliveryId,institutionId,userId]);

      if (!Array.isArray(result?.rows) || result.rows.length>1)
        throw new Error('ACESSO_NEGADO');

      if (result.rows.length===0) return null;

      const row=result.rows[0];

      if (!row || typeof row!=='object' || Array.isArray(row) ||
          row.id!==fileId ||
          row.entrega_id!==deliveryId ||
          row.instituicao_id!==institutionId)
        throw new Error('ACESSO_NEGADO');

      return row;
    }
  };
}
module.exports={resolveDeliveryAccess,createAuthorizedFileRepository};
