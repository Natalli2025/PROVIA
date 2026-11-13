'use strict';
const crypto = require('node:crypto');
const MIME_TYPES = Object.freeze({
  'application/pdf': '.pdf',
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'text/plain': '.txt',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx'
});
const MAX_BYTES = 20 * 1024 * 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function validateFile({name,type,size}) {
  if (typeof name !== 'string' || !name.trim() || name.length > 255 ||
      /[\\/\x00-\x1f]/.test(name)) throw new TypeError('NOME_ARQUIVO_INVALIDO');
  if (!Object.hasOwn(MIME_TYPES,type)) throw new TypeError('TIPO_NAO_PERMITIDO');
  if (!Number.isSafeInteger(size) || size < 1 || size > MAX_BYTES) throw new RangeError('TAMANHO_INVALIDO');
  return {name:name.trim(),type,size};
}
function makeObjectKey({institutionId,deliveryId,type}) {
  if (!UUID.test(institutionId) || !UUID.test(deliveryId) || !Object.hasOwn(MIME_TYPES,type))
    throw new TypeError('IDENTIFICADOR_INVALIDO');
  return `instituicoes/${institutionId}/entregas/${deliveryId}/${crypto.randomUUID()}${MIME_TYPES[type]}`;
}
module.exports={MIME_TYPES,MAX_BYTES,validateFile,makeObjectKey};
