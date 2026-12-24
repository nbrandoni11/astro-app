import {supabaseAdmin} from './supabase-admin';import {getSavedZodiac} from './zodiac-content';import {checkInstagramHealth} from './instagram-token-health';import {InstagramClient,publishCarousel} from './instagram-publisher';import {InstagramPublicationStore} from './instagram-store';import {recordZodiacDiagnostic} from './zodiac-diagnostics';
/** Publish only already-validated images with the existing atomic publication lease. */
export async function publishSavedZodiac(date:string){
 if(process.env.ID_ASTRAL_DUAL_ENABLED!=='true'||process.env.ID_ASTRAL_ZODIAC_COMBINED!=='true'||process.env.INSTAGRAM_PUBLISH_APPROVED!=='true'||process.env.VERCEL_ENV!=='production')return {status:'disabled'};
 const {data:settings,error}=await supabaseAdmin.from('instagram_settings').select('enabled').eq('id',true).single();if(error||!settings?.enabled)return {status:'disabled'};
 const token=process.env.META_ACCESS_TOKEN,account=process.env.INSTAGRAM_ACCOUNT_ID,appId=process.env.META_APP_ID,appSecret=process.env.META_APP_SECRET;if(!token||!account||!appId||!appSecret)throw Error('Publisher configuration missing');
 const content=await getSavedZodiac(supabaseAdmin,date);const health=await checkInstagramHealth(appId,appSecret,token,account);if(health.status!=='valid'){await recordZodiacDiagnostic(supabaseAdmin,date,new Error('Zodiac connection '+health.status));return {status:'connection_'+health.status};}
 const client=new InstagramClient(token,account),store=new InstagramPublicationStore(supabaseAdmin,false,'instagram_zodiac_publications');return {status:await publishCarousel(client,store,date,content.imageUrls,content.caption,Date.now()+240000,13)};
}
