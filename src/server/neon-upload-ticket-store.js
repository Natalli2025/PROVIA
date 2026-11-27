'use strict';

const {isValidSqlResult}=require('./sql-result-validator');
const {assertActiveStorageTransaction}=require('./storage-transaction');
const {assertUuid}=require('./demandas-repository');
const {validateStorageKey}=require('../storage/storage-authorization');
const {validateFile,MIME_TYPES}=require('../storage/file-policy');

function isConfirmedTicketIssuance(result,expected) {
  if (!isValidSqlResult(result,{
    command:'INSERT',
    rowCount:1,
    requiredFields:[
      'token_hash',
      'instituicao_id',
      'entrega_id',
      'usuario_id',
      'armazenamento_chave',
      'nome_original',
      'tipo_mime',
      'tamanho_bytes',
      'expira_em',
      'consumido_em'
    ]
  }))
    return false;

  const row=result.rows[0];

  if (!row || typeof row!=='object' || Array.isArray(row))
    return false;

  const fields={
    token_hash:expected.tokenHash,
    instituicao_id:expected.institutionId,
    entrega_id:expected.deliveryId,
    usuario_id:expected.userId,
    armazenamento_chave:expected.key,
    nome_original:expected.name,
    tipo_mime:expected.type
  };

  for (const [field,value] of Object.entries(fields)) {
    if (!Object.hasOwn(row,field) || row[field]!==value)
      return false;
  }

  if (!Object.hasOwn(row,'tamanho_bytes') ||
      !(row.tamanho_bytes===expected.size ||
        row.tamanho_bytes===String(expected.size)))
    return false;

  if (!Object.hasOwn(row,'expira_em') ||
      !(row.expira_em instanceof Date) ||
      !Number.isFinite(row.expira_em.getTime()) ||
      row.expira_em.getTime()!==expected.expiresAt.getTime())
    return false;

  if (!Object.hasOwn(row,'consumido_em') ||
      row.consumido_em!==null)
    return false;

  return true;
}
function isConfirmedTicketConsumption(result,tokenHash) {
  if (typeof tokenHash!=='string' ||
      !/^[a-f0-9]{64}$/.test(tokenHash) ||
      !isValidSqlResult(result,{
        command:'UPDATE',
        rowCount:1,
        requiredFields:['token_hash']
      }))
    return false;

  const row=result.rows[0];

  return !!row &&
    typeof row==='object' &&
    !Array.isArray(row) &&
    Object.hasOwn(row,'token_hash') &&
    row.token_hash===tokenHash;
}

function createNeonUploadTicketStore(client) {
  assertActiveStorageTransaction(client);
  if(!client || typeof client.query!=='function') throw new TypeError('CLIENTE_SQL_INVALIDO');
  function check(row) {
    for(const [label,id] of Object.entries({institutionId:row.institutionId,deliveryId:row.deliveryId,userId:row.userId})) assertUuid(id,label);
    validateStorageKey(row.key,row.institutionId,row.deliveryId);
    const checked=validateFile({
      name:row.name,type:row.type,size:row.size
    });

    if (checked.name!==row.name ||
        !row.key.endsWith(MIME_TYPES[checked.type]))
      throw new Error('ARQUIVO_DIVERGENTE');
    if(typeof row.tokenHash!=='string'||!/^[a-f0-9]{64}$/.test(row.tokenHash)) throw new Error('TOKEN_HASH_INVALIDO');
  }
  return {
    async issue(row) {
      assertActiveStorageTransaction(client);
      check(row);
      if(!(row.expiresAt instanceof Date)||!Number.isFinite(row.expiresAt.getTime())) throw new Error('EXPIRACAO_INVALIDA');
      const result=await client.query(`
        INSERT INTO provia.upload_tickets
          (token_hash,instituicao_id,entrega_id,usuario_id,armazenamento_chave,
           nome_original,tipo_mime,tamanho_bytes,expira_em)
        SELECT $1,i.id,e.id,u.id,$5,$6,$7,$8,$9
        FROM provia.atividade_entregas e
        JOIN provia.projeto_atividades a
          ON a.id=e.atividade_id
        JOIN provia.projetos p
          ON p.id=a.projeto_id
        JOIN provia.instituicoes i
          ON i.id=p.instituicao_id AND i.status='ATIVA'
        JOIN provia.usuarios u
          ON u.id=$4 AND u.status='ATIVO'
          AND u.auth_id=provia.auth_usuario_id()
        WHERE i.id=$2 AND e.id=$3
          AND e.usuario_autor_id=u.id
          AND EXISTS (
            SELECT 1
            FROM provia.usuario_instituicoes ui
            WHERE ui.usuario_id=u.id
              AND ui.instituicao_id=i.id
              AND ui.status='ATIVO'
          )
          AND $9::timestamptz>now()
        RETURNING token_hash,instituicao_id,entrega_id,
          usuario_id,armazenamento_chave,nome_original,
          tipo_mime,tamanho_bytes,expira_em,consumido_em
      `,[row.tokenHash,row.institutionId,row.deliveryId,row.userId,row.key,row.name,row.type,row.size,row.expiresAt]);

      if (!isConfirmedTicketIssuance(result,row))
        throw new Error('TICKET_PERSISTENCIA_FALHOU');
    },
    // Ticket consumption is permitted only through
    // transactional-upload-confirmation.
    async consumeOnce() {
      throw new Error('CONSUMO_TRANSACIONAL_OBRIGATORIO');
    }
  };
}
module.exports={createNeonUploadTicketStore,isConfirmedTicketConsumption};
