import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('daily caption shares one model call and carries the Instagram editorial requirements',()=>{
 const src=readFileSync('src/app/api/general-transits/route.ts','utf8');
 assert.equal((src.match(/openai\.responses\.create\(/g)??[]).length,1);
 for(const required of ['editorialDay','openings[editorialDay % openings.length]','actions[editorialDay % actions.length]','idastral.com','No promociones servicios personalizados por WhatsApp','2.200 caracteres'])assert.ok(src.includes(required),required);
 assert.ok(!src.includes('No agregues llamadas a la acción.'));
});
