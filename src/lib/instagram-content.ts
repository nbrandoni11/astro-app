import {randomUUID} from 'node:crypto';
import type {SupabaseClient} from '@supabase/supabase-js';
import {saveInstagramAssets,instagramSignedUrls} from './instagram-assets';
import {AssetError,claimableAsset,failedAssetUpdate} from './asset-retry';
import {loadRenderCheckpoint,saveRenderCheckpoint} from './render-checkpoint';
import {localDate} from './location-time';

export async function getSavedInstagramContent(db:SupabaseClient,date:string){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error('Fecha inválida');
 const {data:row,error}=await db.from('instagram_daily_content').select('assets_status,caption_override,horoscope').eq('content_date',date).eq('status','ready').single();
 if(error||row?.assets_status!=='ready')throw Error('Contenido guardado no disponible');
 if(row.horoscope?.date!==date)throw Error('Fecha del contenido no coincide');
 const raw=row.horoscope?.horoscope;const horoscope=typeof raw==='string'?JSON.parse(raw):raw;
 const caption=row.caption_override??horoscope?.caption;
 if(typeof caption!=='string'||!caption.trim())throw Error('Caption no disponible');
 return {date,caption,imageUrls:await instagramSignedUrls(db,date)};
}

/** Read one persisted daily horoscope and render its seven JPEGs at most once. */
export async function prepareInstagramContent(db:SupabaseClient,appUrl:string,cronSecret:string,request:typeof fetch=fetch,dateOverride?:string){
 const base=new URL(appUrl);
 if(base.protocol!=='https:'||!cronSecret)throw Error('Missing trusted application URL or cron secret');
 const headers={Authorization:`Bearer ${cronSecret}`};
 const date=dateOverride??localDate(new Date(),'America/Argentina/Buenos_Aires');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error('Fecha del contenido inválida');
 const {data:existing,error:existingError}=await db.from('instagram_daily_content').select('status').eq('content_date',date).maybeSingle();
 if(existingError)throw Error('Contenido diario no disponible');
 if(existing?.status!=='ready'){
  if(date!==localDate(new Date(),'America/Argentina/Buenos_Aires'))throw Error('Contenido histórico guardado no disponible');
  const generated=await request(new URL('/api/general-transits',base),{headers,cache:'no-store',signal:AbortSignal.timeout(180000)});
  if(!generated.ok)throw Error('No se pudo preparar el contenido diario');
  const body=await generated.json();if(body.date!==date)throw Error('Fecha del contenido inválida');
 }
 const {data:row,error}=await db.from('instagram_daily_content').select('assets_status,assets_claimed_at,assets_attempts,assets_retryable,assets_next_attempt_at,caption_override,horoscope').eq('content_date',date).eq('status','ready').single();
 if(error||!row)throw Error('Contenido diario no disponible');
 if(row.horoscope?.date!==date)throw Error('Fecha del contenido no coincide');
 if(row.assets_status!=='ready'){
  if(!claimableAsset(row))throw new AssetError('GENERAL_ASSET_NOT_RETRYABLE_OR_BUSY',false);
  const token=randomUUID();
  let query=db.from('instagram_daily_content').update({assets_status:'rendering',assets_claim_token:token,assets_claimed_at:new Date().toISOString(),assets_attempts:Number(row.assets_attempts??0)+1,assets_error_code:null}).eq('content_date',date).eq('assets_status',row.assets_status).eq('assets_attempts',Number(row.assets_attempts??0));
  if(row.assets_status==='rendering')query=query.eq('assets_claimed_at',row.assets_claimed_at);
  const {data:claim,error:claimError}=await query.select('content_date').maybeSingle();
  if(claimError||!claim)throw Error('Imágenes en preparación');
  try{
   const checkpoint=date+'/general-render.zip';
   let bytes=await loadRenderCheckpoint(db,checkpoint);
   if(!bytes){
    const images=await request(new URL('/api/generate-daily-images?type=all&date='+date,base),{headers,cache:'no-store',signal:AbortSignal.timeout(240000)});
    if(!images.ok)throw new AssetError('GENERAL_RENDER_HTTP_'+images.status,images.status===429||images.status>=500);
    bytes=new Uint8Array(await images.arrayBuffer());await saveRenderCheckpoint(db,checkpoint,bytes);
   }
   const {data:lease}=await db.from('instagram_daily_content').select('content_date').eq('content_date',date).eq('assets_claim_token',token).eq('assets_status','rendering').maybeSingle();
   if(!lease)throw Error('Reserva de imágenes vencida');
   await saveInstagramAssets(db,date,bytes);
   const {data:saved,error:saveError}=await db.from('instagram_daily_content').update({assets_status:'ready',assets_error_code:null,assets_next_attempt_at:null}).eq('content_date',date).eq('assets_claim_token',token).select('content_date').maybeSingle();
   if(saveError||!saved)throw Error('No se pudo guardar el estado de imágenes');
  }catch(e){await db.from('instagram_daily_content').update(failedAssetUpdate(e)).eq('content_date',date).eq('assets_claim_token',token);throw e}
 }
 return getSavedInstagramContent(db,date);
}
