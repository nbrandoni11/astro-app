import type {SupabaseClient} from '@supabase/supabase-js';
import {decryptInstagramToken} from './instagram-token-crypto';

/** Unified Login tokens have configuration-dependent expiry. Never apply Instagram Login's 60-day refresh. */
export async function getInstagramConnection(db:SupabaseClient,key:string,now=new Date()) {
 const {data,error}=await db.from('instagram_connection').select('*').eq('id',true).maybeSingle();
 if(error||!data)throw new Error('Instagram is not connected');
 if(data.token_expires_at && (!Number.isFinite(Date.parse(data.token_expires_at))||Date.parse(data.token_expires_at)<=now.getTime())) throw new Error('Instagram token expired; reconnect required');
 return {accountId:String(data.account_id),accessToken:decryptInstagramToken(data.encrypted_token,key)};
}
