import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';

test('original routes select the non-Instagram flow; Instagram invokes the private flow',()=>{
 const text=(p:string)=>readFileSync(p,'utf8');
 assert.match(text('src/app/api/general-transits/route.ts'),/generateGeneralTransits\(req\)/);
 assert.match(text('src/app/api/generate-daily-images/route.ts'),/generateDailyImages\(req\)/);
 const cron=text('src/app/api/instagram/cron/route.ts');
 assert.match(cron,/generate\(req,true\)/); assert.match(cron,/render\(req,true\)/);
 const horoscope=text('src/lib/general-transits-core.ts');
 assert.match(horoscope,/if \(instagram\) \{\s*supabaseAdmin = \(await import/);
 assert.match(horoscope,/instagram \? new OpenAI/);
 const images=text('src/lib/daily-images-core.ts');
 assert.match(images,/instagram \? "image\/jpeg" : "image\/png"/);
 assert.equal((images.match(/type: "jpeg" as const, quality: 90/g)||[]).length,2);
 assert.equal((images.match(/type: "png" as const/g)||[]).length,2);
 assert.equal((images.match(/instagram \? "jpg" : "png"/g)||[]).length,7);
});

test('render templates and typography are unchanged from main',()=>{
 const current=readFileSync('src/lib/daily-images-core.ts','utf8').replace(/\r\n/g,'\n');
 const base=execFileSync('git',['show','origin/main:src/app/api/generate-daily-images/route.ts'],{encoding:'utf8'}).replace(/\r\n/g,'\n');
 for(const [name,end] of [['generateCover','generatePlate'],['generatePlate','escapeHtml']] as const){
  const select=(s:string)=>s.slice(s.indexOf('async function '+name+'('),s.indexOf((end==='escapeHtml'?'function ':'async function ')+end+'('));
  const normalized=select(current).replace('fontBase64: string, instagram: boolean','fontBase64: string').replace('...(instagram ? {type: "jpeg" as const, quality: 90} : {type: "png" as const}),','type: "png",');
  assert.equal(normalized,select(base),name);
 }
});

test('original horoscope works without Instagram credentials or tables using mocked providers',async()=>{
 process.env.OPENAI_API_KEY='mock-key'; process.env.CRON_SECRET='mock-cron';
 delete process.env.SUPABASE_URL; delete process.env.SUPABASE_SERVICE_ROLE_KEY;
 const old=globalThis.fetch; let prompt=''; let modelCalls=0;
 globalThis.fetch=async (input,init)=>{
  const url=String(input instanceof Request?input.url:input);
  if(url.includes('astrologyapi.com')) return Response.json([{name:'Sun',sign:'Aries',normDegree:1,fullDegree:1,isRetro:'false'}]);
  if(url.includes('api.openai.com')){
   modelCalls++; const body=JSON.parse(String(init?.body)); prompt=body.input;
   return Response.json({id:'resp_mock',object:'response',status:'completed',model:'mock',output:[{type:'message',role:'assistant',content:[{type:'output_text',text:'{"sinopsis":"mock"}',annotations:[]}]}]});
  }
  throw Error('Unexpected network request: '+url);
 };
 try{
  const {generateGeneralTransits}=await import('../src/lib/general-transits-core');
  const response=await generateGeneralTransits(new Request('https://example.test/api/general-transits',{headers:{authorization:'Bearer mock-cron'}}));
  assert.equal(response.status,200); assert.equal(modelCalls,1);
  assert.match(prompt,/No agregues llamadas a la acción/);
  assert.doesNotMatch(prompt,/entre 400 y 700 caracteres/);
  const body=await response.json();assert.equal(body.ok,true);assert.equal(body.horoscope,'{"sinopsis":"mock"}');
 }finally{globalThis.fetch=old;}
});
