import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ZODIAC} from '../src/lib/zodiac-solar';
import {calculateDailySky} from '../src/lib/daily-sky';
import {combinedPrompt,parseCombinedResponse,parseCombinedIndependent} from '../src/lib/zodiac-combined';
// Previously stored test fixture from zodiac-solar.test.ts, adapted to the API input shape.
const planets=[{name:'Sun',sign:'Aries',normDegree:1,fullDegree:1,isRetro:'false'},{name:'Mars',sign:'Libra',normDegree:2,fullDegree:182,isRetro:'true'},{name:'Ascendant',sign:'Aries',normDegree:1,fullDegree:1,isRetro:'false'}];
const {generalSky,aspects}=calculateDailySky(planets);
const paragraph='Esta lectura de prueba propone observar prioridades concretas y distinguir las necesidades propias de las expectativas compartidas. Una conversación puede abrir alternativas para organizar mejor el tiempo disponible y revisar acuerdos con serenidad. No hace falta resolver cada asunto en una sola jornada.';
const fixture=()=>({sinopsis:'Prueba',general:'Prueba',amor:'Prueba',trabajo_dinero:'Prueba',bienestar:'Prueba',consejo:'Prueba',caption:'a'.repeat(400),zodiac:{caption:'Le? tambi?n la publicaci?n general del d?a: all? desarrollamos el clima general, el amor, el trabajo y dinero y el bienestar.',signs:ZODIAC.map(sign=>({sign,text:paragraph+' Prest? atenci?n a los detalles y eleg? un ritmo posible para sostener tus decisiones.',placements:[0,1],aspects:[0]}))}});
test('one shared sky and combined response preserves general contract and auditable evidence',()=>{assert.equal(generalSky.length,2);assert.equal(aspects[0].aspect,'Opposition');assert.equal(aspects[0].orb,1);const out=parseCombinedResponse(JSON.stringify(fixture()),generalSky,aspects);assert.equal(out.zodiac.signs.length,12);assert.equal(out.zodiac.signs[0].evidence.placements[1].house,7);assert.equal(out.zodiac.signs[0].evidence.aspects[0].orb,1);assert.ok(combinedPrompt('INSTRUCCIONES GENERALES',generalSky,aspects).includes('INSTRUCCIONES GENERALES'));});
test('rejects duplicate signs, invalid references, explicit technical claims and malformed lengths',()=>{for(const mutate of [(x:any)=>x.zodiac.signs[1].sign='Aries',(x:any)=>x.zodiac.signs[0].placements=[99],(x:any)=>x.zodiac.signs[0].aspects=[99],(x:any)=>x.zodiac.signs[0].text+=' Marte',(x:any)=>x.zodiac.signs[0].text='Corto']){const x=fixture();mutate(x);assert.throws(()=>parseCombinedResponse(JSON.stringify(x),generalSky,aspects));}});

test('caption y l?mites editoriales son obligatorios',()=>{for(const mutate of [(x:any)=>x.zodiac.caption='',(x:any)=>x.zodiac.signs[0].text=Array(76).fill('palabra').join(' '),(x:any)=>x.zodiac.signs[0].text=Array(39).fill('palabra').join(' '),(x:any)=>x.zodiac.signs[0].text=Array(24).fill('palabra').join(' ')+'. '+Array(24).fill('palabra').join(' ')+'.']) {const x=fixture();mutate(x);assert.throws(()=>parseCombinedResponse(JSON.stringify(x),generalSky,aspects));}});

test('caption editorial no exige vocabulario r?gido',()=>{const x=fixture();x.zodiac.caption='Consult? tambi?n el carrusel general del d?a para ampliar esta lectura.';assert.equal(parseCombinedResponse(JSON.stringify(x),generalSky,aspects).zodiac.caption,x.zodiac.caption);});

test('fallo zodiacal no invalida el general y rechaza general corrupto',()=>{const x=fixture();x.zodiac.signs[1].sign='Aries';const r=parseCombinedIndependent(JSON.stringify(x),generalSky,aspects);assert.equal(r.zodiacStatus,'invalid');assert.equal(r.general?.general,'Prueba');x.caption='';assert.equal(parseCombinedIndependent(JSON.stringify(x),generalSky,aspects).generalStatus,'invalid');});

test('caption length and hashtag guidance never block generation',()=>{for(const caption of ['Breve','a'.repeat(1200)]){const x=fixture();x.caption=caption;x.zodiac.caption=caption;const result=parseCombinedResponse(JSON.stringify(x),generalSky,aspects);assert.equal(result.general.caption,caption);assert.equal(result.zodiac.caption,caption);}});

test('word length is editorial, two sentences remain necessary',()=>{for(const n of [39,40,44,75,76]){const x=fixture();x.zodiac.signs[0].text=Array(n-1).fill('palabra').join(' ')+'. Distinto.';assert.doesNotThrow(()=>parseCombinedResponse(JSON.stringify(x),generalSky,aspects));}});
test('invalid zodiac diagnostic contains no arbitrary data',()=>{const x=fixture();x.zodiac.signs[0].text='Una sola frase';const result=parseCombinedIndependent(JSON.stringify(x),generalSky,aspects);assert.equal(result.zodiacStatus,'invalid');assert.equal(result.zodiacError,'ZODIAC_TEXT_TOO_FEW_SENTENCES');});
