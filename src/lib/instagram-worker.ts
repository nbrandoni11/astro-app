import {supabaseAdmin} from './supabase-admin';
import {instagramDue} from './instagram-schedule';
import {prepareInstagramContent,getSavedInstagramContent} from './instagram-content';
import {InstagramClient,publishCarousel} from './instagram-publisher';
import {InstagramPublicationStore} from './instagram-store';
import {checkInstagramHealth} from './instagram-token-health';
import {localDate} from './location-time';

/** This function cannot submit to Meta unless an explicit server-side approval is set. */
export async function runInstagramWorker(options:{manual?:boolean;bypassSchedule?:boolean;now?:Date;date?:string;request?:typeof fetch}={}){
 if(process.env.INSTAGRAM_PUBLISH_APPROVED!=='true'||process.env.VERCEL_ENV!=='production')return {status:'disabled'} as const;
 const started=Date.now();const durations:Record<string,number>={};
 const deadline=Date.now()+240000;
 const {data:settings,error}=await supabaseAdmin.from('instagram_settings').select('enabled,publish_time,timezone').eq('id',true).single();
 if(error||!settings)throw Error('No se pudo consultar la configuración');
 if(!options.manual&&!options.bypassSchedule&&!instagramDue(settings,options.now??new Date()))return {status:'not_due'} as const;
 if(options.bypassSchedule && !settings.enabled)return {status:'disabled'} as const;
 const appUrl=process.env.APP_URL,secret=process.env.CRON_SECRET,token=process.env.META_ACCESS_TOKEN,account=process.env.INSTAGRAM_ACCOUNT_ID,appId=process.env.META_APP_ID,appSecret=process.env.META_APP_SECRET;
 if(!appUrl||!secret||!token||!account||!appId||!appSecret)throw Error('Falta configuración del publicador');
 const health=await checkInstagramHealth(appId,appSecret,token,account);
 const {error:healthError}=await supabaseAdmin.from('instagram_settings').update({connection_status:health.status,connection_checked_at:new Date().toISOString()}).eq('id',true);
 if(healthError)throw Error('No se pudo registrar el estado de conexión');
 if(health.status!=='valid')return {status:'connection_'+health.status,reason:health.reason} as const;
 const date=options.manual&&options.date?options.date:localDate(options.now??new Date(),'America/Argentina/Buenos_Aires');
 const {data:existing,error:existingError}=await supabaseAdmin.from('instagram_daily_content').select('status,assets_status').eq('content_date',date).maybeSingle();
 if(existingError)throw Error('No se pudo consultar el lote');
 if(existing?.status!=='ready'||existing.assets_status!=='ready'){
  if(options.manual)throw Error('Contenido guardado no disponible');
  await prepareInstagramContent(supabaseAdmin,appUrl,secret,options.request);
  return {status:'prepared'} as const;
 }
 const content=await getSavedInstagramContent(supabaseAdmin,date);
 if(options.manual){
  const start=Date.now();
  for(const url of content.imageUrls){
   const response=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(15000)});
   if(!response.ok||!response.headers.get('content-type')?.toLowerCase().startsWith('image/jpeg'))throw Error('Imagen firmada no accesible');
   const bytes=new Uint8Array(await response.arrayBuffer());
   if(bytes.length<4||bytes[0]!==0xff||bytes[1]!==0xd8)throw Error('Imagen firmada inválida');
  }
  durations.signed_image_verification_ms=Date.now()-start;
 }
 const store=new InstagramPublicationStore(supabaseAdmin,!!options.manual);
 const timedRequest:typeof fetch=async(input,init)=>{
  const start=Date.now();const path=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url).pathname;
  const phase=path.endsWith('/media_publish')?'publish':path.endsWith('/media')?'create_container':'container_status';
  try{return await fetch(input,init)}finally{durations[phase+'_ms']=(durations[phase+'_ms']??0)+(Date.now()-start)}
 };
 const client=new InstagramClient(token,account,undefined,timedRequest);
 const status=await publishCarousel(client,store,content.date,content.imageUrls,content.caption,deadline);
 if(status==='failed'&&/\((190|102)\)$/.test(store.lastError??'')){
  const {error}=await supabaseAdmin.from('instagram_settings').update({connection_status:'invalid',connection_checked_at:new Date().toISOString()}).eq('id',true);
  if(error)throw Error('No se pudo registrar la pérdida de conexión');
 }
 durations.total_ms=Date.now()-started;
 console.info('[instagram] stage durations',durations);
 return {status,date:content.date,durations};
}

