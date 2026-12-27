import test from "node:test";
import assert from "node:assert/strict";
process.env.SUPABASE_URL="https://example.supabase.co";process.env.SUPABASE_SERVICE_ROLE_KEY="test-only";

test("paid registration reserves no new access until explicitly completed and is retry-safe",async()=>{
 const {supabaseAdmin}=await import("../src/lib/supabase-admin");
 const {completePaidRegistration}=await import("../src/lib/paid-registration");
 let created=0,completed=0,auth:any=null;
 (supabaseAdmin.auth.admin as any).getUserById=async()=>({data:{user:auth},error:auth?null:{status:404}});
 (supabaseAdmin.auth.admin as any).createUser=async(input:any)=>{created++;auth={id:input.id,email:input.email};return {data:{user:auth},error:null};};
 (supabaseAdmin as any).from=()=>{const q:any={update(){completed++;return q;},eq(){return q;},is(){return q;},then(resolve:any){return Promise.resolve({error:null}).then(resolve);}};return q;};
 const profile={id:"p",auth_user_id:"reserved",email:"registered@example.com",registration_completed_at:null};
 assert.equal(created,0);
 await completePaidRegistration(profile);await completePaidRegistration(profile);
 assert.equal(created,1);assert.equal(auth.id,"reserved");assert.equal(auth.email,profile.email);assert.equal(completed,2);
 await completePaidRegistration({...profile,registration_completed_at:"2026-01-01"});
 assert.equal(created,1);
});
test("a conflicting Auth identity is never reassigned or overwritten",async()=>{
 const {supabaseAdmin}=await import("../src/lib/supabase-admin");
 const {completePaidRegistration}=await import("../src/lib/paid-registration");
 (supabaseAdmin.auth.admin as any).getUserById=async()=>({data:{user:{id:"reserved",email:"someone-else@example.com"}},error:null});
 (supabaseAdmin.auth.admin as any).createUser=async()=>{throw Error("must not create");};
 await assert.rejects(completePaidRegistration({id:"p",auth_user_id:"reserved",email:"registered@example.com",registration_completed_at:null}),/corresponde/);
});
async function resetFixture(status="pending",paid=false) {
 const {supabaseAdmin}=await import("../src/lib/supabase-admin");
 const {processRegistrationResets}=await import("../src/lib/registration-reset");
 const events:string[]=[];
 const job:any={id:"job",user_id:"p",auth_user_id:"a",email:"test@example.com",state:"pending"};
 const profile={id:"p",auth_user_id:"a",email:"test@example.com",subscription_status:"inactive",mercadopago_subscription_id:"sub",last_payment_at:paid?"2026-01-01":null};
 (supabaseAdmin as any).from=(table:string)=>{
  let update:any,del=false;
  const q:any={select(){return q;},eq(){return q;},limit(){return q;},update(v:any){update=v;return q;},delete(){del=true;return q;},
   maybeSingle:async()=>table==="users"?{data:profile,error:null}:{data:{id:"job"},error:null},
   then(resolve:any){if(update&&table==="registration_reset_jobs")Object.assign(job,update);if(del)events.push("delete:"+table);
    return Promise.resolve({data:table==="registration_reset_jobs"?[job]:table==="mp_checkout_plans"?[]:null,count:0,error:null}).then(resolve);},
  };return q;
 };
 (supabaseAdmin.auth.admin as any).getUserById=async()=>({data:{user:{id:"a",email:"test@example.com"}},error:null});
 (supabaseAdmin.auth.admin as any).deleteUser=async()=>{events.push("delete:auth");return {error:null};};
 globalThis.fetch=async(input,options)=>{
  if(options?.method==="PUT"){events.push("cancel:payment");return Response.json({id:"sub",status:"cancelled"});}
  events.push("check:payment");return Response.json({id:"sub",external_reference:"a",status});
 };
 // The claim is executed with maybeSingle, not the thenable.
 const original=(supabaseAdmin as any).from;
 (supabaseAdmin as any).from=(table:string)=>{const q=original(table);if(table==="registration_reset_jobs")q.maybeSingle=async()=>{job.state="running";return {data:{id:"job"},error:null};};return q;};
 return {run:processRegistrationResets,events,job};
}
test("reset closes the old unpaid checkout before deleting Auth and profile",async()=>{
 const f=await resetFixture();await f.run();
 assert.equal(f.job.state,"done");
 assert.ok(f.events.indexOf("cancel:payment")<f.events.indexOf("delete:auth"));
 assert.ok(f.events.indexOf("delete:auth")<f.events.indexOf("delete:users"));
});
test("reset refuses paid profiles and newly authorized payments",async()=>{
 for(const [status,paid] of [["authorized",false],["pending",true]] as const) {
  const f=await resetFixture(status,paid);await f.run();
  assert.equal(f.job.state,"blocked");assert.equal(f.events.some(e=>e.startsWith("delete:")),false);
 }
});
