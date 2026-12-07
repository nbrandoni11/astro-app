import {test} from 'node:test';
import assert from 'node:assert/strict';
import {NextRequest} from 'next/server';
import {middleware} from '../src/middleware';

test('Preview denies database and mutation routes and permits the read-only diagnostic',async()=>{
 const old=process.env.VERCEL_ENV;process.env.VERCEL_ENV='preview';
 try{
  for(const path of ['/api/general-transits','/api/generate-daily-images','/api/run-daily-all','/api/mp-webhook','/panel']){
   const response=await middleware(new NextRequest(`https://preview.vercel.app${path}`,{method:'POST'}));assert.equal(response.status,404,path);
  }
  const allowed=await middleware(new NextRequest('https://preview.vercel.app/instagram-preview'));assert.equal(allowed.status,200);
  assert.equal((await middleware(new NextRequest('https://preview.vercel.app/instagram-preview/panel'))).status,200);
  assert.equal((await middleware(new NextRequest('https://preview.vercel.app/instagram-preview-sample/01-sinopsis.jpg'))).status,200);
  const custom=await middleware(new NextRequest('https://preview.example.test/instagram-preview'));assert.equal(custom.status,404);
 }finally{if(old===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=old;}
});
