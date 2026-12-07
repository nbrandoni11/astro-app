import {test} from 'node:test';
import assert from 'node:assert/strict';
import {exchangeInstagramCode,instagramAuthorizationUrl,newOAuthState,inspectUnifiedToken,inspectUnifiedAccount,validOAuthState} from '../src/lib/instagram-auth';
test('Unified Login uses configuration ID and Graph Facebook token inspection',async()=>{
 const config={appId:'123',appSecret:'secret',configId:'456',redirectUri:'https://example.test/callback'};
 const state=newOAuthState();assert.ok(validOAuthState(state,state));assert.equal(validOAuthState(state,'bad'),false);
 const login=new URL(instagramAuthorizationUrl(config,state));assert.equal(login.searchParams.get('config_id'),'456');assert.equal(login.hostname,'www.facebook.com');
 let calls=0;const request:typeof fetch=async(input,init)=>{const u=new URL(String(input));assert.equal(u.hostname,'graph.facebook.com');calls++;
  if(calls===1){assert.equal(u.pathname,'/v27.0/oauth/access_token');return Response.json({access_token:'fake'})}
  assert.equal(u.pathname,'/v27.0/debug_token');assert.equal((init!.headers as Record<string,string>).Authorization,'Bearer 123|secret');return Response.json({data:{is_valid:true,app_id:'123',scopes:['instagram_basic','instagram_content_publish'],expires_at:123456}})};
 const token=await exchangeInstagramCode(config,'test-code',request);const metadata=await inspectUnifiedToken(config,token,request);
 assert.equal(metadata.valid,true);assert.equal(metadata.expiresAt,123456);assert.ok(metadata.scopes.includes('instagram_content_publish'));
});
test('reads the business and assigned Instagram account without publishing',async()=>{
 const request:typeof fetch=async(input,init)=>{assert.equal((init!.headers as Record<string,string>).Authorization,'Bearer fake');return String(input).includes('assigned_instagram_accounts')?Response.json({data:[{id:'1234',username:'account'}]}):Response.json({client_business_id:'5678'})};
 const result=await inspectUnifiedAccount('fake','1234',request);assert.equal(result.businessId,'5678');assert.equal(result.account?.id,'1234');
});
test('does not expose server errors or secrets',async()=>{
 await assert.rejects(()=>inspectUnifiedToken({appId:'123',appSecret:'secret'},'secret',async()=>Response.json({error:{message:'secret'}},{status:400})),/Meta authorization request failed/);
});
test('an invalid debugger result may omit scopes without masking the invalid state',async()=>{
 const metadata=await inspectUnifiedToken({appId:'123',appSecret:'secret'},'fake',async()=>Response.json({data:{app_id:'123',is_valid:false}}));
 assert.equal(metadata.valid,false);assert.deepEqual(metadata.scopes,[]);
});
