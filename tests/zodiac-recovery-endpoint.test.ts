import {test} from 'node:test';
import assert from 'node:assert/strict';
test('respuesta guardada recupera general aunque zodiacal sea invalido, sin servicios externos',async()=>{
 process.env.CRON_SECRET='local-test';process.env.SUPABASE_URL='https://supabase.invalid';process.env.SUPABASE_SERVICE_ROLE_KEY='test';process.env.OPENAI_API_KEY='test';process.env.ID_ASTRAL_ZODIAC_COMBINED='true';
 const sky=[{planet:'Sun',sign:'Aries',degree:1,fullDegree:1,retrograde:false}];
 const response={sinopsis:'Prueba',general:'Prueba',amor:'Prueba',trabajo_dinero:'Prueba',bienestar:'Prueba',consejo:'Prueba',caption:'a'.repeat(400),zodiac:{caption:'test',signs:[]}};
 const raw={output_text:JSON.stringify(response),sky,aspects:[],model:'gpt-5.4-mini',usage:{input_tokens:20,output_tokens:20}};let saved:any,requests=0;
 const old=globalThis.fetch;globalThis.fetch=async(input,init)=>{const req=input instanceof Request?input:new Request(input,init);if(!req.url.startsWith('https://supabase.invalid/')){requests++;throw Error('Red externa prohibida')};if(req.method==='POST')return new Response(null,{status:201});if(req.method==='GET')return Response.json({status:'failed',horoscope:{generation_raw:raw}});if(req.method==='PATCH'){const body=await req.json();if(body.status==='ready')saved=body.horoscope;return Response.json({content_date:'2026-12-07'})}throw Error('Unexpected request')};
 try{const {generateGeneralTransits}=await import('../src/lib/general-transits-core');const r=await generateGeneralTransits(new Request('http://localhost/api/general-transits',{headers:{authorization:'Bearer local-test'}}),true);assert.equal(r.status,200);assert.equal(requests,0);assert.equal(saved.zodiac_status,'invalid');assert.equal(saved.zodiac,null);assert.equal(JSON.parse(saved.horoscope).general,'Prueba');assert.equal(saved.generation_raw.output_text,raw.output_text)}finally{globalThis.fetch=old;delete process.env.ID_ASTRAL_ZODIAC_COMBINED}
});

test('fallo previo sin respuesta guardada no repite llamadas ambiguas',async()=>{
 process.env.CRON_SECRET='local-test';process.env.SUPABASE_URL='https://supabase.invalid';process.env.SUPABASE_SERVICE_ROLE_KEY='test';process.env.OPENAI_API_KEY='test';process.env.ID_ASTRAL_ZODIAC_COMBINED='true';let external=0;const old=globalThis.fetch;
 globalThis.fetch=async(input,init)=>{const req=input instanceof Request?input:new Request(input,init);if(!req.url.startsWith('https://supabase.invalid/')){external++;throw Error('Red prohibida')}if(req.method==='POST')return new Response(null,{status:201});if(req.method==='GET')return Response.json({status:'failed',horoscope:null});throw Error('Unexpected write')};
 try{const {generateGeneralTransits}=await import('../src/lib/general-transits-core');const res=await generateGeneralTransits(new Request('http://localhost/api/general-transits',{headers:{authorization:'Bearer local-test'}}),true);assert.equal(res.status,409);assert.equal(external,0)}finally{globalThis.fetch=old;delete process.env.ID_ASTRAL_ZODIAC_COMBINED}
});
