import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { encryptInstagramToken, decryptInstagramToken } from '../src/lib/instagram-token-crypto';

test('encrypted tokens round-trip, vary, and reject tampering and wrong keys',()=>{
  const key=randomBytes(32).toString('base64');const a=encryptInstagramToken('example-secret',key);const b=encryptInstagramToken('example-secret',key);
  assert.notEqual(a,b);assert.ok(!a.includes('example-secret'));assert.equal(decryptInstagramToken(a,key),'example-secret');
  assert.throws(()=>decryptInstagramToken(a,randomBytes(32).toString('base64')));
  const parts=a.split('.');const bytes=Buffer.from(parts[3],'base64url');bytes[0]^=1;parts[3]=bytes.toString('base64url');
  assert.throws(()=>decryptInstagramToken(parts.join('.'),key));
  assert.throws(()=>encryptInstagramToken('x','bad'));
});
