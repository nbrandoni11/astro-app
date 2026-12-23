/** Preparing one carousel must never suppress the other. */
export async function prepareIndependently(general:()=>Promise<unknown>,zodiac:()=>Promise<unknown>,onGeneralError:(e:unknown)=>Promise<unknown>,onZodiacError:(e:unknown)=>Promise<unknown>){
 let generalStatus='ready',zodiacStatus='ready';
 try{await general()}catch(error){generalStatus='error';try{await onGeneralError(error)}catch{console.error('[instagram] general diagnostic persistence failed')}}
 try{await zodiac()}catch(error){zodiacStatus='error';try{await onZodiacError(error)}catch{console.error('[instagram] zodiac diagnostic persistence failed')}}
 return {general:generalStatus,zodiac:zodiacStatus};
}
