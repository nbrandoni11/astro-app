import {dailyCarouselDue} from './dual-carousel-schedule';
/** Orchestration only: adapters own claims, validation, persistence and publish idempotency. */
export async function runDualCarouselSchedule(now:Date, actions:{prepare:()=>Promise<unknown>;general:()=>Promise<unknown>;zodiac:()=>Promise<unknown>}){
 const due=dailyCarouselDue(now);const result:{prepare?:unknown;general?:unknown;zodiac?:unknown}={};
 const safely=async(action:()=>Promise<unknown>)=>{try{return await action()}catch{return {status:'error'}}};
 if(due.prepare)result.prepare=await safely(actions.prepare);
 if(due.general)result.general=await safely(actions.general);
 if(due.zodiac)result.zodiac=await safely(actions.zodiac);
 return result;
}
