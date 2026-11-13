'use strict';
// Adaptador S3 compatível com Cloudflare R2; credenciais exclusivamente no servidor.
const { S3Client, PutObjectCommand, GetObjectCommand, HeadObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
function createR2Storage(env=process.env) {
  const {R2_ACCOUNT_ID,R2_ACCESS_KEY_ID,R2_SECRET_ACCESS_KEY,R2_BUCKET}=env;
  if (![R2_ACCOUNT_ID,R2_ACCESS_KEY_ID,R2_SECRET_ACCESS_KEY,R2_BUCKET].every(x=>typeof x==='string' && x.trim())) {
    throw new Error('R2_NAO_CONFIGURADO');
  }
  if (!/^[a-f0-9]{32}$/i.test(R2_ACCOUNT_ID) || !/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(R2_BUCKET))
    throw new Error('R2_CONFIGURACAO_INVALIDA');
  const client=new S3Client({
    region:'auto',
    endpoint:`https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials:{accessKeyId:R2_ACCESS_KEY_ID,secretAccessKey:R2_SECRET_ACCESS_KEY},
    forcePathStyle:true
  });
  return {
    async presignUpload({key,type,size}) {
      const command=new PutObjectCommand({Bucket:R2_BUCKET,Key:key,ContentType:type,ContentLength:size});
      return getSignedUrl(client,command,{expiresIn:300});
    },
    async presignDownload({key}) {
      return getSignedUrl(client,new GetObjectCommand({Bucket:R2_BUCKET,Key:key}),{expiresIn:120});
    },
    async head({key}) {
      return client.send(new HeadObjectCommand({Bucket:R2_BUCKET,Key:key}));
    },
    async remove({key}) {
      return client.send(new DeleteObjectCommand({Bucket:R2_BUCKET,Key:key}));
    }
  };
}
module.exports={createR2Storage};
