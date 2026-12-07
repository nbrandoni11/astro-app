import {NextResponse} from 'next/server';
import {isInstagramAdmin,sameApplicationOrigin} from '@/lib/instagram-admin';
import {supabaseAdmin} from '@/lib/supabase-admin';
import {validTimezone,localDate} from '@/lib/location-time';
import {prepareInstagramContent} from '@/lib/instagram-content';
import {runInstagramWorker} from '@/lib/instagram-worker';
import {inspectUnifiedToken,inspectUnifiedAccount} from '@/lib/instagram-auth';

export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=300;
const result=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'no-store'}});
export async function GET(){
 if(!await isInstagramAdmin())return result({error:'No autorizado'},403);
 try{
  const date=localDate(new Date(),'America/Argentina/Buenos_Aires');
  const [s,c,h]=await Promise.all([
   supabaseAdmin.from('instagram_settings').select('enabled,publish_time,timezone,connection_status,connection_checked_at').eq('id',true).single(),
   supabaseAdmin.from('instagram_daily_content').select('status,horoscope,caption_override,assets_status').eq('content_date',date).maybeSingle(),
   supabaseAdmin.from('instagram_publications').select('content_date,status,attempts,media_id,last_error,updated_at').order('content_date',{ascending:false}).limit(30),
  ]);
  if(s.error||c.error||h.error)throw Error('db');
  const raw=c.data?.horoscope?.horoscope;const horoscope=typeof raw==='string'?JSON.parse(raw):raw;
  return result({date,settings:s.data,caption:c.data?.caption_override??horoscope?.caption??'',assetsReady:c.data?.assets_status==='ready',history:h.data??[],publishApproved:process.env.INSTAGRAM_PUBLISH_APPROVED==='true'&&process.env.VERCEL_ENV==='production'});
 }catch{return result({error:'No se pudo consultar Instagram'},500)}
}
export async function POST(request:Request){
 if(!await isInstagramAdmin()||!sameApplicationOrigin(request))return result({error:'No autorizado'},403);
 try{
  const input=await request.json();
  if(process.env.VERCEL_ENV==='preview' && !['prepare','caption'].includes(input.action))return result({error:'Acción deshabilitada en Preview'},403);
  if(input.action==='settings'){
   if(typeof input.enabled!=='boolean'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(input.time)||!validTimezone(input.timezone))return result({error:'Configuración inválida'},400);
   const {error}=await supabaseAdmin.from('instagram_settings').update({enabled:input.enabled,publish_time:input.time,timezone:input.timezone,updated_at:new Date().toISOString()}).eq('id',true);if(error)throw error;
   return result({ok:true});
  }
  if(input.action==='caption'){
   if(typeof input.caption!=='string'||!input.caption.trim()||Array.from(input.caption).length>2200)return result({error:'Caption inválido'},400);
   const date=localDate(new Date(),'America/Argentina/Buenos_Aires');
   const {data,error}=await supabaseAdmin.from('instagram_daily_content').update({caption_override:input.caption.trim()}).eq('content_date',date).eq('status','ready').select('content_date').maybeSingle();if(error||!data)throw Error('No existe contenido para hoy');return result({ok:true});
  }
  if(input.action==='prepare'){
   if(!process.env.CRON_SECRET)throw Error('Falta configuración');
   if(process.env.VERCEL_ENV==='preview'){
    const {GET:generate}=await import('@/app/api/general-transits/route');
    const {GET:render}=await import('@/app/api/generate-daily-images/route');
    const base=`https://${process.env.VERCEL_URL}`;
    const internal:typeof fetch=async (url,init)=>{
     const req=new Request(url,init);const path=new URL(req.url).pathname;
     if(path==='/api/general-transits')return generate(req);
     if(path==='/api/generate-daily-images')return render(req);
     throw Error('Ruta interna no permitida');
    };
    const prepared=await prepareInstagramContent(supabaseAdmin,base,process.env.CRON_SECRET,internal);
    for(const url of prepared.imageUrls){
     const image=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(15000)});
     if(!image.ok||!image.headers.get('content-type')?.toLowerCase().startsWith('image/jpeg'))throw Error('Imagen firmada no accesible');
     const bytes=new Uint8Array(await image.arrayBuffer());
     if(bytes.length<4||bytes[0]!==0xff||bytes[1]!==0xd8)throw Error('Imagen firmada inválida');
    }
   }else{
    if(!process.env.APP_URL)throw Error('Falta configuración');
    await prepareInstagramContent(supabaseAdmin,process.env.APP_URL,process.env.CRON_SECRET);
   }
   return result({ok:true});
  }
  if(input.action==='publish'){
   if(input.date!==undefined&&(typeof input.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(input.date)))return result({error:'Fecha inválida'},400);
   return result(await runInstagramWorker({manual:true,date:input.date}));
  }
  if(input.action==='diagnose'){
   const appId=process.env.META_APP_ID,appSecret=process.env.META_APP_SECRET,accessToken=process.env.META_ACCESS_TOKEN,accountId=process.env.INSTAGRAM_ACCOUNT_ID;
   if(!appId||!appSecret||!accessToken||!accountId)return result({error:'Meta no configurado'},400);
   const token=await inspectUnifiedToken({appId,appSecret},accessToken);const account=token.valid?await inspectUnifiedAccount(accessToken,accountId):null;
   return result({valid:token.valid,type:token.type,expiresAt:token.expiresAt,dataAccessExpiresAt:token.dataAccessExpiresAt,permissions:{basic:token.scopes.includes('instagram_basic'),publish:token.scopes.includes('instagram_content_publish')},account:account?.account??null,moreAccounts:account?.moreAccounts??false});
  }
  return result({error:'Acción desconocida'},400);
 }catch{console.error('[instagram-admin] request failed');return result({error:'No se pudo completar la operación'},500)}
}
