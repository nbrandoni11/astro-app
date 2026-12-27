import { supabaseAdmin } from "./supabase-admin";
import { mpRequest } from "./mercadopago-checkout-plan";

// Only a server-side job explicitly queued for an identified unpaid test account
// may reset it. Never deletes an owner, a paid account or an authorized debit.
export async function processRegistrationResets(jobId?:string) {
 let query=supabaseAdmin.from("registration_reset_jobs").select("*").eq("state","pending");
 if(jobId)query=query.eq("id",jobId);
 const {data:jobs,error}=await query.limit(jobId?1:5);
 if(error)throw error;
 for(const job of jobs??[]) {
   const {data:claimed,error:claimError}=await supabaseAdmin.from("registration_reset_jobs").update({state:"running"}).eq("id",job.id).eq("state","pending").select("id").maybeSingle();
   if(claimError||!claimed)continue;
   try {
     const {data:profile,error:profileError}=await supabaseAdmin.from("users").select("*").eq("id",job.user_id).maybeSingle();
     if(profileError)throw profileError;
     if(profile) {
       if(profile.auth_user_id!==job.auth_user_id||profile.email?.toLowerCase()!==job.email.toLowerCase()||
          profile.owner_access||profile.last_payment_at||profile.subscription_paid_until||profile.subscription_status==="active")throw new Error("La cuenta no es un registro de prueba impago");
       const {count,error:paymentError}=await supabaseAdmin.from("billing_payments").select("payment_id",{head:true,count:"exact"}).eq("user_id",profile.id);
       if(paymentError||count!==0)throw new Error("La cuenta tiene pagos o no se pudo verificarlos");
       if(profile.mercadopago_subscription_id) {
         const id=profile.mercadopago_subscription_id;
         const subscription=await mpRequest("/preapproval/"+encodeURIComponent(id));
         if(subscription.id!==id||String(subscription.external_reference)!==job.auth_user_id)throw new Error("Suscripción no vinculada al registro");
         if(subscription.status==="pending") {
           const cancelled=await mpRequest("/preapproval/"+encodeURIComponent(id),{status:"cancelled"},"PUT");
           if(cancelled.id!==id||!["cancelled","canceled"].includes(cancelled.status))throw new Error("No se pudo cerrar el intento de pago");
         } else if(!["cancelled","canceled"].includes(subscription.status))throw new Error("El pago ya fue autorizado; no se borró la cuenta");
       }
       const {data:plans,error:plansError}=await supabaseAdmin.from("mp_checkout_plans").select("plan_id,subscription_id").eq("user_id",profile.id);
       if(plansError)throw plansError;
       if(plans?.some(p=>p.subscription_id))throw new Error("Existe una suscripción vinculada al checkout");
       for(const plan of plans??[])if(plan.plan_id)await mpRequest("/preapproval_plan/"+encodeURIComponent(plan.plan_id),{status:"cancelled"},"PUT");
       const {data:auth,error:authError}=await supabaseAdmin.auth.admin.getUserById(job.auth_user_id);
       if(authError&&authError.status!==404&&authError.code!=="user_not_found")throw authError;
       if(auth?.user) {
         if(auth.user.email?.toLowerCase()!==job.email.toLowerCase())throw new Error("El acceso no coincide con el registro");
         const {error:deleteError}=await supabaseAdmin.auth.admin.deleteUser(job.auth_user_id);
         if(deleteError)throw deleteError;
       }
       for(const table of ["mp_checkout_plans","daily_horoscopes"]) {
         const {error}=await supabaseAdmin.from(table).delete().eq("user_id",profile.id);
         if(error)throw error;
       }
       const {error:deleteError}=await supabaseAdmin.from("users").delete().eq("id",profile.id).eq("auth_user_id",job.auth_user_id);
       if(deleteError)throw deleteError;
     }
     const {error:doneError}=await supabaseAdmin.from("registration_reset_jobs").update({state:"done",completed_at:new Date().toISOString()}).eq("id",job.id);
     if(doneError)throw doneError;
   } catch(error) {
     await supabaseAdmin.from("registration_reset_jobs").update({state:"blocked",error:error instanceof Error?error.message:"No se pudo completar el reinicio"}).eq("id",job.id);
   }
 }
}
