import {localParts,validTimezone} from './location-time';
export type InstagramSchedule={enabled:boolean;publish_time:string;timezone:string};
export function instagramDue(settings:InstagramSchedule,now:Date):boolean{
 if(!settings.enabled||!validTimezone(settings.timezone)||!/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(settings.publish_time))return false;
 const p=localParts(now,settings.timezone);const [hour,minute]=settings.publish_time.split(':').map(Number);
 return p.hour*60+p.minute>=hour*60+minute;
}
