import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {parseSingleReading,BUTTON_TEMPLATE_BODY,BUTTON_TEMPLATE_NAME,BUTTON_TEMPLATE_TITLE,BUTTON_TEMPLATE_URL,SINGLE_TEMPLATE_BODY,SINGLE_TEMPLATE_NAME} from '../src/lib/single-reading';
process.env.SUPABASE_URL='https://example.supabase.co';process.env.SUPABASE_SERVICE_ROLE_KEY='test-only';
process.env.CRON_SECRET='test-only';process.env.TWILIO_AUTH_TOKEN='test-only';process.env.TWILIO_ACCOUNT_SID='ACtest';
process.env.APP_URL='https://idastral.com';process.env.TWILIO_WHATSAPP_NUMBER='whatsapp:+15755868944';
const id='12345678-1234-1234-1234-123456789abc';
const summary=parseSingleReading({theme:'Dale tiempo a lo que importa.',influences:['La Luna activa tu Mercurio natal','Venus favorece tu Júpiter natal'],paragraphs:['Escuchar antes de responder puede aclarar una conversación.','Elegí una tarea concreta para ordenar el día.','Podés encontrar espacio para descansar sin dejar tus proyectos.'],closing:'Una pausa también puede ayudarte a avanzar.'});
async function setup(single=true,status='pending',useButton=false) {
 const {supabaseAdmin}=await import('../src/lib/supabase-admin');
 const row:any={id,user_id:'user-1',horoscope_date:'2026-12-25',horoscope_text:'Full private reading',send_status:status,whatsapp_message_1:single?JSON.stringify(summary):'{"panorama_general":"old"}',whatsapp_message_2:single?null:'{}',twilio_status_1:null,twilio_status_2:null,twilio_message_sid_1:null,twilio_message_sid_2:null};
 const user={id:'user-1',phone_whatsapp:'+5491100000000',subscription_status:'active',subscription_paid_until:'2099-01-01',subscription_grace_until:'2099-01-11'};
 (supabaseAdmin as any).from=(table:string)=>{
   const filters:((v:any)=>boolean)[]=[];let patch:any;let limited=false;
   const q:any={select(){return q},eq(k:string,v:any){filters.push(x=>x[k]===v);return q},is(){return q},in(k:string,v:any[]){filters.push(x=>v.includes(x[k]));return q},neq(k:string,v:any){filters.push(x=>x[k]!==v);return q},order(){return q},limit(){limited=true;return q},update(v:any){patch=v;return q},
     single:async()=>exec(true),maybeSingle:async()=>exec(true),then(resolve:any,reject:any){return Promise.resolve(exec(false)).then(resolve,reject)}};
   function exec(one:boolean){const obj=table==='users'?user:row;const matched=filters.every(f=>f(obj));if(patch&&matched)Object.assign(obj,patch);return {data:matched?(one?{...obj}:[{...obj}]):one?null:[],error:null};}
   return q;
 };
 const sends:URLSearchParams[]=[];
 globalThis.fetch=async(input,init)=>{
   const url=String(input);
   if(url.includes('/Content?'))return Response.json({contents:[...(useButton?[{sid:'HXbutton',friendly_name:BUTTON_TEMPLATE_NAME,language:'es',types:{'twilio/card':{title:BUTTON_TEMPLATE_BODY,actions:[{type:'URL',title:BUTTON_TEMPLATE_TITLE,url:BUTTON_TEMPLATE_URL}]}}}]:[]),{sid:'HXsingle',friendly_name:SINGLE_TEMPLATE_NAME,types:{'twilio/text':{body:SINGLE_TEMPLATE_BODY}}}]});
   if(url.endsWith('/ApprovalRequests'))return Response.json({whatsapp:{status:'approved',category:'MARKETING'}});
   if(url.includes('/Messages.json')){sends.push(new URLSearchParams(String(init?.body)));return Response.json({sid:'MMnew',status:'queued'});}
   throw Error('Unexpected fetch '+url);
 };
 return {row,user,sends};
}
test('one scheduled reading dispatches exactly one message and cannot dispatch twice',async()=>{
 const s=await setup();const {GET}=await import('../src/app/api/send-pending-horoscopes/route');
 const request=()=>new Request('https://idastral.com/api/send-pending-horoscopes?horoscopeId='+id,{headers:{Authorization:'Bearer test-only'}});
 const response=await GET(request());assert.equal(response.status,200);
 assert.equal(s.sends.length,1);assert.equal(s.sends[0].get('ContentSid'),'HXsingle');
 assert.equal(s.row.whatsapp_message_2,null);assert.equal(s.row.twilio_status_2,null);
 assert.equal(s.row.send_status,'submitted');
 await GET(request());assert.equal(s.sends.length,1);
});
async function callback(status:string,part:1|2,sid:string) {
 const {POST}=await import('../src/app/api/twilio-status/route');
 const url='https://idastral.com/api/twilio-status?horoscopeId='+id+'&part='+part;
 const body=new URLSearchParams({MessageStatus:status,MessageSid:sid});
 const payload=url+Array.from(body.entries()).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>k+v).join('');
 const signature=createHmac('sha1','test-only').update(payload).digest('base64');
 return POST(new Request(url,{method:'POST',headers:{'x-twilio-signature':signature,'Content-Type':'application/x-www-form-urlencoded'},body}));
}
test('single delivery needs one receipt and ignores obsolete part-two and regressive callbacks',async()=>{
 const s=await setup(true,'submitted');s.row.twilio_message_sid_1='MMone';
 assert.equal((await callback('delivered',1,'MMone')).status,200);
 assert.equal(s.row.send_status,'delivered');assert.ok(s.row.sent_at);
 await callback('failed',2,'MMold');assert.equal(s.row.send_status,'delivered');
 await callback('queued',1,'MMone');assert.equal(s.row.twilio_status_1,'delivered');
});
test('historical two-part delivery still waits for both receipts',async()=>{
 const s=await setup(false,'submitted');s.row.twilio_message_sid_1='MMone';s.row.twilio_message_sid_2='MMtwo';
 await callback('delivered',1,'MMone');assert.equal(s.row.send_status,'submitted');
 await callback('delivered',2,'MMtwo');assert.equal(s.row.send_status,'delivered');
});
test('paused recipients never dispatch',async()=>{
 const s=await setup();s.user.subscription_status='paused';
 const {GET}=await import('../src/app/api/send-pending-horoscopes/route');
 await GET(new Request('https://idastral.com/api/send-pending-horoscopes?horoscopeId='+id,{headers:{Authorization:'Bearer test-only'}}));
 assert.equal(s.sends.length,0);
});
test('owner entitlement permits one delivery without a paid period or payment record',async()=>{
 const s=await setup();s.user.subscription_status='paused';
 (s.user as any).owner_access=true;
 (s.user as any).subscription_paid_until=null;(s.user as any).subscription_grace_until=null;
 const {GET}=await import('../src/app/api/send-pending-horoscopes/route');
 const result=await GET(new Request('https://idastral.com/api/send-pending-horoscopes?horoscopeId='+id,{headers:{Authorization:'Bearer test-only'}}));
 assert.equal(result.status,200);assert.equal(s.sends.length,1);assert.equal(s.row.send_status,'submitted');
});

test('approved button delivery uses a per-reading signed suffix and sends only once',async()=>{
 const s=await setup(true,'pending',true);const {GET}=await import('../src/app/api/send-pending-horoscopes/route');
 const request=()=>new Request('https://idastral.com/api/send-pending-horoscopes?horoscopeId='+id,{headers:{Authorization:'Bearer test-only'}});
 assert.equal((await GET(request())).status,200);
 assert.equal(s.sends.length,1);assert.equal(s.sends[0].get('ContentSid'),'HXbutton');
 const variables=JSON.parse(s.sends[0].get('ContentVariables')!);
 assert.ok(variables['7'].startsWith(id+'?t='));assert.ok(!variables['7'].startsWith('https:'));
 assert.equal(s.row.send_status,'submitted');
 await GET(request());assert.equal(s.sends.length,1);
});
