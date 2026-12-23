import {test} from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import sharp from 'sharp';
import {generateDailyImages} from '../src/lib/daily-images-core';
import {GET} from '../src/app/api/generate-daily-images/route';

test('Instagram renders seven saved-date JPEGs; shared route independently renders PNGs', async()=>{
 const general={sinopsis:'Una frase para hoy.',general:'Un día para reflexionar.',amor:'Tiempo para conversar.',trabajo_dinero:'Organiza tus proyectos.',bienestar:'Descansa cuando lo necesites.',consejo:'Tómate tu tiempo.',caption:'Caption de ejemplo.'};
 process.env.CRON_SECRET='offline-test';process.env.SUPABASE_URL='https://supabase.invalid';process.env.SUPABASE_SERVICE_ROLE_KEY='offline-test';process.env.OPENAI_API_KEY='offline-test';
 const old=globalThis.fetch;const dates:string[]=[];let returnedDate='2026-12-23';
 globalThis.fetch=async(input)=>{const u=new URL(String(input instanceof Request?input.url:input));if(u.hostname==='supabase.invalid'){dates.push(u.searchParams.get('content_date')??'');return Response.json({status:'ready',horoscope:{date:returnedDate,horoscope:JSON.stringify(general)}})}if(u.pathname==='/api/general-transits')return Response.json({date:'2026-12-23',horoscope:general});throw Error('Unexpected network request')};
 try{
  for(const [instagram,extension,format] of [[true,'jpg','jpeg'],[false,'png','png']] as const){
   const req=new Request('http://localhost/api/generate-daily-images?type=all&date=2026-12-23',{headers:{authorization:'Bearer offline-test'}});
   const response=instagram?await generateDailyImages(req,true):await GET(req);assert.equal(response.status,200);
   const zip=await JSZip.loadAsync(await response.arrayBuffer());const names=Object.keys(zip.files).filter(n=>n.endsWith('.'+extension));assert.equal(names.length,7);
   for(const name of names){const meta=await sharp(await zip.file(name)!.async('nodebuffer')).metadata();assert.equal(meta.format,format);assert.equal(meta.width,1080);assert.equal(meta.height,1350)}
   assert.equal(await zip.file('caption.txt')!.async('string'),general.caption);
  }
  assert.deepEqual(dates,['eq.2026-12-23']);
  returnedDate='2026-12-24';const mismatch=await generateDailyImages(new Request('http://localhost/api/generate-daily-images?type=all&date=2026-12-23',{headers:{authorization:'Bearer offline-test'}}),true);assert.notEqual(mismatch.status,200);assert.deepEqual(dates,['eq.2026-12-23','eq.2026-12-23']);
 }finally{globalThis.fetch=old}
});
