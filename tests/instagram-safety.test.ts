import {test} from 'node:test';
import assert from 'node:assert/strict';

test('publication is disabled without the explicit production approval, even for manual requests',async()=>{
 process.env.SUPABASE_URL='https://example.invalid';process.env.SUPABASE_SERVICE_ROLE_KEY='fake';
 const oldApproval=process.env.INSTAGRAM_PUBLISH_APPROVED,oldEnvironment=process.env.VERCEL_ENV;
 try{
  const {runInstagramWorker}=await import('../src/lib/instagram-worker');
  delete process.env.INSTAGRAM_PUBLISH_APPROVED;process.env.VERCEL_ENV='production';
  assert.deepEqual(await runInstagramWorker({manual:true}),{status:'disabled'});
  process.env.INSTAGRAM_PUBLISH_APPROVED='true';process.env.VERCEL_ENV='preview';
  assert.deepEqual(await runInstagramWorker({manual:true}),{status:'disabled'});
 }finally{
  if(oldApproval===undefined)delete process.env.INSTAGRAM_PUBLISH_APPROVED;else process.env.INSTAGRAM_PUBLISH_APPROVED=oldApproval;
  if(oldEnvironment===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=oldEnvironment;
 }
});
