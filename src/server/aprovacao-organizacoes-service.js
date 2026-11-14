'use strict';
const { assertUuid } = require('./demandas-repository');
const { STAGES, ACTIONS, transitionExternalApproval } = require('./aprovacao-organizacoes-externas');

function reject(code) { const e = new Error(code); e.code = code; return e; }
async function applyExternalApproval({ client, authId, requestId, action, justification = null }) {
  if (!client || typeof client.query !== 'function') throw new TypeError('CLIENTE_INVALIDO');
  assertUuid(authId, 'authId'); assertUuid(requestId, 'requestId');
  if (!Object.values(ACTIONS).includes(action)) throw reject('ACAO_INVALIDA');
  if (justification !== null && (typeof justification !== 'string' || justification.length > 2000)) throw reject('JUSTIFICATIVA_INVALIDA');
  if (action.startsWith('REJEITAR') && (!justification || !justification.trim())) throw reject('JUSTIFICATIVA_OBRIGATORIA');
  // Chamar somente dentro de transacao READ WRITE, com usuario autenticado e role autorizada.
  // Bloqueio da linha serializa decisoes concorrentes.
  const rows = await client.query(
    `SELECT s.id, s.status, s.instituicao_id, u.id AS ator_id, u.status AS ator_status,
       EXISTS (SELECT 1 FROM provia.administradores_plataforma a
                WHERE a.usuario_id=u.id AND a.perfil='ADMIN_GLOBAL' AND a.status='ATIVO') AS global_admin,
       EXISTS (SELECT 1 FROM provia.usuario_instituicoes ui
                JOIN provia.instituicoes i ON i.id=ui.instituicao_id
                WHERE ui.usuario_id=u.id AND ui.instituicao_id=s.instituicao_id
                  AND ui.perfil='ADMIN_INSTITUICAO' AND ui.status='ATIVO' AND i.status='ATIVA') AS institution_admin
       FROM provia.solicitacoes_organizacao_instituicao s
       JOIN provia.usuarios u ON u.auth_id=$2::uuid
       WHERE s.id=$1::uuid FOR UPDATE OF s`, [requestId, authId]
  );
  const record = rows.rows[0];
  if (!record) throw reject('SOLICITACAO_NAO_ENCONTRADA');
  const isGlobal = action.endsWith('_GLOBAL');
  const actor = {active:record.ator_status === 'ATIVO',role:isGlobal && record.global_admin ? 'ADMIN_GLOBAL' : !isGlobal && record.institution_admin ? 'ADMIN_INSTITUCIONAL' : 'SEM_PERMISSAO',
    institutionId:record.instituicao_id,targetInstitutionId:record.instituicao_id};
  const next = transitionExternalApproval(record.status,action,actor);
  const globalDecision = isGlobal;
  const updated = await client.query(
    `UPDATE provia.solicitacoes_organizacao_instituicao
       SET status=$2, atualizado_em=now(), justificativa_decisao=$3,
           aprovado_global_por=CASE WHEN $4 THEN $5::uuid ELSE aprovado_global_por END,
           aprovado_global_em=CASE WHEN $4 THEN now() ELSE aprovado_global_em END,
           decidido_instituicao_por=CASE WHEN NOT $4 THEN $5::uuid ELSE decidido_instituicao_por END,
           decidido_instituicao_em=CASE WHEN NOT $4 THEN now() ELSE decidido_instituicao_em END
       WHERE id=$1::uuid RETURNING id,status,instituicao_id,organizacao_id`,
    [requestId,next,justification,globalDecision,record.ator_id]
  );
  await client.query(
    `INSERT INTO provia.solicitacoes_organizacao_historico
       (solicitacao_id,ator_usuario_id,acao,status_anterior,status_novo,justificativa)
       VALUES ($1::uuid,$2::uuid,$3,$4,$5,$6)`,
    [requestId,record.ator_id,action,record.status,next,justification]
  );
  return updated.rows[0];
}
async function executeExternalApproval({ createClient, authId, requestId, action, justification }) {
  const client = createClient();
  let started = false;
  try {
    await client.connect();
    await client.query('BEGIN'); started = true;
    // Exigir role de escrita restrita e RLS/politicas antes de conectar a endpoint.
    const result = await applyExternalApproval({client,authId,requestId,action,justification});
    await client.query('COMMIT'); started = false;
    return result;
  } catch (error) {
    if (started) await client.query('ROLLBACK').catch(()=>{});
    throw error;
  } finally { await client.end().catch(()=>{}); }
}
module.exports = { applyExternalApproval, executeExternalApproval };
