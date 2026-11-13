'use strict';
// Supabase Storage adapter for PROVIA REV.34. Credentials must remain server-side.
// Signed upload URLs are single-object capabilities and MUST only be issued after
// checking a verified user session, delivery permission and storing an upload ticket.
const { createClient } = require('@supabase/supabase-js');
const DEFAULT_BUCKET = 'provia-arquivos-dev';
function createSupabaseStorage(env = process.env) {
  const url = env.SUPABASE_STORAGE_URL;
  const key = env.SUPABASE_STORAGE_SECRET_KEY;
  const bucket = env.SUPABASE_STORAGE_BUCKET || DEFAULT_BUCKET;
  if (typeof url !== 'string' || !/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) ||
      typeof key !== 'string' || key.trim().length < 20 ||
      bucket !== DEFAULT_BUCKET) throw new Error('SUPABASE_STORAGE_NAO_CONFIGURADO');
  const client = createClient(url,key,{auth:{autoRefreshToken:false,persistSession:false}});
  const objects = client.storage.from(bucket);
  return {
    provider: 'SUPABASE_STORAGE',
    uploadExpiresInSeconds: null,
    async presignUpload({key: objectKey}) {
      const {data,error} = await objects.createSignedUploadUrl(objectKey,{upsert:false});
      if (error || !data?.signedUrl) throw new Error('STORAGE_ASSINATURA_UPLOAD_FALHOU');
      // Supabase controls the signature expiration. Do not advertise R2's 300s TTL.
      return data.signedUrl;
    },
    async presignDownload({key: objectKey}) {
      const {data,error} = await objects.createSignedUrl(objectKey,120);
      if (error || !data?.signedUrl) throw new Error('STORAGE_ASSINATURA_DOWNLOAD_FALHOU');
      return data.signedUrl;
    },
    async head({key: objectKey}) {
      // Object listing is privileged and must never be exposed to the browser.
      const slash = objectKey.lastIndexOf('/');
      if (slash < 1) throw new Error('CHAVE_INVALIDA');
      const {data,error} = await objects.list(objectKey.slice(0,slash),{search:objectKey.slice(slash+1),limit:100});
      if (error) throw new Error('STORAGE_CONSULTA_FALHOU');
      const found = data?.find(item=>item.name === objectKey.slice(slash+1));
      if (!found) throw new Error('ARQUIVO_NAO_ENCONTRADO');
      return {ContentLength:Number(found.metadata?.size),ContentType:found.metadata?.mimetype};
    },
    async remove({key: objectKey}) {
      const {data,error} = await objects.remove([objectKey]);
      if (error) throw new Error('STORAGE_EXCLUSAO_FALHOU');
      return data;
    }
  };
}
module.exports={createSupabaseStorage};
