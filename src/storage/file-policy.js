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
function validateFile(file) {
  if (!file || typeof file !== 'object' || Array.isArray(file))
    throw new TypeError('ARQUIVO_INVALIDO');
  const {name,type,size} = file;
  if (typeof name !== 'string' || !name.trim() || name.length > 255 ||
      /[\\/\x00-\x1f\x7f-\x9f]/.test(name)) throw new TypeError('NOME_ARQUIVO_INVALIDO');
  if (typeof type !== 'string' || !Object.hasOwn(MIME_TYPES,type)) throw new TypeError('TIPO_NAO_PERMITIDO');
  if (!Number.isSafeInteger(size) || size < 1 || size > MAX_BYTES) throw new RangeError('TAMANHO_INVALIDO');
  return {name:name.trim(),type,size};
}
function makeObjectKey(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new TypeError('IDENTIFICADOR_INVALIDO');
  const {institutionId,deliveryId,type} = input;
  if (typeof institutionId !== 'string' || !UUID.test(institutionId) ||
      typeof deliveryId !== 'string' || !UUID.test(deliveryId) ||
      typeof type !== 'string' || !Object.hasOwn(MIME_TYPES,type))
    throw new TypeError('IDENTIFICADOR_INVALIDO');
  return `instituicoes/${institutionId}/entregas/${deliveryId}/${crypto.randomUUID()}${MIME_TYPES[type]}`;
}
module.exports={MIME_TYPES,MAX_BYTES,validateFile,makeObjectKey};
