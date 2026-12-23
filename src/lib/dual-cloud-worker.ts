import {supabaseAdmin} from './supabase-admin';
import {localDate} from './location-time';
import {prepareInstagramContent} from './instagram-content';
import {runInstagramWorker} from './instagram-worker';
import {prepareZodiacAssets} from './zodiac-content';
import {runDualCarouselSchedule} from './dual-carousel-worker';
import {dualStartAllowed} from './dual-carousel-schedule';
import {assertTextIntegrity} from './text-integrity';
import {recordZodiacDiagnostic} from './zodiac-diagnostics';
import {prepareIndependently} from './independent-preparation';
import {publishSavedZodiac} from './zodiac-publish';

/** Opt-in only. Does not configure or enable scheduler flags. */
export async function runDualCloudWorker(options:{now?:Date;request?:typeof fetch}={}){
 if(process.env.ID_ASTRAL_DUAL_ENABLED!=='true'||process.env.ID_ASTRAL_ZODIAC_COMBINED!=='true'||process.env.INSTAGRAM_PUBLISH_APPROVED!=='true'||process.env.VERCEL_ENV!=='production')return {status:'disabled'};
 const {data:settings,error}=await supabaseAdmin.from('instagram_settings').select('enabled').eq('id',true).single();if(error||!settings?.enabled)return {status:'disabled'};
 const now=options.now??new Date(),date=localDate(now,'America/Argentina/Buenos_Aires');
 if(!dualStartAllowed(date,process.env.ID_ASTRAL_DUAL_START_DATE))return {status:'not_started'};
 const appUrl=process.env.APP_URL,secret=process.env.CRON_SECRET;
 if(!appUrl||!secret)throw Error('Preparation configuration missing');
 const recordZodiacError=(error:unknown)=>recordZodiacDiagnostic(supabaseAdmin,date,error);
 return runDualCarouselSchedule(now,{
  prepare:async()=>prepareIndependently(
   ()=>prepareInstagramContent(supabaseAdmin,appUrl,secret,options.request),
   ()=>prepareZodiacAssets(supabaseAdmin,date),
   async(error)=>{const code=error instanceof Error&&/^[A-Z0-9_]+$/.test(error.message)?error.message:'GENERAL_PREPARATION_FAILED';const {error:writeError}=await supabaseAdmin.from('instagram_daily_content').update({last_error:code}).eq('content_date',date).eq('status','ready');if(writeError)throw Error('General diagnostic persistence failed')},
   recordZodiacError
  ),
  general:async()=>{
   const {data:row,error}=await supabaseAdmin.from('instagram_daily_content').select('horoscope,caption_override').eq('content_date',date).eq('status','ready').single();
   if(error||!row)throw Error('General content not ready');
   const general=typeof row.horoscope?.horoscope==='string'?JSON.parse(row.horoscope.horoscope):row.horoscope?.horoscope;
   for(const key of ['sinopsis','general','amor','trabajo_dinero','bienestar','consejo','caption']){if(typeof general?.[key]!=='string')throw Error('Invalid general content');assertTextIntegrity(general[key])}
   if(row.caption_override)assertTextIntegrity(row.caption_override);
   return runInstagramWorker({now,request:options.request,bypassSchedule:true});
  },
  onZodiacError:recordZodiacError,
  zodiac:async()=>{
   const {data:daily,error:dailyError}=await supabaseAdmin.from('instagram_daily_content').select('status,horoscope').eq('content_date',date).maybeSingle();
   if(dailyError)throw Error('Daily content not ready');
   if(daily?.status!=='ready'&&daily?.horoscope?.generation_raw){const request=options.request??fetch;const response=await request(new URL('/api/general-transits',appUrl),{headers:{Authorization:'Bearer '+secret},cache:'no-store',signal:AbortSignal.timeout(180000)});if(!response.ok)throw Error('Daily content not ready');}
   await prepareZodiacAssets(supabaseAdmin,date);
   return publishSavedZodiac(date);
  },
 });
}
