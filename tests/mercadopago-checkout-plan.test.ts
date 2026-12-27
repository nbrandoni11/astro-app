import test from "node:test";
import assert from "node:assert/strict";
process.env.SUPABASE_URL="https://example.supabase.co";
process.env.SUPABASE_SERVICE_ROLE_KEY="test-only";
const recurring={frequency:1,frequency_type:"months",transaction_amount:4990,currency_id:"ARS"};

async function fixture() {
 const {supabaseAdmin}=await import("../src/lib/supabase-admin");
 const lib=await import("../src/lib/mercadopago-checkout-plan");
 const profiles:any[]=[{id:"A",auth_user_id:"auth-A",email:"login-A@example.com",mercadopago_subscription_id:null},{id:"B",auth_user_id:"auth-B",email:"login-B@example.com",mercadopago_subscription_id:null}];
 const slots:any[]=[];
 const plans:any[]=[];
 const requests:any[]=[];
 let binds=0;
 (supabaseAdmin as any).from=(table:string)=>{
   let conditions:((r:any)=>boolean)[]=[],update:any;
   const rows=()=> (table==="users"?profiles:slots).filter(r=>conditions.every(c=>c(r)));
   const result=(single=false)=>{const found=rows();if(update)found.forEach(r=>Object.assign(r,update));return {data:single?(found[0]??null):found,error:null};};
   const q:any={
    select(){return q;},eq(k:string,v:any){conditions.push(r=>r[k]===v);return q;},
    is(k:string,v:any){conditions.push(r=>(r[k]??null)===v);return q;},
    in(k:string,v:any[]){conditions.push(r=>v.includes(r[k]));return q;},
    order(){return q;},limit(){return q;},update(v:any){update=v;return q;},
    maybeSingle:async()=>result(true),single:async()=>result(true),
    then(resolve:any){return Promise.resolve(result()).then(resolve);},
   };return q;
 };
 (supabaseAdmin as any).rpc=async(name:string,args:any)=>{
   if(name==="reserve_mp_checkout_plan"){
    let slot=slots.find(s=>s.user_id===args.p_user_id&&["creating","open"].includes(s.state));
    if(!slot){slot={id:"slot-"+args.p_user_id,user_id:args.p_user_id,plan_id:null,subscription_id:null,init_point:null,state:"creating"};slots.push(slot);}
    return {data:{...slot},error:null};
   }
   if(name==="bind_mp_checkout_subscription"){
    binds++;
    const slot=slots.find(s=>s.plan_id===args.p_plan_id);
    if(!slot||(slot.subscription_id&&slot.subscription_id!==args.p_subscription_id))return {data:false,error:null};
    slot.subscription_id=args.p_subscription_id;slot.state="bound";
    profiles.find(p=>p.id===slot.user_id).mercadopago_subscription_id=args.p_subscription_id;
    return {data:true,error:null};
   }
   throw Error("Unexpected RPC");
 };
 globalThis.fetch=async(input,options)=>{
  const url=String(input),body=options?.body?JSON.parse(String(options.body)):null;
  requests.push({url,method:options?.method,body});
  if(url.endsWith("/preapproval_plan")&&options?.method==="POST"){
   const plan={...body,id:"plan-"+(plans.length+1),status:"active",init_point:"https://www.mercadopago.com.ar/subscriptions/checkout?preapproval_plan_id=plan-"+(plans.length+1)};
   plans.push(plan);return Response.json(plan);
  }
  if(url.includes("/preapproval_plan/")){
   const id=url.split("/").pop(),plan=plans.find(p=>p.id===id);
   if(!plan)return Response.json({error:"missing"},{status:404});
   if(body)Object.assign(plan,body);
   return Response.json(plan);
  }
  if(url.includes("/preapproval/search"))return Response.json({results:[]});
  throw Error("Unexpected API "+url);
 };
 return {lib,profiles,slots,plans,requests,binds:()=>binds};
}
test("checkout sends no payer email and keeps an independent monthly plan per account",async()=>{
 const f=await fixture();
 const a=await f.lib.planCheckout("A","https://idastral.com/gracias");
 const b=await f.lib.planCheckout("B","https://idastral.com/gracias");
 assert.notEqual(a.planId,b.planId);
 for(const r of f.requests.filter(r=>r.method==="POST")){
  assert.equal("payer_email" in r.body,false);
  assert.equal("card_token_id" in r.body,false);
  assert.deepEqual(r.body.auto_recurring,recurring);
 }
});
test("the same Mercado Pago payer can fund two different beneficiary accounts",async()=>{
 const f=await fixture();
 const a=await f.lib.planCheckout("A","https://idastral.com/gracias");
 const b=await f.lib.planCheckout("B","https://idastral.com/gracias");
 const sub=(id:string,plan:string)=>({id,status:"authorized",preapproval_plan_id:plan,payer_email:"same-payer@example.com",payer_id:"same-payer",auto_recurring:recurring});
 assert.equal((await f.lib.subscriptionProfile(sub("sub-A",a.planId))).id,"A");
 assert.equal((await f.lib.subscriptionProfile(sub("sub-B",b.planId))).id,"B");
 assert.equal(f.profiles[0].email,"login-A@example.com");
 assert.equal(f.profiles[1].email,"login-B@example.com");
 assert.equal(f.profiles.some(p=>p.subscription_status==="active"),false);
 assert.equal(f.plans.every(p=>p.status==="cancelled"),true);
 assert.equal(f.requests.some(r=>r.url.includes("/preapproval/")&&r.method==="PUT"),false);
});
test("retries reuse a plan and refresh only the return URL",async()=>{
 const f=await fixture();
 const a=await f.lib.planCheckout("A","https://idastral.com/gracias?t=one");
 const b=await f.lib.planCheckout("A","https://idastral.com/gracias?t=two");
 assert.equal(a.planId,b.planId);assert.equal(b.reused,true);assert.equal(f.plans.length,1);
 assert.equal(f.plans[0].back_url,"https://idastral.com/gracias?t=two");
});
test("forged and duplicate associations never select a profile by payer email",async()=>{
 const f=await fixture();
 const a=await f.lib.planCheckout("A","https://idastral.com/gracias");
 await assert.rejects(f.lib.subscriptionProfile({id:"forged",preapproval_plan_id:"unknown",status:"authorized",auto_recurring:recurring}),/vinculada/);
 await f.lib.subscriptionProfile({id:"sub-A",preapproval_plan_id:a.planId,status:"authorized",auto_recurring:recurring});
 await assert.rejects(f.lib.subscriptionProfile({id:"sub-other",preapproval_plan_id:a.planId,status:"authorized",auto_recurring:recurring}),/vinculada/);
 assert.equal(f.binds(),1);
});
test("repeated provider notifications are idempotent and do not close other account plans",async()=>{
 const f=await fixture();
 const a=await f.lib.planCheckout("A","https://idastral.com/gracias");
 await f.lib.planCheckout("B","https://idastral.com/gracias");
 const sub={id:"sub-A",preapproval_plan_id:a.planId,status:"authorized",auto_recurring:recurring};
 await f.lib.subscriptionProfile(sub);await f.lib.subscriptionProfile(sub);
 assert.equal(f.plans[0].status,"cancelled");assert.equal(f.plans[1].status,"active");
});
test("invalid recurrence, wrong plan reference, and provider failure fail closed",async()=>{
 const f=await fixture();
 const a=await f.lib.planCheckout("A","https://idastral.com/gracias");
 await assert.rejects(f.lib.subscriptionProfile({id:"sub-A",preapproval_plan_id:a.planId,status:"authorized",auto_recurring:{...recurring,frequency:2}}),/mensual/);
 f.plans[0].external_reference="another-slot";
 await assert.rejects(f.lib.subscriptionProfile({id:"sub-A",preapproval_plan_id:a.planId,status:"authorized",auto_recurring:recurring}),/vinculado/);
 assert.equal(f.binds(),0);
});
test("simultaneous checkout attempts do not create a second provider plan",async()=>{
 const f=await fixture();
 const result=await Promise.allSettled([f.lib.planCheckout("A","https://idastral.com/gracias"),f.lib.planCheckout("A","https://idastral.com/gracias")]);
 assert.equal(f.plans.length,1);
 assert.equal(result.filter(r=>r.status==="fulfilled").length,1);
});
test("browser-return discovery checks plan membership rather than accepting payer/search matches",async()=>{
 const f=await fixture();
 await f.lib.planCheckout("A","https://idastral.com/gracias");
 globalThis.fetch=async()=>Response.json({results:[{id:"unrelated",preapproval_plan_id:"other",status:"authorized",payer_email:"login-A@example.com"}]});
 assert.equal(await f.lib.discoverPlanSubscription("A"),null);
});
