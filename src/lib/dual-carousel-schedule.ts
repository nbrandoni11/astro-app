import {localParts} from './location-time';
/** Timing only; never triggers work or enables any scheduler. */
export function dailyCarouselDue(now:Date){
 const local=localParts(now,'America/Argentina/Buenos_Aires');
 const minutes=local.hour*60+local.minute;
 return {prepare:minutes>=7*60,general:minutes>=8*60,zodiac:minutes>=12*60};
}
