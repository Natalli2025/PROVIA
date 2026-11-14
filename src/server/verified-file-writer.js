'use strict';
const {assertUuid}=require('./demandas-repository');
const {validateStorageKey}=require('../storage/storage-authorization');
const {validateFile}=require('../storage/file-policy');
/**
 * Server-only, parameterized persistence. This is NOT an upload-ticket
 * implementation; do not expose confirmation routes until a server-issued
 * single-use upload ticket is stored and validated.
 */
function createVerifiedFileWriter(client) {
  if (!client || typeof client.query!=='function') throw new TypeError('CLIENTE_SQL_INVALIDO');
  return {
    async saveVerifiedFile({deliveryId,userId,name,type,size,provider,key,institutionId}) {
      for (const [label,value] of Object.entries({deliveryId,userId,institutionId})) assertUuid(value,label);
      const checked=validateFile({name,type,size});
      if (provider!=='SUPABASE_STORAGE') throw new Error('PROVEDOR_INVALIDO');
      validateStorageKey(key,institutionId,deliveryId);
      const result=await client.query(`
        INSERT INTO provia.entrega_arquivos
          (entrega_id,enviado_por_id,nome_original,tipo_mime,tamanho_bytes,
           armazenamento_provedor,armazenamento_chave)
        SELECT e.id,u.id,$4,$5,$6,$7,$8
        FROM provia.atividade_entregas e
        JOIN provia.projeto_atividades a ON a.id=e.atividade_id
        JOIN provia.projetos p ON p.id=a.projeto_id
        JOIN provia.usuarios u ON u.id=$2 AND u.status='ATIVO'
        WHERE e.id=$1 AND p.instituicao_id=$3
          AND EXISTS (
            SELECT 1 FROM provia.usuario_instituicoes ui
            WHERE ui.usuario_id=u.id AND ui.instituicao_id=p.instituicao_id
              AND ui.status='ATIVO'
          )
          AND (
            e.usuario_autor_id=u.id
            OR EXISTS (
              SELECT 1 FROM provia.projeto_participantes pp
              WHERE pp.projeto_id=p.id AND pp.usuario_id=u.id AND pp.status='ATIVO'
            )
            OR EXISTS (
              SELECT 1 FROM provia.usuario_instituicoes ui
              WHERE ui.usuario_id=u.id AND ui.instituicao_id=p.instituicao_id
                AND ui.status='ATIVO'
                AND ui.perfil IN ('ADMIN_INSTITUICAO','COORDENADOR')
            )
          )
          AND NOT EXISTS (
            SELECT 1 FROM provia.entrega_arquivos f
            WHERE f.armazenamento_provedor=$7 AND f.armazenamento_chave=$8
          )
        RETURNING id,entrega_id,enviado_por_id,nome_original,tipo_mime,
                  tamanho_bytes,armazenamento_provedor,armazenamento_chave,criado_em
      `,[deliveryId,userId,institutionId,checked.name,checked.type,checked.size,provider,key]);
      if (result.rows.length!==1) throw new Error('ACESSO_NEGADO_OU_ARQUIVO_DUPLICADO');
      return result.rows[0];
    }
  };
}
module.exports={createVerifiedFileWriter};
