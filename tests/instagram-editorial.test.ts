import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('caption editorial guidance uses existing call without rigid character validation',()=>{
 const src=readFileSync('src/lib/general-transits-core.ts','utf8');
 assert.equal((src.match(/\.responses\.create\(/g)??[]).length,1);
 for(const required of ['40 a 70 palabras','invitación a guardar','idastral.com','hashtags específicos','sin repetirlas','orientativos'])assert.ok(src.includes(required),required);
 assert.ok(!src.includes('Caption fuera de longitud'));
});
