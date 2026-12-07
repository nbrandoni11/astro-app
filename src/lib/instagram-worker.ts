import {supabaseAdmin} from './supabase-admin';
import {instagramDue} from './instagram-schedule';
import {prepareInstagramContent,getSavedInstagramContent} from './instagram-content';
import {InstagramClient,publishCarousel} from './instagram-publisher';
import {InstagramPublicationStore} from './instagram-store';

/** This function cannot submit to Meta unless an explicit server-side approval is set. */
export async function runInstagramWorker(options:{manual?:boolean;now?:Date;date?:string}={}){
 if(process.env.INSTAGRAM_PUBLISH_APPROVED!=='true'||process.env.VERCEL_ENV!=='production')return {status:'disabled'} as const;
 const {data:settings,error}=await supabaseAdmin.from('instagram_settings').select('enabled,publish_time,timezone').eq('id',true).single();
 if(error||!settings)throw Error('No se pudo consultar la configuración');
 if(!options.manual&&!instagramDue(settings,options.now??new Date()))return {status:'not_due'} as const;
 const appUrl=process.env.APP_URL,secret=process.env.CRON_SECRET,token=process.env.META_ACCESS_TOKEN,account=process.env.INSTAGRAM_ACCOUNT_ID;
 if(!appUrl||!secret||!token||!account)throw Error('Falta configuración del publicador');
 const content=options.manual&&options.date?await getSavedInstagramContent(supabaseAdmin,options.date):await prepareInstagramContent(supabaseAdmin,appUrl,secret);
 const store=new InstagramPublicationStore(supabaseAdmin,!!options.manual);
 const client=new InstagramClient(token,account);
 return {status:await publishCarousel(client,store,content.date,content.imageUrls,content.caption),date:content.date};
}
