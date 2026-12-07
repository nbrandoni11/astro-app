import {inspectUnifiedAccount,inspectUnifiedToken,MetaRequestError} from './instagram-auth';
type TokenResult=Awaited<ReturnType<typeof inspectUnifiedToken>>;
type AccountResult=Awaited<ReturnType<typeof inspectUnifiedAccount>>;
export type ConnectionHealth={status:'valid'|'invalid'|'unverified';reason:string};

/** Unknown or failed network checks are never treated as a valid connection. */
export function classifyInstagramHealth(token:TokenResult,account:AccountResult|null):ConnectionHealth {
 if(!token.valid)return {status:'invalid',reason:'El token no es válido; volver a conectar Meta.'};
 const now=Math.floor(Date.now()/1000);
 if((token.expiresAt!==null&&token.expiresAt>0&&token.expiresAt<=now)||(token.dataAccessExpiresAt!==null&&token.dataAccessExpiresAt>0&&token.dataAccessExpiresAt<=now))return {status:'invalid',reason:'La autorización venció; volver a conectar Meta.'};
 if(!token.scopes.includes('instagram_basic')||!token.scopes.includes('instagram_content_publish'))return {status:'invalid',reason:'Faltan permisos de Instagram; revisar autorización en Meta.'};
 if(!account)return {status:'unverified',reason:'No se pudo verificar la cuenta asignada.'};
 if(!account.account)return account.moreAccounts?{status:'unverified',reason:'La cuenta no aparece en la primera página de activos.'}:{status:'invalid',reason:'La cuenta no está asignada al token; volver a conectar Meta.'};
 return {status:'valid',reason:'Conexión verificada.'};
}

export async function checkInstagramHealth(appId:string,appSecret:string,token:string,accountId:string):Promise<ConnectionHealth>{
 let result:TokenResult;
 try{
  result=await inspectUnifiedToken({appId,appSecret},token);
 }catch(error){
  if(error instanceof MetaRequestError&&(error.code===190||error.code===102))return {status:'unverified',reason:'No se pudo verificar el token ni la credencial de aplicación.'};
  throw error;
 }
 const preflight=classifyInstagramHealth(result,null);
 if(preflight.status==='invalid')return preflight;
 try{return classifyInstagramHealth(result,await inspectUnifiedAccount(token,accountId));}
 catch(error){if(error instanceof MetaRequestError&&(error.code===190||error.code===102))return {status:'invalid',reason:'El token no es válido; volver a conectar Meta.'};throw error}
}
