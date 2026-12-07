import {notFound} from 'next/navigation';
import {inspectUnifiedAccount,inspectUnifiedToken} from '@/lib/instagram-auth';

export const dynamic='force-dynamic';
export const revalidate=0;

/** Read-only diagnostic. Vercel SSO protects previews; no database is used here. */
export default async function InstagramPreview(){
 if(process.env.VERCEL_ENV!=='preview')notFound();
 const appId=process.env.META_APP_ID,appSecret=process.env.META_APP_SECRET,accessToken=process.env.META_ACCESS_TOKEN,accountId=process.env.INSTAGRAM_ACCOUNT_ID;
 let result:Awaited<ReturnType<typeof inspectUnifiedToken>>|null=null;
 let account:Awaited<ReturnType<typeof inspectUnifiedAccount>>|null=null;
 let error='';
 if(!appId||!appSecret||!accessToken||!accountId)error='Faltan variables de entorno de Meta para este Preview.';
 else try {result=await inspectUnifiedToken({appId,appSecret},accessToken);if(result.valid)account=await inspectUnifiedAccount(accessToken,accountId)}catch{error='Meta no pudo verificar el token o la cuenta asignada.'}
 const expiry=(value:number|null|undefined)=>value===0?'Meta devolvió 0 (sin fecha de vencimiento indicada).':typeof value==='number'&&value>0?new Date(value*1000).toISOString():'Meta no informó este dato.';
 return <main style={{maxWidth:720,margin:'4rem auto',padding:'0 1.5rem',fontFamily:'sans-serif',lineHeight:1.6}}>
  <h1>ID Astral · Instagram</h1><p>Diagnóstico de solo lectura. No genera imágenes ni publica contenido.</p>
  {error&&<p role="alert">{error}</p>}
  {result&&<section><h2>Estado de conexión</h2><ul>
   <li>Token válido: {result.valid?'Sí':'No'}</li><li>Tipo informado: {result.type??'No informado'}</li>
   <li>Vencimiento: {expiry(result.expiresAt)}</li><li>Acceso a datos: {expiry(result.dataAccessExpiresAt)}</li>
   <li>Permiso instagram_basic: {result.scopes.includes('instagram_basic')?'Concedido':'No informado'}</li>
   <li>Permiso instagram_content_publish: {result.scopes.includes('instagram_content_publish')?'Concedido':'No informado'}</li>
   <li>Permiso business_management: {result.scopes.includes('business_management')?'Concedido':'No informado'}</li>
   <li>Cuenta asignada: {account?.account?`@${account.account.username} (${account.account.id})`:account?.moreAccounts?'No aparece en la primera página; requiere comprobación adicional':'No confirmada'}</li>
  </ul></section>}
  <p>La publicación y la automatización permanecen desactivadas.</p>
 </main>;
}
