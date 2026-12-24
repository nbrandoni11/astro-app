import {localParts} from './location-time';
/** Timing only; never triggers work or enables any scheduler. */
export function dailyCarouselDue(now:Date){
 const local=localParts(now,'America/Argentina/Buenos_Aires');
 const minutes=local.hour*60+local.minute;
 return {prepare:minutes>=7*60&&minutes<8*60,general:minutes>=8*60&&minutes<9*60,zodiac:minutes>=12*60&&minutes<13*60};
}

/** Fail closed until the approved local calendar date. */
export function dualStartAllowed(current:string,start:string|undefined):boolean {
 if(!start||!/^\d{4}-\d{2}-\d{2}$/.test(start)||!/^\d{4}-\d{2}-\d{2}$/.test(current))return false;
 const t=Date.parse(start+'T00:00:00Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===start&&current>=start;
}
