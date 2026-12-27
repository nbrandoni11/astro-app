import test from "node:test";
import assert from "node:assert/strict";
import {compactCheckoutToken,checkoutToken,validCheckoutToken} from "../src/lib/checkout-token";
test("return URLs stay under Mercado Pago's 255 character limit even with a long email",()=>{
 process.env.CRON_SECRET="test-return-signing-only";
 const id="00000000-0000-4000-8000-000000000000";
 const email="a".repeat(64)+"@"+"b".repeat(63)+"."+"c".repeat(63)+".example.com";
 const token=compactCheckoutToken(id,email);
 const url="https://idastral.com/gracias?userId="+id+"&checkoutToken="+token;
 assert.ok(url.length<=255,String(url.length));
 assert.equal(validCheckoutToken(token,id,email),true);
 assert.equal(validCheckoutToken(token,id),true);
 assert.equal(url.includes(email),false);
});
test("compact return tokens reject another account, another email, tampering and expiry",()=>{
 process.env.CRON_SECRET="test-return-signing-only";
 const token=compactCheckoutToken("account-A","account@example.com");
 assert.equal(validCheckoutToken(token,"account-B"),false);
 assert.equal(validCheckoutToken(token,"account-A","other@example.com"),false);
 assert.equal(validCheckoutToken(token+"x","account-A"),false);
 const realNow=Date.now;Date.now=()=>realNow()+86400001;
 try{assert.equal(validCheckoutToken(token,"account-A"),false);}finally{Date.now=realNow;}
});
test("previous registration links remain valid without accepting appended token segments",()=>{
 process.env.CRON_SECRET="test-return-signing-only";
 const token=checkoutToken("account-A","account@example.com");
 assert.equal(validCheckoutToken(token,"account-A","account@example.com"),true);
 assert.equal(validCheckoutToken(token+".extra","account-A"),false);
});
