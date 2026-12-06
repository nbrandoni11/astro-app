import {test} from 'node:test';
import assert from 'node:assert/strict';
import {exchangeInstagramCode,instagramAuthorizationUrl,newOAuthState,refreshInstagramToken,validOAuthState} from '../src/lib/instagram-auth';

test('Instagram Login exchanges and refreshes server-side without logging secrets',async()=>{
 const state=newOAuthState();assert.ok(validOAuthState(state,state));assert.equal(validOAuthState(state,'other'),false);
 const config={appId:'123',appSecret:'secret',redirectUri:'https://example.test/callback'};
 const url=new URL(instagramAuthorizationUrl(config,state));assert.equal(url.searchParams.get('scope'),'instagram_business_basic,instagram_business_content_publish');
 let call=0;const mock:typeof fetch=async(input,init)=>{
  const u=new URL(String(input));call++;
  if(call===1){assert.equal(u.hostname,'api.instagram.com');assert.equal((init!.body as FormData).get('grant_type'),'authorization_code');return Response.json({data:[{user_id:'12345',access_token:'short'}]})}
  if(call===2){assert.equal(u.searchParams.get('grant_type'),'ig_exchange_token');return Response.json({access_token:'long',expires_in:5184000})}
  assert.equal(u.searchParams.get('grant_type'),'ig_refresh_token');return Response.json({access_token:'renewed',expires_in:5184000});
 };
 const t=await exchangeInstagramCode(config,'code',mock);assert.equal(t.userId,'12345');assert.equal(t.accessToken,'long');
 assert.equal((await refreshInstagramToken(t.accessToken,mock)).accessToken,'renewed');
});

test('rejects malformed tokens without echoing API secrets',async()=>{
 const mock:typeof fetch=async()=>Response.json({error:{message:'secret'}} ,{status:400});
 await assert.rejects(()=>refreshInstagramToken('secret',mock),/Instagram authorization request failed/);
});
