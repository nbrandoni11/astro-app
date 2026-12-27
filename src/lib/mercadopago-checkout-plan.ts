import { supabaseAdmin } from "./supabase-admin";
import type { MercadoPagoSubscription } from "./mercadopago-subscription";

export class MercadoPagoRequestError extends Error {
 constructor(public status:number,public providerMessage:string) { super("No pudimos preparar el pago en Mercado Pago. Intentá nuevamente en unos minutos."); }
}
function providerMessage(data:any) {
 return String(data?.message||data?.error||"Solicitud rechazada").replace(/https?:\/\/\S+/gi,"[URL]").replace(/[^\s@]+@[^\s@]+/g,"[email]").slice(0,350);
}
export async function mpRequest(path:string, body?:unknown, method=body ? "POST" : "GET") {
 const response=await fetch("https://api.mercadopago.com"+path,{
   method,headers:{Authorization:"Bearer "+process.env.MP_ACCESS_TOKEN,...(body?{"Content-Type":"application/json"}:{})},
   ...(body?{body:JSON.stringify(body)}:{}),cache:"no-store",signal:AbortSignal.timeout(20000),
 });
 const data=await response.json();
 if(!response.ok) {
   const message=providerMessage(data);
   console.error("[mercadopago-api]",JSON.stringify({path:path.split("?")[0],status:response.status,message}));
   throw new MercadoPagoRequestError(response.status,message);
 }
 return data;
}
export function assertMonthlyPlan(plan:any) {
 if(plan.auto_recurring?.frequency!==1 || plan.auto_recurring.frequency_type!=="months" ||
    Number(plan.auto_recurring.transaction_amount)!==4990 || plan.auto_recurring.currency_id!=="ARS")throw new Error("Plan mensual inválido");
}
function checkoutUrl(value:unknown) {
 const url=new URL(String(value));
 if(url.protocol!=="https:" || url.hostname!=="www.mercadopago.com.ar" || url.pathname!=="/subscriptions/checkout")throw new Error("Enlace de pago inválido");
 return url.href;
}
export async function planCheckout(userId:string, backUrl:string) {
 const {data:slot,error}=await supabaseAdmin.rpc("reserve_mp_checkout_plan",{p_user_id:userId});
 if(error||!slot?.id)throw new Error("No pudimos reservar el checkout");
 if(slot.plan_id) {
   const plan=await mpRequest("/preapproval_plan/"+encodeURIComponent(slot.plan_id));
   assertMonthlyPlan(plan);
   if(String(plan.external_reference)!==slot.id||plan.status!=="active")throw new Error("Este checkout ya no está disponible");
   // Keep the signed return URL fresh when an unfinished checkout is retried.
   await mpRequest("/preapproval_plan/"+encodeURIComponent(slot.plan_id),{back_url:backUrl},"PUT");
   return {planId:slot.plan_id,init_point:checkoutUrl(plan.init_point),reused:true};
 }
 // A concurrent request will see 'creating' and must wait; only this request
 // claims the slot through a compare-and-set before contacting Mercado Pago.
 const {data:claimed,error:claimError}=await supabaseAdmin.from("mp_checkout_plans").update({state:"creating",init_point:"creating"})
   .eq("id",slot.id).is("init_point",null).select("id").maybeSingle();
 if(claimError||!claimed)throw new Error("Estamos preparando tu pago. Intentá nuevamente en unos segundos.");
 try {
 const plan=await mpRequest("/preapproval_plan",{
   reason:"ID Astral - Suscripción mensual",external_reference:slot.id,
   auto_recurring:{frequency:1,frequency_type:"months",transaction_amount:4990,currency_id:"ARS"},
   back_url:backUrl,
 });
 assertMonthlyPlan(plan);
 if(!plan.id||String(plan.external_reference)!==slot.id)throw new Error("Respuesta de plan inválida");
 const url=checkoutUrl(plan.init_point);
 const {data:saved,error:saveError}=await supabaseAdmin.from("mp_checkout_plans")
   .update({plan_id:String(plan.id),init_point:url,state:"open"}).eq("id",slot.id).eq("state","creating").select("id").maybeSingle();
 if(saveError||!saved)throw new Error("No pudimos guardar el checkout");
 return {planId:String(plan.id),init_point:url,reused:false};
 } catch(error) {
   await supabaseAdmin.from("mp_checkout_plans").update({state:"retired"}).eq("id",slot.id).eq("state","creating");
   throw error;
 }
}

// Lookup is ONLY by a server-created plan ID. The payer email/id is deliberately
// not unique and is never used to choose the beneficiary account.
export async function subscriptionProfile(subscription:MercadoPagoSubscription) {
 const {data:existing,error}=await supabaseAdmin.from("users").select("*").eq("mercadopago_subscription_id",subscription.id).maybeSingle();
 if(error)throw error;
 if(!subscription.preapproval_plan_id) {
   if(!existing||String(subscription.external_reference)!==existing.auth_user_id)throw new Error("Suscripción no vinculada al perfil");
   return existing;
 }
 assertMonthlyPlan(subscription);
 const {data:slot,error:slotError}=await supabaseAdmin.from("mp_checkout_plans").select("*").eq("plan_id",subscription.preapproval_plan_id).maybeSingle();
 if(slotError||!slot||slot.state==="retired"||(existing&&existing.id!==slot.user_id)||
    (slot.subscription_id&&slot.subscription_id!==subscription.id))throw new Error("Suscripción no vinculada al plan");
 const invitation=await mpRequest("/preapproval_plan/"+encodeURIComponent(subscription.preapproval_plan_id));
 assertMonthlyPlan(invitation);
 if(String(invitation.external_reference)!==slot.id)throw new Error("Plan no vinculado al checkout");
 const {data:bound,error:bindError}=await supabaseAdmin.rpc("bind_mp_checkout_subscription",{
   p_plan_id:subscription.preapproval_plan_id,p_subscription_id:subscription.id,p_status:subscription.status,
 });
 if(bindError||!bound)throw new Error("Ya existe otra suscripción para esta cuenta");
 // Closing the individual invitation prevents it from being reused for a new
 // subscription. It does not cancel the subscription already created from it.
 if(invitation.status==="active")await mpRequest("/preapproval_plan/"+encodeURIComponent(subscription.preapproval_plan_id),{status:"cancelled"},"PUT");
 const {data:profile,error:profileError}=await supabaseAdmin.from("users").select("*").eq("id",slot.user_id).single();
 if(profileError||!profile)throw new Error("Perfil no disponible");
 return profile;
}

export async function discoverPlanSubscription(userId:string) {
 const {data:slots,error}=await supabaseAdmin.from("mp_checkout_plans").select("plan_id,subscription_id,state")
   .eq("user_id",userId).in("state",["open","bound"]).order("created_at",{ascending:false}).limit(1);
 if(error)throw error;
 const slot=slots?.[0];
 if(!slot?.plan_id)return null;
 if(slot.subscription_id)return slot.subscription_id as string;
 const result=await mpRequest("/preapproval/search?preapproval_plan_id="+encodeURIComponent(slot.plan_id)+"&limit=20");
 // Never infer association from a return URL, a payer email or a search hit
 // without verifying the authoritative subscription again in subscriptionProfile.
 const matches=(result.results??[]).filter((s:any)=>s.preapproval_plan_id===slot.plan_id&&["authorized","paused"].includes(s.status));
 if(matches.length>1)throw new Error("Hay más de una suscripción para este checkout");
 return matches[0]?.id ? String(matches[0].id) : null;
}
