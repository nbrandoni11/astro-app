import {test} from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {instagramImageNames,saveInstagramAssets,instagramSignedUrls,isPublicHttpsUrl} from '../src/lib/instagram-assets';

test('stores seven existing JPEGs privately and creates ordered temporary URLs',async()=>{
 const zip=new JSZip();for(const name of instagramImageNames)zip.file(name,Uint8Array.from([255,216,255,217]));
 const uploaded:string[]=[];let duration=0;
 const db:any={storage:{from(bucket:string){assert.equal(bucket,'instagram-carousel');return {
  upload:async(path:string,bytes:Uint8Array,opts:any)=>{uploaded.push(path);assert.equal(bytes[0],255);assert.equal(opts.contentType,'image/jpeg');return {error:null}},
  createSignedUrls:async(paths:string[],seconds:number)=>{duration=seconds;return {data:paths.map(path=>({signedUrl:`https://example.com/${path}`})),error:null}}
 }}}};
 await saveInstagramAssets(db,'2026-12-06',await zip.generateAsync({type:'uint8array'}));
 const urls=await instagramSignedUrls(db,'2026-12-06');
 assert.equal(uploaded.length,7);assert.equal(urls.length,7);assert.equal(duration,3600);assert.ok(urls[0].endsWith('00-portada.jpg'));
 await assert.rejects(()=>instagramSignedUrls(db,'../unsafe'));
});
test('signed media rejects loopback, private and non-HTTPS URLs',()=>{
 for(const url of ['http://example.com/a','https://localhost/a','https://10.0.0.5/a','https://192.168.1.5/a','https://[::1]/a','https://foo.invalid/a'])assert.equal(isPublicHttpsUrl(url),false,url);
 assert.equal(isPublicHttpsUrl('https://cdn.example.com/a?token=fake'),true);
});
