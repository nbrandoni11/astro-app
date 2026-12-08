import {test} from 'node:test';
import assert from 'node:assert/strict';
import {NextRequest} from 'next/server';
import {middleware} from '../src/middleware';

test('Preview denies generation, publication and administration routes',async()=>{
 const old=process.env.VERCEL_ENV;process.env.VERCEL_ENV='preview';
 try{
  for(const path of ['/api/general-transits','/api/generate-daily-images','/api/run-daily-all','/api/mp-webhook','/panel']){
   const response=await middleware(new NextRequest(`https://preview.vercel.app${path}`,{method:'POST'}));assert.equal(response.status,404,path);
  }
  for(const path of ['/panel/instagram','/login','/auth/callback','/api/instagram/admin','/api/instagram/assets','/api/instagram/cron']) assert.equal((await middleware(new NextRequest(`https://preview.vercel.app${path}`))).status,404,path);
  assert.equal((await middleware(new NextRequest('https://preview.vercel.app/instagram-generated/01.jpg'))).status,200);
  const custom=await middleware(new NextRequest('https://preview.example.test/instagram-preview'));assert.equal(custom.status,404);
 }finally{if(old===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=old;}
});

test('development sample assets are not public in production',async()=>{
 const old=process.env.VERCEL_ENV;process.env.VERCEL_ENV='production';
 try{assert.equal((await middleware(new NextRequest('https://www.idastral.com/instagram-preview-sample/00-portada.jpg'))).status,404)}
 finally{if(old===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=old}
});
