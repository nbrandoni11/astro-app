import {randomUUID} from 'node:crypto';
import type {SupabaseClient} from '@supabase/supabase-js';
import {inspectCombined,mergeCombinedRepair,parseCombinedZodiac} from './zodiac-combined';
import {renderZodiacBatch} from './zodiac-cloud-render';
import {saveZodiacAssets,zodiacSignedUrls,zodiacImageNames} from './zodiac-assets';
import {AssetError,claimableAsset,failedAssetUpdate} from './asset-retry';
import {loadRenderCheckpoint,saveRenderCheckpoint} from './render-checkpoint';
import JSZip from 'jszip';

const canonical=(value:any):string=>JSON.stringify(value,(_key,value)=>value && typeof value==='object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b))) : value);

/** Always recheck saved raw references and captions before consuming prepared assets. */
export function validatedSavedZodiac(payload:any){
 const raw=payload?.generation_raw;
 if(!raw||typeof raw.output_text!=='string'||!Array.isArray(raw.sky)||!Array.isArray(raw.aspects))throw Error('Zodiac data not ready');
 let output=raw.output_text;
 if(typeof payload.generation_repair?.output_text==='string'){
  const inspection=inspectCombined(output,raw.sky,raw.aspects);
  try{output=mergeCombinedRepair(inspection.fields,inspection.errors,payload.generation_repair.output_text)}catch{/* Fall back to the untouched original. */}
 }
 if(payload.zodiac_status!=='ready'){parseCombinedZodiac(output,raw.sky,raw.aspects);throw Error('Zodiac data not ready');}
 const validated=parseCombinedZodiac(output,raw.sky,raw.aspects);
 if(canonical(payload.zodiac)!==canonical(validated))throw Error('Zodiac data mismatch');
 return validated;
}
export async function prepareZodiacAssets(db:SupabaseClient,date:string,browserPath?:string){
 const {data:row,error}=await db.from('instagram_daily_content').select('horoscope').eq('content_date',date).eq('status','ready').single();
 if(error||!row||row.horoscope?.date!==date)throw Error('Daily content not ready');const zodiac=validatedSavedZodiac(row.horoscope);
 const {error:insertError}=await db.from('instagram_zodiac_publications').upsert({content_date:date},{onConflict:'content_date',ignoreDuplicates:true});if(insertError)throw Error('Cannot initialize zodiac content');
 const {data:current,error:readError}=await db.from('instagram_zodiac_publications').select('assets_status,assets_claimed_at,assets_attempts,assets_retryable,assets_next_attempt_at').eq('content_date',date).single();if(readError||!current)throw Error('Cannot read zodiac status');
 if(current.assets_status==='ready')return;
 if(!claimableAsset(current))throw new AssetError('ZODIAC_ASSET_NOT_RETRYABLE_OR_BUSY',false);
 const token=randomUUID();let query=db.from('instagram_zodiac_publications').update({assets_status:'rendering',assets_claim_token:token,assets_claimed_at:new Date().toISOString(),assets_attempts:Number(current.assets_attempts??0)+1,assets_error_code:null}).eq('content_date',date).eq('assets_status',current.assets_status).eq('assets_attempts',Number(current.assets_attempts??0));
 if(current.assets_status==='rendering')query=query.eq('assets_claimed_at',current.assets_claimed_at);
 const {data:claim,error:claimError}=await query.select('content_date').maybeSingle();if(claimError||!claim)throw Error('Cannot claim zodiac rendering');
 try{
  const checkpoint=date+'/zodiac/render-batch.zip';let bytes=await loadRenderCheckpoint(db,checkpoint);let images:Uint8Array[];
  if(bytes){const zip=await JSZip.loadAsync(bytes);images=[];for(const name of zodiacImageNames){const entry=zip.file(name);if(!entry)throw new AssetError('ZODIAC_CHECKPOINT_INVALID',false);images.push(await entry.async('uint8array'))}}
  else{images=await renderZodiacBatch({date,caption:zodiac.caption,signs:zodiac.signs},browserPath);const zip=new JSZip();for(let i=0;i<images.length;i++)zip.file(zodiacImageNames[i],images[i]);bytes=await zip.generateAsync({type:'uint8array'});await saveRenderCheckpoint(db,checkpoint,bytes)}
  const {data:lease}=await db.from('instagram_zodiac_publications').select('content_date').eq('content_date',date).eq('assets_status','rendering').eq('assets_claim_token',token).maybeSingle();if(!lease)throw Error('Zodiac render lease lost');
  await saveZodiacAssets(db,date,images);
  const {data:saved,error:saveError}=await db.from('instagram_zodiac_publications').update({assets_status:'ready',assets_error_code:null,assets_next_attempt_at:null}).eq('content_date',date).eq('assets_status','rendering').eq('assets_claim_token',token).select('content_date').maybeSingle();if(saveError||!saved)throw Error('Cannot mark zodiac ready');
 }catch(error){await db.from('instagram_zodiac_publications').update(failedAssetUpdate(error)).eq('content_date',date).eq('assets_status','rendering').eq('assets_claim_token',token);throw error}
}
export async function getSavedZodiac(db:SupabaseClient,date:string){
 const {data:row,error}=await db.from('instagram_daily_content').select('horoscope').eq('content_date',date).eq('status','ready').single();if(error||!row||row.horoscope?.date!==date)throw Error('Daily content not ready');
 const zodiac=validatedSavedZodiac(row.horoscope);
 const {data:state,error:stateError}=await db.from('instagram_zodiac_publications').select('assets_status').eq('content_date',date).single();if(stateError||state?.assets_status!=='ready')throw Error('Zodiac images not ready');
 return {date,caption:zodiac.caption,imageUrls:await zodiacSignedUrls(db,date)};
}
