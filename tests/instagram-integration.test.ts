import {test} from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {prepareInstagramContent} from '../src/lib/instagram-content';
import {instagramImageNames} from '../src/lib/instagram-assets';
import {InstagramClient,publishCarousel,type PublicationStore} from '../src/lib/instagram-publisher';

test('prepares a daily batch once, publishes seven simulated assets, and excludes a duplicate',async()=>{
 const date='2026-12-06';let renders=0;let row:any={content_date:date,status:'ready',assets_status:'pending',assets_attempts:0,assets_retryable:true,assets_next_attempt_at:null,caption_override:null,horoscope:{date,horoscope:JSON.stringify({caption:'Caption existente'})}};
 const saved=new Map<string,Uint8Array>();const db:any={from(){let update:any=null;const filters:[string,unknown][]=[];
  const q:any={select(){return q},update(x:any){update=x;return q},eq(k:string,v:unknown){filters.push([k,v]);return q},single:async()=>({data:{...row},error:null}),maybeSingle:async()=>{if(filters.some(([k,v])=>row[k]!==v))return {data:null,error:null};if(update)row={...row,...update};return {data:{...row},error:null}}};return q;
 },storage:{from(){return {download:async(path:string)=>saved.has(path)?{data:new Blob([saved.get(path)! as any]),error:null}:{data:null,error:{statusCode:'404'}},upload:async(path:string,bytes:Uint8Array)=>{saved.set(path,bytes);return {error:null}},createSignedUrls:async(paths:string[])=>({data:paths.map(path=>({signedUrl:`https://assets.example.com/${path}`})),error:null})}}}};
 const zip=new JSZip();for(const name of instagramImageNames)zip.file(name,Uint8Array.from([255,216,255,217]));const payload=await zip.generateAsync({type:'uint8array'});
 const request:typeof fetch=async(input)=>{if(String(input).includes('generate-daily-images')){renders++;return new Response(new Uint8Array(payload))}return Response.json({date})};
 const content=await prepareInstagramContent(db,'https://example.test','fake',request,date);const again=await prepareInstagramContent(db,'https://example.test','fake',request,date);
 assert.equal(renders,1);assert.equal(saved.size,8);assert.equal(again.caption,'Caption existente');
 let state='pending',publishes=0,nextId=0;
 const store:PublicationStore={async claim(){if(state!=='pending')return false;state='preparing';return true},async markPublishing(){state='publishing'},async markPublished(){state='published'},async markFailure(_d,s){state=s}};
 const api:typeof fetch=async(input,init)=>{const url=String(input),body=new URLSearchParams(String(init?.body));if(url.includes('media_publish')){publishes++;return Response.json({id:'900'})}if(url.includes('status_code'))return Response.json({status_code:'FINISHED'});if(body.get('media_type')==='CAROUSEL')return Response.json({id:'800'});return Response.json({id:String(++nextId)})};
 const client=new InstagramClient('fake','123','v27.0',api);
 assert.equal(await publishCarousel(client,store,content.date,content.imageUrls,content.caption),'published');
 assert.equal(await publishCarousel(client,store,again.date,again.imageUrls,again.caption),'skipped');assert.equal(publishes,1);
});
