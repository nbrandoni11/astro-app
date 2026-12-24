import {randomBytes,timingSafeEqual} from 'node:crypto';
type Requester=(url:string,init?:RequestInit)=>Promise<Response>;
export type UnifiedConfig={appId:string;appSecret:string;configId:string;redirectUri:string};
export class MetaRequestError extends Error {constructor(public readonly code:number|null){super('Meta authorization request failed')}}
export function newOAuthState(){return randomBytes(32).toString('base64url')}
export function validOAuthState(actual:string,expected:string){const a=Buffer.from(actual),b=Buffer.from(expected);return a.length>0&&a.length===b.length&&timingSafeEqual(a,b)}
export function instagramAuthorizationUrl(config:Pick<UnifiedConfig,'appId'|'configId'|'redirectUri'>,state:string){
 if(!/^\d+$/.test(config.appId)||!/^\d+$/.test(config.configId)||!state||new URL(config.redirectUri).protocol!=='https:')throw Error('Invalid Unified Login configuration');
 const url=new URL('https://www.facebook.com/v27.0/dialog/oauth');
 url.search=new URLSearchParams({client_id:config.appId,config_id:config.configId,redirect_uri:config.redirectUri,response_type:'code',state}).toString();return url.toString();
}
async function getJson(request:Requester,url:string,headers?:HeadersInit){
 try{const response=await request(url,{headers,signal:AbortSignal.timeout(30000),cache:'no-store'});const data=await response.json();if(!response.ok||data.error)throw new MetaRequestError(typeof data?.error?.code==='number'?data.error.code:null);return data}
 catch(error){if(error instanceof MetaRequestError)throw error;throw new MetaRequestError(null)}
}
export async function exchangeInstagramCode(config:UnifiedConfig,code:string,request:Requester=fetch):Promise<string>{
 const url=new URL('https://graph.facebook.com/v27.0/oauth/access_token');
 url.search=new URLSearchParams({client_id:config.appId,client_secret:config.appSecret,redirect_uri:config.redirectUri,code}).toString();
 const result=await getJson(request,url.toString());
 if(typeof result.access_token!=='string'||!result.access_token)throw Error('Invalid Meta token response');return result.access_token;
}
export async function inspectUnifiedToken(config:Pick<UnifiedConfig,'appId'|'appSecret'>,accessToken:string,request:Requester=fetch){
 const url=new URL('https://graph.facebook.com/v27.0/debug_token');url.searchParams.set('input_token',accessToken);
 const result=await getJson(request,url.toString(),{Authorization:`Bearer ${config.appId}|${config.appSecret}`});const data=result.data;
 if(!data||typeof data.is_valid!=='boolean'||String(data.app_id)!==config.appId||(!Array.isArray(data.scopes)&&data.is_valid))throw Error('Invalid token metadata');
 return {valid:data.is_valid,appId:String(data.app_id),type:typeof data.type==='string'?data.type:null,scopes:Array.isArray(data.scopes)?data.scopes as string[]:[],expiresAt:typeof data.expires_at==='number'?data.expires_at:null,dataAccessExpiresAt:typeof data.data_access_expires_at==='number'?data.data_access_expires_at:null,granularScopes:Array.isArray(data.granular_scopes)?data.granular_scopes:[]};
}
export async function inspectUnifiedAccount(accessToken:string,accountId:string,request:Requester=fetch){
 if(!/^\d+$/.test(accountId))throw Error('Invalid Instagram account ID');
 const headers={Authorization:`Bearer ${accessToken}`};
 const business=await getJson(request,'https://graph.facebook.com/v27.0/me?fields=client_business_id',headers);
 const accounts=await getJson(request,'https://graph.facebook.com/v27.0/me/assigned_instagram_accounts?fields=id%2Cusername&limit=100',headers);
 if(!Array.isArray(accounts.data))throw Error('Invalid assigned accounts response');
 const found=accounts.data.find((x:any)=>String(x.id)===accountId);
 return {businessId:typeof business.client_business_id==='string'?business.client_business_id:null,account:found?{id:String(found.id),username:String(found.username??'')}:null,moreAccounts:!!accounts.paging?.next};
}
