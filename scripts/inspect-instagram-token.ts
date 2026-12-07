import {inspectUnifiedToken,inspectUnifiedAccount} from '../src/lib/instagram-auth';

async function main(){
 const appId=process.env.META_APP_ID,appSecret=process.env.META_APP_SECRET,accessToken=process.env.META_ACCESS_TOKEN,accountId=process.env.INSTAGRAM_ACCOUNT_ID;
 if(!appId||!appSecret||!accessToken||!accountId)throw Error('Missing META_APP_ID, META_APP_SECRET, META_ACCESS_TOKEN or INSTAGRAM_ACCOUNT_ID');
 const metadata=await inspectUnifiedToken({appId,appSecret},accessToken);
 const account=metadata.valid?await inspectUnifiedAccount(accessToken,accountId):null;
 console.log(JSON.stringify({valid:metadata.valid,type:metadata.type,expiresAt:metadata.expiresAt,dataAccessExpiresAt:metadata.dataAccessExpiresAt,requiredPermissions:{instagram_basic:metadata.scopes.includes('instagram_basic'),instagram_content_publish:metadata.scopes.includes('instagram_content_publish')},account},null,2));
}
main().catch(()=>{console.error('No se pudo verificar el token o los activos asignados.');process.exitCode=1});
