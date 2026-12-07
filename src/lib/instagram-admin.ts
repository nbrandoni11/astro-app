import {createClient} from './supabase-server';

/** Explicit allowlist; a normal signed-in subscriber is never an administrator. */
export async function isInstagramAdmin(){
 const allowed=(process.env.INSTAGRAM_ADMIN_USER_IDS??'').split(',').map(s=>s.trim()).filter(Boolean);
 if(!allowed.length)return false;
 const supabase=await createClient();const {data:{user},error}=await supabase.auth.getUser();
 return !error&&!!user&&allowed.includes(user.id);
}
export function sameApplicationOrigin(request:Request){
 try{return !!process.env.APP_URL&&new URL(request.headers.get('origin')??'').origin===new URL(process.env.APP_URL).origin}catch{return false}
}
