'use strict';

const {types}=require('node:util');

const MAX_ROWS=10000;
const MAX_REQUIRED_FIELDS=256;
const MAX_PROTOTYPE_DEPTH=64;

function hasSafePrototypeChain(value) {
  let current=value;
  let depth=0;

  while (current!==null) {
    if (types.isProxy(current) ||
        depth>=MAX_PROTOTYPE_DEPTH) {
      return false;
    }

    current=Object.getPrototypeOf(current);
    depth++;
  }

  return true;
}

function hasInheritedProperty(object,key) {
  let current=Object.getPrototypeOf(object);

  while (current!==null) {
    if (Object.getOwnPropertyDescriptor(current,key)) {
      return true;
    }

    current=Object.getPrototypeOf(current);
  }

  return false;
}

const ALLOWED_COMMANDS=new Set([
  'SELECT',
  'INSERT',
  'UPDATE',
  'DELETE',
  'BEGIN',
  'COMMIT',
  'ROLLBACK',
  'SET'
]);

const TRANSACTION_COMMANDS=new Set([
  'BEGIN',
  'COMMIT',
  'ROLLBACK',
  'SET'
]);

function isRecord(value) {
  return value!==null &&
    typeof value==='object' &&
    !types.isProxy(value) &&
    !Array.isArray(value) &&
    hasSafePrototypeChain(value);
}

function isSafeArray(value) {
  return value!==null &&
    typeof value==='object' &&
    !types.isProxy(value) &&
    Array.isArray(value) &&
    hasSafePrototypeChain(value);
}

function ownDataDescriptor(object,key) {
  if (!isRecord(object) && !isSafeArray(object)) {
    return undefined;
  }

  const descriptor=Object.getOwnPropertyDescriptor(
    object,key
  );

  return descriptor &&
    Object.hasOwn(descriptor,'value')
    ? descriptor
    : undefined;
}

function hasOwnData(object,key) {
  return ownDataDescriptor(object,key)!==undefined;
}

function ownDataValue(object,key) {
  return ownDataDescriptor(object,key)?.value;
}

function isDenseArray(value,expectedLength) {
  if (!isSafeArray(value)) return false;

  const length=ownDataValue(value,'length');

  if (!Number.isSafeInteger(length) || length<0) {
    return false;
  }

  if (expectedLength!==undefined &&
      length!==expectedLength) {
    return false;
  }

  for (let index=0;index<length;index++) {
    if (!hasOwnData(value,String(index))) {
      return false;
    }
  }

  return true;
}

function hasRequiredFields(row,fields) {
  if (!isRecord(row)) return false;

  for (let index=0;index<fields.length;index++) {
    const field=ownDataValue(fields,String(index));

    if (!hasOwnData(row,field)) {
      return false;
    }
  }

  return true;
}

function readRequiredFields(options) {
  if (!Object.hasOwn(options,'requiredFields')) {
    return hasInheritedProperty(options,'requiredFields')
      ? null
      : [];
  }

  if (!hasOwnData(options,'requiredFields')) {
    return null;
  }

  const fields=ownDataValue(options,'requiredFields');

  if (!isSafeArray(fields) ||
      fields.length>MAX_REQUIRED_FIELDS ||
      !isDenseArray(fields)) {
    return null;
  }

  const normalized=[];
  const seen=new Set();

  for (let index=0;index<fields.length;index++) {
    const field=ownDataValue(fields,String(index));

    if (typeof field!=='string' ||
        field.length===0 ||
        field.trim()!==field ||
        seen.has(field)) {
      return null;
    }

    seen.add(field);
    normalized.push(field);
  }

  return normalized;
}

function isValidSqlResult(result,options) {
  try {
    if (!isRecord(result) || !isRecord(options)) {
      return false;
    }

    if (!hasOwnData(options,'command') ||
        !hasOwnData(options,'rowCount')) {
      return false;
    }

    const command=ownDataValue(options,'command');
    const rowCount=ownDataValue(options,'rowCount');
    const requiredFields=readRequiredFields(options);

    let returning=true;

    if (Object.hasOwn(options,'returning')) {
      if (!hasOwnData(options,'returning')) {
        return false;
      }

      returning=ownDataValue(options,'returning');

      if (typeof returning!=='boolean') {
        return false;
      }
    } else if (hasInheritedProperty(options,'returning')) {
      return false;
    }

    if (!ALLOWED_COMMANDS.has(command) ||
        requiredFields===null) {
      return false;
    }

    const isTransaction=
      TRANSACTION_COMMANDS.has(command);

    if (isTransaction) {
      if (rowCount!==null ||
          requiredFields.length!==0 ||
          !returning) {
        return false;
      }
    } else if (
      !Number.isSafeInteger(rowCount) ||
      rowCount<0 ||
      rowCount>MAX_ROWS
    ) {
      return false;
    }

    if (!returning &&
        (command==='SELECT' ||
         requiredFields.length!==0)) {
      return false;
    }

    if (!hasRequiredFields(result,[
      'command','rowCount','rows'
    ])) {
      return false;
    }

    if (ownDataValue(result,'command')!==command ||
        ownDataValue(result,'rowCount')!==rowCount) {
      return false;
    }

    const rows=ownDataValue(result,'rows');
    const expectedLength=
      isTransaction || !returning ? 0 : rowCount;

    if (!isDenseArray(rows,expectedLength)) {
      return false;
    }

    for (let index=0;index<expectedLength;index++) {
      const row=ownDataValue(rows,String(index));

      if (!hasRequiredFields(row,requiredFields)) {
        return false;
      }
    }

    return true;
  } catch {
    return false;
  }
}

function assertSqlResult(result,options) {
  if (!isValidSqlResult(result,options)) {
    throw new Error('RETORNO_SQL_INVALIDO');
  }

  return result;
}

module.exports=Object.freeze({
  isValidSqlResult,
  assertSqlResult
});
