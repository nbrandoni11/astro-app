import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { planCheckout, MercadoPagoRequestError } from "@/lib/mercadopago-checkout-plan";
import { compactCheckoutToken } from "@/lib/checkout-token";
export const maxDuration=120;
// A targeted checkout preparation probe. It cannot pay, authorize a debit,
// create an Auth account or change another account's billing.
export async function POST(req:Request,{params}:{params:Promise<{id:string}>}) {
 if(!process.env.CRON_SECRET||req.headers.get("authorization")!=="Bearer "+process.env.CRON_SECRET)return NextResponse.json({ok:false},{status:401});
 const {id}=await params;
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
