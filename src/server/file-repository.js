'use strict';
const {assertUuid}=require('./demandas-repository');

/**
 * Repository is server-only. The caller MUST verify the Neon Auth session and
 * obtain the auth user ID from that session, never from a request body.
 * Queries use the application database role with appropriate RLS/GRANTs.
 */
function assertClient(client) {
  if (!client || typeof client.query!=='function') throw new TypeError('CLIENTE_SQL_INVALIDO');
}
async function resolveDeliveryAccess(client,{authUserId,institutionId,deliveryId}) {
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
    JOIN provia.usuarios u ON u.auth_id=$1 AND u.status='ATIVO'
    WHERE e.id=$2 AND p.instituicao_id=$3
      AND EXISTS (
        SELECT 1 FROM provia.usuario_instituicoes ui
        WHERE ui.usuario_id=u.id AND ui.instituicao_id=p.instituicao_id
          AND ui.status='ATIVO'
      )
    LIMIT 1`,[authUserId,deliveryId,institutionId]);
  const row=result.rows[0];
  if (!row || !(row.is_manager || row.is_participant || row.is_author)) throw new Error('ACESSO_NEGADO');
  return Object.freeze({verified:true,userId:row.user_id,institutionId,allowedDeliveryIds:[deliveryId]});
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
        LIMIT 1`,[fileId,deliveryId,institutionId,userId]);
      return result.rows[0] || null;
    }
  };
}
module.exports={resolveDeliveryAccess,createAuthorizedFileRepository};
