import type {SupabaseClient} from '@supabase/supabase-js';
import {parseCombinedIndependent} from './zodiac-combined';import {estimateMiniCost} from './openai-cost';
/** Never contacts a model or astronomy API; preserves the exact stored model response. */
export async function recoverCombinedFromSaved(db:SupabaseClient,date:string){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error('Invalid date');
 const {data:row,error}=await db.from('instagram_daily_content').select('status,horoscope,updated_at,last_error').eq('content_date',date).single();
 if(error||!row||!row.updated_at)throw Error('Saved content unavailable');
 const raw=row.horoscope?.generation_raw;
 if(!raw||typeof raw.output_text!=='string'||!Array.isArray(raw.sky)||!Array.isArray(raw.aspects))throw Error('Saved original unavailable');
 if(row.status==='ready')return {status:'already_ready' as const};
 if(row.status!=='failed')throw Error('Generation requires reconciliation');
 if(raw.response?.status&&raw.response.status!=='completed')throw Error('Model response incomplete');
 const parsed=parseCombinedIndependent(raw.output_text,raw.sky,raw.aspects);
 if(!parsed.general&&!parsed.zodiac)throw Error('Both carousel contents invalid');
 const payload={ok:true,date,sky:raw.sky,aspects:raw.aspects,horoscope:parsed.general?JSON.stringify(parsed.general):null,general_status:parsed.generalStatus,general_error:parsed.generalError,zodiac:parsed.zodiac,zodiac_status:parsed.zodiacStatus,zodiac_error:parsed.zodiacError,generation_raw:raw,usage:raw.usage,model:raw.model,estimated_cost:estimateMiniCost(raw.usage),recovery:{source:'saved_raw',previous_error:row.last_error??null}};
 const {data:saved,error:writeError}=await db.from('instagram_daily_content').update({status:'ready',horoscope:payload,last_error:null,updated_at:new Date().toISOString()}).eq('content_date',date).eq('status','failed').eq('updated_at',row.updated_at).select('content_date').maybeSingle();
 if(writeError||!saved)throw Error('Saved content changed; recovery stopped');
 return {status:'recovered' as const,general:parsed.generalStatus,zodiac:parsed.zodiacStatus};
}
