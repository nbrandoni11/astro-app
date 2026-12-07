import {test} from 'node:test';
import assert from 'node:assert/strict';
import {classifyInstagramHealth,checkInstagramHealth} from '../src/lib/instagram-token-health';

const token={valid:true,appId:'123',type:'SYSTEM_USER',scopes:['instagram_basic','instagram_content_publish'],expiresAt:0,dataAccessExpiresAt:0,granularScopes:[]};
const account={businessId:'1',account:{id:'2',username:'test'},moreAccounts:false};
test('invalid token, missing permissions, and missing asset stop publishing',()=>{
 assert.equal(classifyInstagramHealth(token,account).status,'valid');
 assert.equal(classifyInstagramHealth({...token,valid:false},null).status,'invalid');
 assert.equal(classifyInstagramHealth({...token,expiresAt:1},account).status,'invalid');
 assert.equal(classifyInstagramHealth({...token,dataAccessExpiresAt:1},account).status,'invalid');
 assert.equal(classifyInstagramHealth({...token,scopes:['instagram_basic']},account).status,'invalid');
 assert.equal(classifyInstagramHealth(token,{...account,account:null}).status,'invalid');
 assert.equal(classifyInstagramHealth(token,{...account,account:null,moreAccounts:true}).status,'unverified');
});
test('ambiguous debugger credentials are unverified, network errors are not misreported as revocation',async()=>{
 const original=globalThis.fetch;
 try{
  globalThis.fetch=async()=>Response.json({error:{code:190,message:'secret'}},{status:400});
  assert.equal((await checkInstagramHealth('123','secret','fake','2')).status,'unverified');
  globalThis.fetch=async()=>{throw Error('offline')};
  await assert.rejects(()=>checkInstagramHealth('123','secret','fake','2'),/Meta authorization request failed/);
 }finally{globalThis.fetch=original}
});
