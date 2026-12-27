import test from "node:test";
import assert from "node:assert/strict";
import { existingCheckoutForPayer, normalizePayerEmail } from "../src/lib/checkout-payer";
import { checkoutToken, validCheckoutToken } from "../src/lib/checkout-token";

const pending = {id:"pending-1",status:"pending",external_reference:"astral-user",payer_email:"old@example.com",init_point:"https://www.mercadopago.com.ar/checkout/old"};

test("payer email is independent of the signed ID Astral login identity", () => {
  process.env.CRON_SECRET = "test-only-checkout-key";
  const token = checkoutToken("astral-user", "login@example.com");
  const payer = normalizePayerEmail("  Payment@Example.com ");
  assert.equal(payer, "payment@example.com");
  assert.equal(validCheckoutToken(token, "astral-user", "login@example.com"), true);
  assert.equal(validCheckoutToken(token, "astral-user", payer), false);
  assert.equal(validCheckoutToken(token, "another-user", "login@example.com"), false);
});
test("malformed payment emails are rejected", () => {
  for (const email of ["", "x", "a@b", "a b@example.com", "a@example.com\nBcc:x", null, {}, "a".repeat(255)+"@example.com"]) {
    assert.throws(() => normalizePayerEmail(email));
  }
});
test("the same payer reuses an unpaid checkout without mutations", async () => {
  const result = await existingCheckoutForPayer({...pending,payer_email:"OLD@example.com"}, "astral-user", "old@example.com", async()=>{throw new Error("must not mutate");});
  assert.deepEqual(result,{subscriptionId:"pending-1",init_point:pending.init_point,reused:true});
});
test("a changed payer retires the old unpaid checkout before allowing replacement", async () => {
  let calls = 0;
  const result = await existingCheckoutForPayer(pending, "astral-user", "new@example.com", async(url, options) => {
    calls++;
    assert.equal(String(url),"https://api.mercadopago.com/preapproval/pending-1");
    assert.equal(options?.method,"PUT");
    assert.deepEqual(JSON.parse(String(options?.body)),{status:"cancelled"});
    return Response.json({id:"pending-1",status:"cancelled"});
  });
  assert.equal(result,null); assert.equal(calls,1);
});
test("a failed cancellation blocks replacement instead of creating duplicate subscriptions", async () => {
  for (const response of [Response.json({error:"unavailable"},{status:503}),Response.json({id:"pending-1",status:"authorized"}),Response.json({id:"other",status:"cancelled"})]) {
    await assert.rejects(existingCheckoutForPayer(pending,"astral-user","new@example.com",async()=>response),/reemplazar/);
  }
});
test("active or paused subscriptions never change payer or create a second subscription", async () => {
  for (const status of ["authorized","paused"]) {
    const result=await existingCheckoutForPayer({...pending,status},"astral-user","new@example.com",async()=>{throw Error("must not mutate");});
    assert.equal(result?.manageExisting,true);
  }
});
test("another account and unknown states fail closed without API mutations", async () => {
  const request=async()=>{throw Error("must not mutate");};
  await assert.rejects(existingCheckoutForPayer(pending,"other-user","new@example.com",request),/vinculada/);
  await assert.rejects(existingCheckoutForPayer({...pending,status:"unknown"},"astral-user","new@example.com",request),/desconocido/);
});
test("an already cancelled checkout can be replaced without mutations", async () => {
  assert.equal(await existingCheckoutForPayer({...pending,status:"cancelled"},"astral-user","new@example.com",async()=>{throw Error("must not mutate");}),null);
});
