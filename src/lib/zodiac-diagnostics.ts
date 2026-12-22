import type {SupabaseClient} from '@supabase/supabase-js';
import {zodiacErrorCode} from './zodiac-combined';
/** Only allowlisted codes; never record arbitrary exceptions, credentials or URLs. */
export async function recordZodiacDiagnostic(db:SupabaseClient,date:string,error:unknown){
 const {error:insertError}=await db.from('instagram_zodiac_publications').upsert({content_date:date},{onConflict:'content_date',ignoreDuplicates:true});
 if(insertError)throw Error('Cannot initialize zodiac diagnostic');
 const {error:writeError}=await db.from('instagram_zodiac_publications').update({last_error:zodiacErrorCode(error),updated_at:new Date().toISOString()}).eq('content_date',date).in('status',['pending','retry','failed']);
 if(writeError)throw Error('Cannot save zodiac diagnostic');
}
