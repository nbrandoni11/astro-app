import { supabaseAdmin } from "./supabase-admin";

// Called only after the payment and recurring invoice have been independently
// verified with Mercado Pago. A pending registration has no Auth account yet.
export async function completePaidRegistration(profile:any) {
 if(profile.registration_completed_at !== null)return;
 if(!profile.auth_user_id||!profile.email)throw new Error("Registro pendiente incompleto");
 const {data:existing,error:lookupError}=await supabaseAdmin.auth.admin.getUserById(profile.auth_user_id);
 if(lookupError && lookupError.status!==404 && lookupError.code!=="user_not_found")throw lookupError;
 if(existing?.user && existing.user.email?.trim().toLowerCase()!==profile.email.trim().toLowerCase())throw new Error("La cuenta no corresponde al registro");
 if(!existing?.user) {
   const {data,error}=await supabaseAdmin.auth.admin.createUser({
     id:profile.auth_user_id,email:profile.email,email_confirm:true,
   });
   if(error)throw error;
   if(data.user?.id!==profile.auth_user_id)throw new Error("No se pudo completar la cuenta");
 }
 const {error}=await supabaseAdmin.from("users").update({registration_completed_at:new Date().toISOString()})
   .eq("id",profile.id).eq("auth_user_id",profile.auth_user_id).is("registration_completed_at",null);
 if(error)throw error;
}
