import type {SupabaseClient} from '@supabase/supabase-js';
import {parseCombinedResponse} from './zodiac-combined';
import {validatedSavedZodiac} from './zodiac-content';
/** Revalidate saved output only; no model calls, rendering or publication. */
export async function recoverSavedZodiac(db:SupabaseClient,date:string){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error('Invalid recovery date');
 const {data:general,error:generalError}=await db.from('instagram_publications').select('status').eq('content_date',date).maybeSingle();
 if(generalError||general?.status!=='published')throw Error('General publication not confirmed');
 const {data:pub,error:pubError}=await db.from('instagram_zodiac_publications').select('status,container_id').eq('content_date',date).maybeSingle();
 if(pubError)throw Error('Cannot read zodiac publication');
 if(pub&&(pub.container_id||!['pending','failed','retry'].includes(pub.status)))throw Error('Zodiac publication requires reconciliation');
 const {data:row,error}=await db.from('instagram_daily_content').select('horoscope,updated_at').eq('content_date',date).eq('status','ready').single();
 if(error||!row||!row.updated_at)throw Error('Saved content unavailable');
 const payload=row.horoscope,raw=payload?.generation_raw;
 if(!raw||typeof raw.output_text!=='string'||!Array.isArray(raw.sky)||!Array.isArray(raw.aspects))throw Error('Saved original unavailable');
 const parsed=parseCombinedResponse(raw.output_text,raw.sky,raw.aspects);
 if(payload.zodiac_status==='ready'){validatedSavedZodiac(payload);return {status:'already_ready' as const};}
 if(payload.zodiac_status!=='invalid')throw Error('Zodiac state is not recoverable');
 const next={...payload,zodiac:parsed.zodiac,zodiac_status:'ready',zodiac_error:null};
 const {data:saved,error:writeError}=await db.from('instagram_daily_content').update({horoscope:next,updated_at:new Date().toISOString()}).eq('content_date',date).eq('status','ready').eq('updated_at',row.updated_at).select('content_date').maybeSingle();
 if(writeError||!saved)throw Error('Saved content changed; recovery stopped');
 return {status:'recovered' as const};
}
