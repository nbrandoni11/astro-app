import test from 'node:test';
import assert from 'node:assert/strict';
import {parseSingleReading,singleReadingVariables,isSingleReading,SINGLE_TEMPLATE_BODY,LEGACY_SINGLE_TEMPLATE_SID} from '../src/lib/single-reading';
import {readingLink,validReadingToken} from '../src/lib/reading-link';
const id='12345678-1234-1234-1234-123456789abc';
const input={theme:'La calma también puede ser una decisión.',influences:['La Luna activa tu Mercurio natal','Venus en armonía con tu Júpiter natal'],paragraphs:['Un momento de pausa puede ayudarte a escuchar lo que necesitás.','Dale espacio a una conversación que venías postergando.','Elegí una prioridad concreta para ordenar tus proyectos.'],closing:'Escucharte puede ser el primer paso.'};
test('single message includes date, short paragraphs and a scoped written link',()=>{
 process.env.CRON_SECRET='test-reading-links';process.env.APP_URL='https://idastral.com';
 const reading=parseSingleReading(input);
 assert.equal(isSingleReading(JSON.stringify(reading)),true);
 const {text,variables}=singleReadingVariables(reading,'2026-12-25',readingLink(id));
 assert.match(text,/25 de diciembre · Tu lectura de hoy/);
 assert.match(text,/\n\nUn momento de pausa/);
 assert.equal(Object.keys(variables).length,7);
 assert.ok(text.includes('/lectura/'+id));
 assert.ok(!text.includes('Parte 2'));
 assert.ok(text.length<=1600);
});
test('whole rendered body stays below 1600 with Unicode and oversized inputs',()=>{
 const r=parseSingleReading({theme:'🌙'.repeat(200),influences:['á '.repeat(300),'é '.repeat(300)],paragraphs:Array(3).fill('Sensibilidad y proyectos. '.repeat(100)),closing:'✨ '.repeat(300)});
 const {text}=singleReadingVariables(r,'2026-12-25','https://idastral.com/'+'a'.repeat(225));
 assert.ok(text.length<=1600);
 assert.ok(!/[\uD800-\uDBFF]$/.test(r.theme),'No dangling surrogate');
 assert.throws(()=>singleReadingVariables(r,'2026-02-30','https://idastral.com'));
 assert.throws(()=>parseSingleReading({...input,influences:[]}));
 assert.equal(isSingleReading('broken JSON'),false);
 assert.equal(isSingleReading('{"panorama_general":"old"}'),false);
 assert.equal(SINGLE_TEMPLATE_BODY.match(/\{\{7\}\}/g)?.length,1);
});
test('reading links expire, are bound to one record and do not grant an account session',()=>{
 process.env.CRON_SECRET='test-reading-links';process.env.APP_URL='https://idastral.com';
 const now=Date.parse('2026-12-25T12:00:00Z');
 const url=new URL(readingLink(id,now));const token=url.searchParams.get('t')!;
 assert.equal(validReadingToken(id,token,now),true);
 assert.equal(validReadingToken(id,token,now+31*86400000),false);
 assert.equal(validReadingToken('22345678-1234-1234-1234-123456789abc',token,now),false);
 assert.equal(validReadingToken(id,token.slice(0,-1)+'!',now),false);
 assert.equal(validReadingToken(id,'',now),false);
 assert.ok(!url.pathname.includes('auth'));
});

test('template has enough fixed words for Meta variable ratio',()=>{
 const variableCount=new Set(SINGLE_TEMPLATE_BODY.match(/\{\{\d+\}\}/g)).size;
 const fixedWords=SINGLE_TEMPLATE_BODY.replace(/\{\{\d+\}\}/g,'').match(/\p{L}+/gu)?.length??0;
 assert.ok(fixedWords>=2*variableCount+1,JSON.stringify({fixedWords,variableCount}));
});

test('new layout puts the main idea first without decorative or technical blocks',()=>{
 const r=parseSingleReading(input);
 const {text}=singleReadingVariables(r,'2026-12-26','https://idastral.com/panel');
 assert.ok(text.startsWith('*26 de diciembre · Tu lectura de hoy*\n*'+input.theme+'*'));
 assert.ok(!/[🌙✦→]/u.test(text));
 assert.ok(!text.includes(input.influences[0]));
 assert.ok(text.includes('*Para hoy:* '+input.closing));
});
test('approved fallback keeps the old template variable mapping',()=>{
 const {text,variables}=singleReadingVariables(parseSingleReading(input),'2026-12-26','https://idastral.com/panel',LEGACY_SINGLE_TEMPLATE_SID);
 assert.equal(Object.keys(variables).length,9);
 assert.equal(variables['9'],'https://idastral.com/panel');
 assert.equal(variables['3'],input.influences[0]);
 assert.ok(text.includes('Los movimientos de tu día'));
});
