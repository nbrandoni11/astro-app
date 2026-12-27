import test from 'node:test';
import assert from 'node:assert/strict';
import {BUTTON_TEMPLATE_BODY,BUTTON_TEMPLATE_NAME,BUTTON_TEMPLATE_TITLE,BUTTON_TEMPLATE_URL,SINGLE_TEMPLATE_BODY,SINGLE_TEMPLATE_NAME,parseSingleReading,singleReadingVariables} from '../src/lib/single-reading';
import {readingLink,validReadingToken} from '../src/lib/reading-link';
import {approvedSingleDeliveryTemplate,provisionButtonTemplate} from '../src/lib/single-template';
process.env.TWILIO_ACCOUNT_SID='ACtest';process.env.TWILIO_AUTH_TOKEN='test';process.env.CRON_SECRET='button-test';process.env.APP_URL='https://idastral.com';
const button={sid:'HXbutton',friendly_name:BUTTON_TEMPLATE_NAME,language:'es',types:{'twilio/card':{title:BUTTON_TEMPLATE_BODY,actions:[{type:'URL',title:BUTTON_TEMPLATE_TITLE,url:BUTTON_TEMPLATE_URL}]}}};
const current={sid:'HXcurrent',friendly_name:SINGLE_TEMPLATE_NAME,types:{'twilio/text':{body:SINGLE_TEMPLATE_BODY}}};
function mock(status:string,unavailable=false) {
 globalThis.fetch=async(input)=>{
  const url=String(input);
  if(url.includes('/Content?'))return Response.json({contents:[button,current]});
  if(url.includes('HXbutton/ApprovalRequests')){
   if(unavailable)throw Error('Provider unavailable');
   return Response.json({whatsapp:{status,category:'MARKETING'}});
  }
  if(url.includes('HXcurrent/ApprovalRequests'))return Response.json({whatsapp:{status:'approved'}});
  throw Error('Unexpected call '+url);
 };
}
test('pending, rejected, paused and unavailable button templates preserve the approved current template',async()=>{
 for(const status of ['pending','received','rejected','paused','disabled']) {
  mock(status);assert.deepEqual(await approvedSingleDeliveryTemplate(),{sid:'HXcurrent',presentation:'text'});
 }
 mock('approved',true);assert.deepEqual(await approvedSingleDeliveryTemplate(),{sid:'HXcurrent',presentation:'text'});
});
test('an approved button is selected automatically without another deployment',async()=>{
 mock('approved');assert.deepEqual(await approvedSingleDeliveryTemplate(),{sid:'HXbutton',presentation:'button'});
 mock('pending');assert.equal((await approvedSingleDeliveryTemplate()).presentation,'text');
 mock('approved');assert.equal((await approvedSingleDeliveryTemplate()).presentation,'button');
});
test('button carries exactly the same scoped signed URL, with no URL in the reading body',()=>{
 const id='12345678-1234-1234-1234-123456789abc';
 const reading=parseSingleReading({theme:'Dale tiempo a lo que importa.',influences:['La Luna activa tu Mercurio natal','Venus favorece tu Júpiter natal'],paragraphs:Array(3).fill('Una conversación puede ayudarte a ordenar lo que sentís y elegir con más claridad. '.repeat(4)),closing:'Escucharte puede ser el primer paso.'});
 const url=readingLink(id);
 const text=singleReadingVariables(reading,'2026-12-28',url,'HXcurrent');
 const result=singleReadingVariables(reading,'2026-12-28',url,'HXbutton','button');
 assert.equal(BUTTON_TEMPLATE_URL.replace('{{7}}',result.variables['7']),url);
 assert.equal(validReadingToken(id,new URL(url).searchParams.get('t')!),true);
 assert.ok(!result.text.includes('https://'));assert.ok(!result.text.includes('?t='));
 for(const key of ['1','2','3','4','5','6'])assert.equal(result.variables[key],text.variables[key]);
 assert.ok(result.text.length<=1024);assert.ok(BUTTON_TEMPLATE_TITLE.length<=25);
 assert.throws(()=>singleReadingVariables(reading,'2026-12-28','https://other.example/lectura/'+id+'?t=x','HXbutton','button'));
});
test('provisioning an already approved template never creates or submits duplicates',async()=>{
 let writes=0;mock('approved');const fetchMock=globalThis.fetch;
 globalThis.fetch=async(input,init)=>{if(init?.method==='POST')writes++;return fetchMock(input,init);};
 assert.equal((await provisionButtonTemplate()).sid,'HXbutton');assert.equal(writes,0);
});
test('new review samples are public and submission uses a separate Marketing template',async()=>{
 let created=false;const writes:any[]=[];
 globalThis.fetch=async(input,init)=>{
  const url=String(input);
  if(init?.method==='POST'){
   const body=JSON.parse(String(init.body));writes.push({url,body});
   if(url.endsWith('/Content')){created=true;return Response.json(button);}
   return Response.json({status:'received'});
  }
  if(url.includes('/Content?'))return Response.json({contents:created?[button,current]:[current]});
  if(url.endsWith('/ApprovalRequests'))return Response.json({whatsapp: writes.length>1?{status:'pending',category:'MARKETING'}:{}});
  throw Error('Unexpected call '+url);
 };
 const result=await provisionButtonTemplate();assert.equal(result.status,'pending');
 assert.equal(writes[0].body.variables['7'],'ejemplo');
 assert.ok(!JSON.stringify(writes[0]).includes('?t='));
 assert.equal(writes[1].body.category,'MARKETING');
 assert.equal(writes[1].body.name,BUTTON_TEMPLATE_NAME);
});
