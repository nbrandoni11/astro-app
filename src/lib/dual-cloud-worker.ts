import {supabaseAdmin} from './supabase-admin';
import {localDate} from './location-time';
import {prepareInstagramContent} from './instagram-content';
import {runInstagramWorker} from './instagram-worker';
import {prepareZodiacAssets,getSavedZodiac} from './zodiac-content';
import {InstagramClient,publishCarousel} from './instagram-publisher';
import {InstagramPublicationStore} from './instagram-store';
import {checkInstagramHealth} from './instagram-token-health';
import {runDualCarouselSchedule} from './dual-carousel-worker';
import {dualStartAllowed} from './dual-carousel-schedule';
import {assertTextIntegrity} from './text-integrity';
import {recordZodiacDiagnostic} from './zodiac-diagnostics';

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
  prepare:async()=>{await prepareInstagramContent(supabaseAdmin,appUrl,secret,options.request);try{await prepareZodiacAssets(supabaseAdmin,date)}catch(error){try{await recordZodiacError(error)}catch{console.error('[instagram] zodiac diagnostic persistence failed')}throw error}return {status:'ready'}},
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
   const token=process.env.META_ACCESS_TOKEN,account=process.env.INSTAGRAM_ACCOUNT_ID,appId=process.env.META_APP_ID,appSecret=process.env.META_APP_SECRET;
   if(!token||!account||!appId||!appSecret)throw Error('Publisher configuration missing');
   const content=await getSavedZodiac(supabaseAdmin,date);
   const health=await checkInstagramHealth(appId,appSecret,token,account);if(health.status!=='valid'){await recordZodiacError(new Error('Zodiac connection '+health.status));return {status:'connection_'+health.status};}
   const client=new InstagramClient(token,account),store=new InstagramPublicationStore(supabaseAdmin,false,'instagram_zodiac_publications');
   return {status:await publishCarousel(client,store,date,content.imageUrls,content.caption,Date.now()+240000,13)};
  },
 });
}
