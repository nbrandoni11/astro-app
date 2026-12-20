import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assertTextIntegrity} from '../src/lib/text-integrity';
import {renderZodiacCover} from '../scripts/zodiac-carousel';
test('acepta caracteres UTF-8 y rechaza corrupcion habitual',()=>{
 assert.doesNotThrow(()=>assertTextIntegrity('\u00e1\u00e9\u00ed\u00f3\u00fa \u00fc \u00f1 \u00bf\u00a1 \u2014\u201c\u201d'));
 for(const text of ['Hor\u00c3\u00b3scopo','bad\ufffd','\u00c2\u00bf','\u00e2\u20ac\u201d'])assert.throws(()=>assertTextIntegrity(text));
});
test('la portada rechaza texto corrupto antes de renderizar',async()=>{
 await assert.rejects(()=>renderZodiacCover('Hor\u00c3\u00b3scopo','7 de diciembre','unused'));
});
