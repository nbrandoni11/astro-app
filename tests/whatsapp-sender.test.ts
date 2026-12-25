import test from 'node:test';
import assert from 'node:assert/strict';
import {whatsappSenderStatus,requestAstralDisplayName} from '../src/lib/whatsapp-sender';
const sid='XE99af1355c11200dbddfe599ce4710ea4';
test('reads only the configured sender and exposes only profile status fields',async()=>{
 process.env.TWILIO_WHATSAPP_NUMBER='whatsapp:+15755868944';
 const calls:string[]=[];
 globalThis.fetch=async(input)=>{
  calls.push(String(input));
  if(String(input).includes('?'))return Response.json({senders:[{sid:'XE'+'a'.repeat(32),sender_id:'whatsapp:+15559819231'},{sid,sender_id:'whatsapp:+15755868944'}]});
  assert.ok(String(input).endsWith(sid));
  return Response.json({sid,sender_id:'whatsapp:+15755868944',status:'ONLINE',configuration:{waba_id:'1051993127787129',verification_code:'secret'},profile:{name:'ID Astral',pending_display_name_status:'COMPLETED'}});
 };
 const result=await whatsappSenderStatus();
 assert.equal(calls.length,2);assert.equal(result.name,'ID Astral');assert.equal(result.pendingNameStatus,'COMPLETED');
 assert.ok(!JSON.stringify(result).includes('secret'));
});
test('name request cannot modify the number, callbacks or profile fields other than name',async()=>{
 process.env.TWILIO_WHATSAPP_NUMBER='whatsapp:+15755868944';
 const requests:any[]=[];
 globalThis.fetch=async(input,init)=>{
  if(init?.method==='POST'){requests.push({url:String(input),body:JSON.parse(String(init.body))});return Response.json({profile:{display_name_status:'no_change'}});}
  if(String(input).includes('?'))return Response.json({senders:[{sid,sender_id:'whatsapp:+15755868944'}]});
  return Response.json({sid,sender_id:'whatsapp:+15755868944',profile:{name:'ID Astral'},status:'ONLINE'});
 };
 const result=await requestAstralDisplayName();
 assert.equal(result.submissionStatus,'no_change');assert.equal(requests.length,1);
 assert.deepEqual(requests[0].body,{profile:{name:'ID Astral'}});
});
test('unauthenticated administrative reads and writes never call Twilio',async()=>{
 process.env.CRON_SECRET='test-only';
 const {GET,POST}=await import('../src/app/api/admin/whatsapp-sender/route');
 globalThis.fetch=async()=>{throw Error('Unexpected provider call');};
 assert.equal((await GET(new Request('https://idastral.com/api/admin/whatsapp-sender'))).status,401);
 assert.equal((await POST(new Request('https://idastral.com/api/admin/whatsapp-sender',{method:'POST'}))).status,401);
});
