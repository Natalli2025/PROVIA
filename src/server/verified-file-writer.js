'use strict';

const {isValidSqlResult}=require('./sql-result-validator');
const {assertActiveStorageTransaction}=require('./storage-transaction');
const {assertUuid}=require('./demandas-repository');
const {validateStorageKey,isUuid}=require('../storage/storage-authorization');
const {validateFile,MIME_TYPES}=require('../storage/file-policy');
const {isConfirmedTicketConsumption}=require('./neon-upload-ticket-store');
/**
 * Server-only, parameterized persistence.
 * Ticket consumption and metadata insertion must execute
 * in the same active storage transaction.
 * Never accept dependencies from an HTTP request.
 */
function createVerifiedFileWriter(client) {
  assertActiveStorageTransaction(client);
  if (!client || typeof client.query!=='function') throw new TypeError('CLIENTE_SQL_INVALIDO');
  return {
    async saveVerifiedFile({deliveryId,userId,name,type,size,provider,key,institutionId,tokenHash}) {
      assertActiveStorageTransaction(client);
      for (const [label,value] of Object.entries({deliveryId,userId,institutionId})) assertUuid(value,label);
      const checked=validateFile({name,type,size});
      if (provider!=='SUPABASE_STORAGE') throw new Error('PROVEDOR_INVALIDO');
      validateStorageKey(key,institutionId,deliveryId);

      if (checked.name!==name ||
          !key.endsWith(MIME_TYPES[checked.type]))
        throw new Error('ARQUIVO_DIVERGENTE');

      if (typeof tokenHash!=='string' ||
          !/^[a-f0-9]{64}$/.test(tokenHash))
        throw new Error('TICKET_INVALIDO');

      const consumed=await client.query(`
        UPDATE provia.upload_tickets
           SET consumido_em=now()
         WHERE token_hash=$1
           AND instituicao_id=$2
           AND entrega_id=$3
           AND usuario_id=$4
           AND armazenamento_chave=$5
           AND nome_original=$6
           AND tipo_mime=$7
           AND tamanho_bytes=$8
           AND expira_em>now()
           AND consumido_em IS NULL
           AND EXISTS (
             SELECT 1
             FROM provia.usuarios u
             WHERE u.id=$4
               AND u.status='ATIVO'
               AND u.auth_id=provia.auth_usuario_id()
           )
         RETURNING token_hash
      `,[
        tokenHash,institutionId,deliveryId,userId,
        key,checked.name,checked.type,checked.size
      ]);

      if (!isConfirmedTicketConsumption(consumed,tokenHash))
        throw new Error('TICKET_INVALIDO_OU_EXPIRADO');

      const result=await client.query(`
        INSERT INTO provia.entrega_arquivos
          (entrega_id,enviado_por_id,nome_original,tipo_mime,tamanho_bytes,
           armazenamento_provedor,armazenamento_chave)
        SELECT e.id,u.id,$4,$5,$6,$7,$8
        FROM provia.atividade_entregas e
        JOIN provia.projeto_atividades a ON a.id=e.atividade_id
        JOIN provia.projetos p ON p.id=a.projeto_id
        JOIN provia.instituicoes i ON i.id=p.instituicao_id AND i.status='ATIVA'
        JOIN provia.usuarios u ON u.id=$2 AND u.status='ATIVO'
          AND u.auth_id=provia.auth_usuario_id()
        WHERE e.id=$1 AND p.instituicao_id=$3
          AND EXISTS (
            SELECT 1 FROM provia.usuario_instituicoes ui
            WHERE ui.usuario_id=u.id AND ui.instituicao_id=p.instituicao_id
              AND ui.status='ATIVO'
          )
          AND e.usuario_autor_id=u.id
          AND NOT EXISTS (
            SELECT 1 FROM provia.entrega_arquivos f
            WHERE f.armazenamento_provedor=$7 AND f.armazenamento_chave=$8
          )
        RETURNING id,entrega_id,enviado_por_id,nome_original,tipo_mime,
                  tamanho_bytes,armazenamento_provedor,armazenamento_chave,criado_em
      `,[deliveryId,userId,institutionId,checked.name,checked.type,checked.size,provider,key]);
      if (!Array.isArray(result?.rows) ||
          result.rows.length!==1)
        throw new Error('ACESSO_NEGADO_OU_ARQUIVO_DUPLICADO');

      if (!isValidSqlResult(result,{
        command:'INSERT',
        rowCount:1,
        requiredFields:[
          'id',
          'entrega_id',
          'enviado_por_id',
          'nome_original',
          'tipo_mime',
          'tamanho_bytes',
          'armazenamento_provedor',
          'armazenamento_chave'
        ]
      }))
        throw new Error('PERSISTENCIA_DIVERGENTE');

      const row=result.rows[0];

      if (result.rowCount!==1 ||
          result.command!=='INSERT' ||
          !row ||
          typeof row!=='object' ||
          Array.isArray(row) ||
          !isUuid(row.id) ||
          row.entrega_id!==deliveryId ||
          row.enviado_por_id!==userId ||
          row.nome_original!==checked.name ||
          row.tipo_mime!==checked.type ||
          row.armazenamento_provedor!==provider ||
          row.armazenamento_chave!==key)
        throw new Error('PERSISTENCIA_DIVERGENTE');

      const sizeMatches=
        row.tamanho_bytes===checked.size ||
        row.tamanho_bytes===String(checked.size);

      if (!sizeMatches)
        throw new Error('PERSISTENCIA_DIVERGENTE');

      return row;
    }
  };
}
module.exports={createVerifiedFileWriter};
