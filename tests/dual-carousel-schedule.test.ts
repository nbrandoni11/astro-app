import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dailyCarouselDue,dualStartAllowed} from '../src/lib/dual-carousel-schedule';
test('horarios Buenos Aires independientes de la zona del host',()=>{
 assert.deepEqual(dailyCarouselDue(new Date('2026-12-07T09:59:00Z')),{prepare:false,general:false,zodiac:false});
 assert.deepEqual(dailyCarouselDue(new Date('2026-12-07T10:00:00Z')),{prepare:true,general:false,zodiac:false});
 assert.deepEqual(dailyCarouselDue(new Date('2026-12-07T11:00:00Z')),{prepare:false,general:true,zodiac:false});
 assert.deepEqual(dailyCarouselDue(new Date('2026-12-07T15:00:00Z')),{prepare:false,general:false,zodiac:true});
});

test('no arranca antes del dia aprobado y falla cerrado sin fecha',()=>{assert.equal(dualStartAllowed('2026-12-20','2026-12-21'),false);assert.equal(dualStartAllowed('2026-12-21','2026-12-21'),true);assert.equal(dualStartAllowed('2026-12-21',undefined),false);assert.equal(dualStartAllowed('2026-12-21','2026-02-30'),false)});

test('no recupera publicaciones vencidas',()=>{assert.deepEqual(dailyCarouselDue(new Date('2026-12-07T16:00:00Z')),{prepare:false,general:false,zodiac:false})});
