import { createHmac, timingSafeEqual } from 'node:crypto';
export function checkoutToken(userId:string,email:string) {
 const data=Buffer.from(JSON.stringify({userId,email:email.toLowerCase(),expires:Date.now()+86400000})).toString('base64url');
 const key=process.env.CRON_SECRET; if(!key) throw new Error('Checkout signing not configured');
 return `${data}.${createHmac('sha256',key).update(data).digest('base64url')}`;
}
// Compact signed return proof keeps Mercado Pago's back_url below 255 chars.
// Registration tokens already issued remain valid through the legacy branch.
function returnEmailHash(email:string) {
 const key=process.env.CRON_SECRET;if(!key)throw new Error("Checkout signing not configured");
 return createHmac("sha256",key).update("id-astral:return-email:v2:"+email.trim().toLowerCase()).digest().subarray(0,16).toString("base64url");
}
function returnSignature(userId:string,expiry:string,emailHash:string) {
 return createHmac("sha256",process.env.CRON_SECRET!).update("id-astral:checkout-return:v2:"+userId+":"+expiry+":"+emailHash).digest();
}
export function compactCheckoutToken(userId:string,email:string) {
 const hash=returnEmailHash(email);
 const expiry=Math.floor((Date.now()+86400000)/1000).toString(36);
 return "v2."+expiry+"."+hash+"."+returnSignature(userId,expiry,hash).toString("base64url");
}
export function validCheckoutToken(token:unknown,userId:string,email?:string) {
 try {
  if(typeof token!=='string'||token.length>2000||!process.env.CRON_SECRET)return false;
  if(token.startsWith("v2.")) {
   if(!/^v2\.[0-9a-z]{6,10}\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}$/.test(token))return false;
   const [,expiry,hash,sig]=token.split(".");
   if(parseInt(expiry,36)*1000<=Date.now() || (email&&hash!==returnEmailHash(email)))return false;
   const received=Buffer.from(sig,"base64url"),expected=returnSignature(userId,expiry,hash);
   return received.length===expected.length&&timingSafeEqual(received,expected);
  }
  if(token.split(".").length!==2)return false;
  const [data,sig]=token.split('.');
  const a=Buffer.from(sig??'','base64url'), b=createHmac('sha256',process.env.CRON_SECRET).update(data).digest();
  if(a.length!==b.length||!timingSafeEqual(a,b))return false;
  const p=JSON.parse(Buffer.from(data,'base64url').toString());
  return p.userId===userId && (!email||p.email===email.toLowerCase()) && p.expires>Date.now();
 }catch{return false;}
}
