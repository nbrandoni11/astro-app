import {supabaseAdmin} from './supabase-admin';
import {sendTwilioTemplate} from './whatsapp-templates';
import {approvedSingleTemplate} from './single-template';
import {readingSummary} from './whatsapp-summary';
import {singleReadingVariables} from './single-reading';
import {readingLink} from './reading-link';
import {subscriptionAccess} from './subscription-access';
// Explicit admin diagnostic, scoped to one eligible recipient and one existing reading.
export async function checkWhatsAppDelivery(userId:string) {
 const {data:profile}=await supabaseAdmin.from('users').select('*').eq('id',userId).single();
 if(!profile?.phone_whatsapp || !subscriptionAccess(profile).allowed)throw new Error('No active test recipient');
 const {data:reading}=await supabaseAdmin.from('daily_horoscopes').select('id,horoscope_date,horoscope_text,whatsapp_message_1').eq('user_id',userId).is('superseded_at',null).order('horoscope_date',{ascending:false}).limit(1).single();
 if(!reading)throw new Error('No stored reading available');
 const sid=await approvedSingleTemplate();
 const summary=await readingSummary(reading.whatsapp_message_1,reading.horoscope_text);
 const {variables,text}=singleReadingVariables(summary,reading.horoscope_date,readingLink(reading.id),sid);
 const response=await sendTwilioTemplate(profile.phone_whatsapp,sid,variables,'');
 const data=await response.json();
 return {ok:response.ok,readingDate:reading.horoscope_date,characters:text.length,results:[{part:1,sid:data.sid,status:data.status,code:data.error_code??data.code}]};
}
