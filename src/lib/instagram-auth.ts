import { randomBytes, timingSafeEqual } from 'node:crypto';
type Requester=(url:string,init?:RequestInit)=>Promise<Response>;
type OAuthConfig={appId:string;appSecret:string;redirectUri:string};
export type InstagramToken={accessToken:string;expiresIn:number};

export function newOAuthState():string {return randomBytes(32).toString('base64url')}
export function validOAuthState(actual:string,expected:string):boolean {
 const a=Buffer.from(actual),b=Buffer.from(expected);return a.length>0&&a.length===b.length&&timingSafeEqual(a,b);
}
export function instagramAuthorizationUrl(config:Pick<OAuthConfig,'appId'|'redirectUri'>,state:string):string {
 if(!/^\d+$/.test(config.appId)||!state||new URL(config.redirectUri).protocol!=='https:')throw new Error('Invalid Instagram OAuth configuration');
 const url=new URL('https://www.instagram.com/oauth/authorize');
 url.search=new URLSearchParams({client_id:config.appId,redirect_uri:config.redirectUri,response_type:'code',scope:'instagram_business_basic,instagram_business_content_publish',state}).toString();return url.toString();
}
async function json(request:Requester,url:string,init?:RequestInit):Promise<any>{
 try {const response=await request(url,{...init,signal:AbortSignal.timeout(30000)});const data=await response.json();if(!response.ok||data.error)throw Error();return data;}
 catch {throw new Error('Instagram authorization request failed');}
}
function token(data:any):InstagramToken {
 if(typeof data?.access_token!=='string'||!data.access_token||!Number.isFinite(data.expires_in)||data.expires_in<=0)throw new Error('Invalid Instagram token response');
 return {accessToken:data.access_token,expiresIn:data.expires_in};
}
export async function exchangeInstagramCode(config:OAuthConfig,code:string,request:Requester=fetch):Promise<InstagramToken & {userId:string}>{
 const form=new FormData();for(const [k,v] of Object.entries({client_id:config.appId,client_secret:config.appSecret,grant_type:'authorization_code',redirect_uri:config.redirectUri,code}))form.set(k,v);
 const result=await json(request,'https://api.instagram.com/oauth/access_token',{method:'POST',body:form});
 const entry=Array.isArray(result.data)&&result.data.length===1?result.data[0]:result;
 if(!entry?.access_token||!/^\d+$/.test(String(entry.user_id)))throw new Error('Invalid Instagram authorization response');
 const url=new URL('https://graph.instagram.com/access_token');url.search=new URLSearchParams({grant_type:'ig_exchange_token',client_secret:config.appSecret,access_token:entry.access_token}).toString();
 return {...token(await json(request,url.toString())),userId:String(entry.user_id)};
}
export async function refreshInstagramToken(accessToken:string,request:Requester=fetch):Promise<InstagramToken>{
 const url=new URL('https://graph.instagram.com/refresh_access_token');url.search=new URLSearchParams({grant_type:'ig_refresh_token',access_token:accessToken}).toString();
 return token(await json(request,url.toString()));
}
