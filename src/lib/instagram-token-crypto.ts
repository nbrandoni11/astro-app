import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

// Keep the 32-byte base64 key exclusively in the deployment's server-side secret store.
function keyBytes(key: string): Buffer {
  const bytes=Buffer.from(key,'base64');
  if(bytes.length!==32 || bytes.toString('base64')!==key)throw new Error('Instagram token encryption key must be 32 bytes in canonical base64');
  return bytes;
}

export function encryptInstagramToken(token: string, key: string): string {
  if(!token)throw new Error('Empty token');
  const iv=randomBytes(12), cipher=createCipheriv('aes-256-gcm',keyBytes(key),iv);
  cipher.setAAD(Buffer.from('id-astral-instagram-token-v1'));
  const ciphertext=Buffer.concat([cipher.update(token,'utf8'),cipher.final()]);
  return ['v1',iv.toString('base64url'),cipher.getAuthTag().toString('base64url'),ciphertext.toString('base64url')].join('.');
}

export function decryptInstagramToken(envelope: string, key: string): string {
  const [version,iv,tag,ciphertext,...extra]=envelope.split('.');
  if(version!=='v1'||!iv||!tag||!ciphertext||extra.length)throw new Error('Invalid token envelope');
  const decipher=createDecipheriv('aes-256-gcm',keyBytes(key),Buffer.from(iv,'base64url'));
  decipher.setAAD(Buffer.from('id-astral-instagram-token-v1'));
  decipher.setAuthTag(Buffer.from(tag,'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(ciphertext,'base64url')),decipher.final()]).toString('utf8');
}
