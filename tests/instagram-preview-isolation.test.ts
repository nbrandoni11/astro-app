import {test} from 'node:test';
import assert from 'node:assert/strict';
import {NextRequest} from 'next/server';
import {middleware} from '../src/middleware';

test('Preview exposes only the authenticated Instagram panel and its APIs',async()=>{
 const old=process.env.VERCEL_ENV;process.env.VERCEL_ENV='preview';
 try{
  for(const path of ['/api/general-transits','/api/generate-daily-images','/api/run-daily-all','/api/mp-webhook','/panel']){
   const response=await middleware(new NextRequest(`https://preview.vercel.app${path}`,{method:'POST'}));assert.equal(response.status,404,path);
  }
  for(const path of ['/panel/instagram','/login','/auth/callback','/api/instagram/admin','/api/instagram/assets']) assert.equal((await middleware(new NextRequest(`https://preview.vercel.app${path}`))).status,200,path);
  const custom=await middleware(new NextRequest('https://preview.example.test/instagram-preview'));assert.equal(custom.status,404);
 }finally{if(old===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=old;}
});
