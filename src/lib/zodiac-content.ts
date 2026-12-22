import {randomUUID} from 'node:crypto';
import type {SupabaseClient} from '@supabase/supabase-js';
import {parseCombinedResponse} from './zodiac-combined';
import {renderZodiacBatch} from './zodiac-cloud-render';
import {saveZodiacAssets,zodiacSignedUrls} from './zodiac-assets';

const canonical=(value:any):string=>JSON.stringify(value,(_key,value)=>value && typeof value==='object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b))) : value);

/** Always recheck saved raw references and captions before consuming prepared assets. */
export function validatedSavedZodiac(payload:any){
 const raw=payload?.generation_raw;
 if(!raw||typeof raw.output_text!=='string'||!Array.isArray(raw.sky)||!Array.isArray(raw.aspects))throw Error('Zodiac data not ready');
 if(payload.zodiac_status!=='ready'){parseCombinedResponse(raw.output_text,raw.sky,raw.aspects);throw Error('Zodiac data not ready');}
 const validated=parseCombinedResponse(raw.output_text,raw.sky,raw.aspects).zodiac;
 if(canonical(payload.zodiac)!==canonical(validated))throw Error('Zodiac data mismatch');
 return validated;
}
export async function prepareZodiacAssets(db:SupabaseClient,date:string,browserPath?:string){
 const {data:row,error}=await db.from('instagram_daily_content').select('horoscope').eq('content_date',date).eq('status','ready').single();
 if(error||!row)throw Error('Daily content not ready');const zodiac=validatedSavedZodiac(row.horoscope);
 const {error:insertError}=await db.from('instagram_zodiac_publications').upsert({content_date:date},{onConflict:'content_date',ignoreDuplicates:true});if(insertError)throw Error('Cannot initialize zodiac content');
 const {data:current,error:readError}=await db.from('instagram_zodiac_publications').select('assets_status,assets_claimed_at').eq('content_date',date).single();if(readError||!current)throw Error('Cannot read zodiac status');
 if(current.assets_status==='ready')return;
 if(current.assets_status==='rendering'&&Date.parse(current.assets_claimed_at)>Date.now()-20*60*1000)throw Error('Zodiac rendering in progress');
 const token=randomUUID();let query=db.from('instagram_zodiac_publications').update({assets_status:'rendering',assets_claim_token:token,assets_claimed_at:new Date().toISOString()}).eq('content_date',date).eq('assets_status',current.assets_status);
 if(current.assets_status==='rendering')query=query.eq('assets_claimed_at',current.assets_claimed_at);
 const {data:claim,error:claimError}=await query.select('content_date').maybeSingle();if(claimError||!claim)throw Error('Cannot claim zodiac rendering');
 try{
  const images=await renderZodiacBatch({date,caption:zodiac.caption,signs:zodiac.signs},browserPath);
  const {data:lease}=await db.from('instagram_zodiac_publications').select('content_date').eq('content_date',date).eq('assets_status','rendering').eq('assets_claim_token',token).maybeSingle();if(!lease)throw Error('Zodiac render lease lost');
  await saveZodiacAssets(db,date,images);
  const {data:saved,error:saveError}=await db.from('instagram_zodiac_publications').update({assets_status:'ready'}).eq('content_date',date).eq('assets_status','rendering').eq('assets_claim_token',token).select('content_date').maybeSingle();if(saveError||!saved)throw Error('Cannot mark zodiac ready');
 }catch(error){await db.from('instagram_zodiac_publications').update({assets_status:'failed'}).eq('content_date',date).eq('assets_status','rendering').eq('assets_claim_token',token);throw error}
}
export async function getSavedZodiac(db:SupabaseClient,date:string){
 const {data:row,error}=await db.from('instagram_daily_content').select('horoscope').eq('content_date',date).eq('status','ready').single();if(error||!row)throw Error('Daily content not ready');
 const zodiac=validatedSavedZodiac(row.horoscope);
 const {data:state,error:stateError}=await db.from('instagram_zodiac_publications').select('assets_status').eq('content_date',date).single();if(stateError||state?.assets_status!=='ready')throw Error('Zodiac images not ready');
 return {date,caption:zodiac.caption,imageUrls:await zodiacSignedUrls(db,date)};
}
