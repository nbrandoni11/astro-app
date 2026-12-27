import { syncMercadoPagoSubscriptionById } from "@/lib/mercadopago-subscription";
import { processBillingDeliveries } from "@/lib/billing-delivery";
import { after, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { planCheckout, MercadoPagoRequestError, mpRequest } from "@/lib/mercadopago-checkout-plan";
import { compactCheckoutToken } from "@/lib/checkout-token";
export const maxDuration=120;
// A targeted checkout preparation probe. It cannot pay, authorize a debit,
// create an Auth account or change another account's billing.
export async function POST(req:Request,{params}:{params:Promise<{id:string}>}) {
 if(!process.env.CRON_SECRET||req.headers.get("authorization")!=="Bearer "+process.env.CRON_SECRET)return NextResponse.json({ok:false},{status:401});
 const {id}=await params;
 if(new URL(req.url).searchParams.get("inspect")==="legacy") {
   const {data:reset}=await supabaseAdmin.from("registration_reset_jobs").select("auth_user_id,state").eq("id",id).eq("state","done").maybeSingle();
   const sid=new URL(req.url).searchParams.get("subscriptionId");
   if(!reset||!sid||!/^[a-z0-9]{32}$/i.test(sid))return NextResponse.json({ok:false},{status:404});
   const sub=await mpRequest("/preapproval/"+encodeURIComponent(sid));
   if(String(sub.external_reference)!==reset.auth_user_id)return NextResponse.json({ok:false},{status:409});
   return NextResponse.json({ok:true,id:sub.id,status:sub.status,created:sub.date_created,modified:sub.last_modified});
 }

 if(new URL(req.url).searchParams.get("inspect")==="1") {
   const {data:slot}=await supabaseAdmin.from("mp_checkout_plans").select("plan_id").eq("id",id).maybeSingle();
   if(!slot?.plan_id)return NextResponse.json({ok:false,error:"Plan not found"},{status:404});
   try {
     const plan=await mpRequest("/preapproval_plan/"+encodeURIComponent(slot.plan_id));
     const result=await mpRequest("/preapproval/search?preapproval_plan_id="+encodeURIComponent(slot.plan_id)+"&limit=20");
     const subscriptions=[];
     for(const hit of result.results??[]) {
       const sub=await mpRequest("/preapproval/"+encodeURIComponent(hit.id));
       if(sub.preapproval_plan_id!==slot.plan_id)continue;
       const invoices=await mpRequest("/authorized_payments/search?preapproval_id="+encodeURIComponent(sub.id)+"&limit=15");
       let localStatus;
       if(new URL(req.url).searchParams.get("reconcile")==="1"&&["authorized","paused"].includes(sub.status)) {
         const result=await syncMercadoPagoSubscriptionById(sub.id);
         localStatus=result.subscription_status;
         after(async()=>{await processBillingDeliveries(result.userId);});
       }
       subscriptions.push({id:sub.id,status:sub.status,localStatus,created:sub.date_created,modified:sub.last_modified,
         invoices:(invoices.results??[]).map((invoice:any)=>({id:invoice.id,status:invoice.status,amount:invoice.transaction_amount,paymentStatus:invoice.payment?.status,paymentId:invoice.payment?.id}))});
     }
     return NextResponse.json({ok:true,planId:slot.plan_id,planStatus:plan.status,subscriptions});
   } catch(error) { return NextResponse.json({ok:false,error:error instanceof Error?error.message:"Provider lookup failed"},{status:502}); }
 }

 const {data:attempt,error}=await supabaseAdmin.from("mp_checkout_plans").select("user_id").eq("id",id).eq("state","retired").maybeSingle();
 if(error||!attempt)return NextResponse.json({ok:false,error:"No failed attempt found"},{status:404});
 const {data:profile}=await supabaseAdmin.from("users").select("*").eq("id",attempt.user_id).single();
 if(!profile||profile.owner_access||profile.registration_completed_at!==null||profile.last_payment_at||profile.mercadopago_subscription_id)return NextResponse.json({ok:false,error:"Not an unpaid registration"},{status:409});
 try {
   const token=compactCheckoutToken(profile.auth_user_id,profile.email);
   const back="https://idastral.com/gracias?userId="+encodeURIComponent(profile.auth_user_id)+"&checkoutToken="+encodeURIComponent(token);
   const checkout=await planCheckout(profile.id,back);
   return NextResponse.json({ok:true,planId:checkout.planId,checkoutHost:new URL(checkout.init_point).hostname});
 } catch(error) {
   return NextResponse.json({ok:false,status:error instanceof MercadoPagoRequestError?error.status:500,message:error instanceof MercadoPagoRequestError?error.providerMessage:error instanceof Error?error.message:"Unexpected error"});
 }
}
