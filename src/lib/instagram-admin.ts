import {createClient} from './supabase-server';

/** Explicit allowlist; a normal signed-in subscriber is never an administrator. */
export async function isInstagramAdmin(){
 const allowed=(process.env.INSTAGRAM_ADMIN_USER_IDS??'').split(',').map(s=>s.trim()).filter(Boolean);
 if(!allowed.length)return false;
 const supabase=await createClient();const {data:{user},error}=await supabase.auth.getUser();
 return !error&&!!user&&allowed.includes(user.id);
}
export function sameApplicationOrigin(request:Request){
 try{const expected=process.env.VERCEL_ENV==='preview'?`https://${process.env.VERCEL_URL}`:process.env.APP_URL;return !!expected&&new URL(request.headers.get('origin')??'').origin===new URL(expected).origin}catch{return false}
}
