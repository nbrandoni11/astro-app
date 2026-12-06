import type {SupabaseClient} from '@supabase/supabase-js';
import {decryptInstagramToken,encryptInstagramToken} from './instagram-token-crypto';
import {refreshInstagramToken} from './instagram-auth';

/** Refresh only eligible tokens nearing expiry. Never log or return token material to a client. */
export async function getInstagramConnection(db:SupabaseClient,key:string,now=new Date()) {
 const {data,error}=await db.from('instagram_connection').select('*').eq('id',true).maybeSingle();
 if(error||!data)throw new Error('Instagram is not connected');
 const expiry=Date.parse(data.token_expires_at),issued=Date.parse(data.token_issued_at),time=now.getTime();
 if(!Number.isFinite(expiry)||!Number.isFinite(issued)||expiry<=time)throw new Error('Instagram token expired; reconnect required');
 let accessToken=decryptInstagramToken(data.encrypted_token,key);
 if(expiry-time<14*86400000 && time-issued>=86400000){
  const refreshed=await refreshInstagramToken(accessToken);
  const encrypted=encryptInstagramToken(refreshed.accessToken,key);
  const {data:saved,error:saveError}=await db.from('instagram_connection').update({encrypted_token:encrypted,token_issued_at:now.toISOString(),token_expires_at:new Date(time+refreshed.expiresIn*1000).toISOString(),updated_at:now.toISOString()}).eq('id',true).eq('encrypted_token',data.encrypted_token).select('id').maybeSingle();
  if(saveError)throw new Error('Could not persist refreshed Instagram token');
  if(!saved)throw new Error('Instagram token changed concurrently; retry later');
  accessToken=refreshed.accessToken;
 }
 return {accountId:String(data.account_id),accessToken};
}
