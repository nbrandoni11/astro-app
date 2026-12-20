import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dailyCarouselDue} from '../src/lib/dual-carousel-schedule';
test('horarios Buenos Aires independientes de la zona del host',()=>{
 assert.deepEqual(dailyCarouselDue(new Date('2026-12-07T09:59:00Z')),{prepare:false,general:false,zodiac:false});
 assert.deepEqual(dailyCarouselDue(new Date('2026-12-07T10:00:00Z')),{prepare:true,general:false,zodiac:false});
 assert.deepEqual(dailyCarouselDue(new Date('2026-12-07T11:00:00Z')),{prepare:true,general:true,zodiac:false});
 assert.deepEqual(dailyCarouselDue(new Date('2026-12-07T15:00:00Z')),{prepare:true,general:true,zodiac:true});
});
