import {test} from 'node:test';
import assert from 'node:assert/strict';
import {instagramDue} from '../src/lib/instagram-schedule';
test('uses configured timezone, is off by default, and remains due after the configured time',()=>{
 const s={enabled:true,publish_time:'09:30:00',timezone:'America/Argentina/Buenos_Aires'};
 assert.equal(instagramDue(s,new Date('2026-12-06T12:29:00Z')),false);
 assert.equal(instagramDue(s,new Date('2026-12-06T12:30:00Z')),true);
 assert.equal(instagramDue({...s,enabled:false},new Date('2026-12-06T20:00:00Z')),false);
 assert.equal(instagramDue({...s,timezone:'invalid'},new Date()),false);
});
