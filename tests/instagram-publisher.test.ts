import { test } from 'node:test';
import assert from 'node:assert/strict';
import { InstagramClient, publishCarousel, type PublicationStore } from '../src/lib/instagram-publisher';

const images=Array.from({length:7},(_,i)=>`https://example.test/${i}.jpg`);
const makeStore=()=>{
  let state='pending'; let media='';
  const store:PublicationStore={
    async claim(){if(state!=='pending'&&state!=='retry')return false;state='preparing';return true},
    async markPublishing(){state='publishing'},async markPublished(_d,id){state='published';media=id},
    async markFailure(_d,s){state=s},
  };
  return {store,getState:()=>state,getMedia:()=>media};
};

test('publishes seven items once and excludes duplicates',async()=>{
  let item=0;let publishes=0;
  const request:typeof fetch=async (input,init)=>{
    const url=String(input); assert.equal(new URL(url).hostname,'graph.facebook.com'); const body=new URLSearchParams(String(init?.body));
    if(url.includes('media_publish')){publishes++;return Response.json({id:'900'})}
    if(url.includes('?fields=status_code'))return Response.json({status_code:'FINISHED'});
    if(body.get('media_type')==='CAROUSEL'){assert.equal(body.get('children')!.split(',').length,7);assert.equal(body.get('caption'),'caption');return Response.json({id:'800'})}
    return Response.json({id:String(++item)});
  };
  const client=new InstagramClient('test-token','123','v24.0',request);const s=makeStore();
  assert.equal(await publishCarousel(client,s.store,'2026-12-06',images,'caption'),'published');
  assert.equal(await publishCarousel(client,s.store,'2026-12-06',images,'caption'),'skipped');
  assert.equal(s.getMedia(),'900');assert.equal(publishes,1);
});

test('uncertain publish is never retried as a new publication',async()=>{
  let item=0;let publishes=0;
  const request:typeof fetch=async(input,init)=>{
    const url=String(input);const body=new URLSearchParams(String(init?.body));
    if(url.includes('media_publish')){publishes++;throw new Error('timeout')}
    if(url.includes('?fields=status_code'))return Response.json({status_code:'FINISHED'});
    if(body.get('media_type')==='CAROUSEL')return Response.json({id:'800'});
    return Response.json({id:String(++item)});
  };
  const s=makeStore();const client=new InstagramClient('test-token','123','v24.0',request);
  assert.equal(await publishCarousel(client,s.store,'2026-12-06',images,'caption'),'uncertain');
  assert.equal(await publishCarousel(client,s.store,'2026-12-06',images,'caption'),'skipped');
  assert.equal(publishes,1);
});

test('transient preparation failure is retryable without publishing',async()=>{
  let calls=0;const request:typeof fetch=async()=>{calls++;return Response.json({error:{code:4,is_transient:true}},{status:429})};
  const s=makeStore();const client=new InstagramClient('test-token','123','v24.0',request);
  assert.equal(await publishCarousel(client,s.store,'2026-12-06',images,'caption'),'retry');
  assert.equal(s.getState(),'retry');assert.equal(calls,1);
});
test('revoked token is recorded as terminal, never as a transient retry',async()=>{
 let error='';const store:PublicationStore={async claim(){return true},async markPublishing(){},async markPublished(){},async markFailure(_date,state,message){assert.equal(state,'failed');error=message}};
 const client=new InstagramClient('fake-secret','123','v27.0',async()=>Response.json({error:{code:190,message:'fake-secret'}},{status:400}));
 assert.equal(await publishCarousel(client,store,'2026-12-06',images,'caption'),'failed');assert.match(error,/\(190\)$/);assert.ok(!error.includes('fake-secret'));
});

test('resumes the same pending carousel instead of creating it again',async()=>{
 let state='pending',container:string|null=null,creates=0,polls=0,publishes=0;
 const store:PublicationStore={async claim(){if(!['pending','retry'].includes(state))return false;state='preparing';return true},getContainer(){return container},async saveContainer(_d,id){container=id},async markPublishing(){state='publishing'},async markPublished(){state='published'},async markFailure(_d,s){state=s}};
 const request:typeof fetch=async(input,init)=>{const url=String(input),body=new URLSearchParams(String(init?.body));if(url.includes('media_publish')){publishes++;return Response.json({id:'900'})}if(url.includes('status_code'))return Response.json({status_code:++polls===1?'IN_PROGRESS':'FINISHED'});if(body.get('media_type')==='CAROUSEL')return Response.json({id:'800'});return Response.json({id:String(++creates)})};
 const client=new InstagramClient('fake','123','v27.0',request);
 assert.equal(await publishCarousel(client,store,'2026-12-06',images,'caption'),'retry');
 assert.equal(await publishCarousel(client,store,'2026-12-06',images,'caption'),'published');
 assert.equal(creates,7);assert.equal(publishes,1);
});

test('an exhausted time budget retries safely without contacting Meta',async()=>{
 let calls=0;const s=makeStore();const client=new InstagramClient('fake','123','v27.0',async()=>{calls++;return Response.json({id:'1'})});
 assert.equal(await publishCarousel(client,s.store,'2026-12-07',images,'caption',Date.now()-1),'retry');
 assert.equal(calls,0);assert.equal(s.getState(),'retry');
});

test('an interruption after marking publishing is uncertain and cannot be retried',async()=>{
 let state='pending',publishes=0;const old=Date.now;let now=100;
 const store:PublicationStore={async claim(){if(state!=='pending')return false;state='preparing';return true},getContainer(){return '800'},async markPublishing(){state='publishing';now=201},async markPublished(){state='published'},async markFailure(_d,s){state=s}};
 const client=new InstagramClient('fake','123','v27.0',async(input)=>{if(String(input).includes('media_publish'))publishes++;return Response.json({status_code:'FINISHED'})});
 try{Date.now=()=>now;assert.equal(await publishCarousel(client,store,'2026-12-07',images,'caption',200),'uncertain');assert.equal(await publishCarousel(client,store,'2026-12-07',images,'caption',200),'skipped');assert.equal(publishes,0)}finally{Date.now=old}
});

test('publicacion zodiacal simulada de trece y resultado ambiguo sin duplicado',async()=>{let items=0,publishes=0;const s=makeStore();const client=new InstagramClient('fake','123','v27.0',async(input,init)=>{const u=String(input),body=new URLSearchParams(String(init?.body));if(u.includes('media_publish')){publishes++;throw Error('timeout')}if(u.includes('status_code'))return Response.json({status_code:'FINISHED'});if(body.get('media_type')==='CAROUSEL'){assert.equal(body.get('children')?.split(',').length,13);return Response.json({id:'800'})}return Response.json({id:String(++items)})});const images13=Array.from({length:13},(_,i)=>`https://example.test/${i}.jpg`);assert.equal(await publishCarousel(client,s.store,'2026-12-07',images13,'caption',Infinity,13),'uncertain');assert.equal(await publishCarousel(client,s.store,'2026-12-07',images13,'caption',Infinity,13),'skipped');assert.equal(items,13);assert.equal(publishes,1);});
