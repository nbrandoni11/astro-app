import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('daily caption shares one model call and carries the Instagram editorial requirements',()=>{
 const src=readFileSync('src/lib/general-transits-core.ts','utf8');
 assert.equal((src.match(/\.responses\.create\(/g)??[]).length,1);
 for(const required of ['editorialDay','openings[editorialDay % openings.length]','actions[editorialDay % actions.length]','idastral.com','No promociones servicios personalizados por WhatsApp','entre 400 y 700 caracteres','sin repetirlas'])assert.ok(src.includes(required),required);
 assert.ok(src.includes('instagram ? `- Priorizá valor astrológico'));
});
