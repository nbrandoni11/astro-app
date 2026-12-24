import type {SupabaseClient} from '@supabase/supabase-js';
import {ZODIAC} from './zodiac-solar';
import {isPublicHttpsUrl} from './instagram-assets';
import {AssetError} from './asset-retry';
import {retryableStorageError} from './render-checkpoint';
export const zodiacImageNames=['00-portada.jpg',...ZODIAC.map((sign,i)=>`${String(i+1).padStart(2,'0')}-${sign.toLowerCase()}.jpg`)];
const bucket='instagram-carousel';
function key(date:string,name:string){if(!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error('Invalid date');return `${date}/zodiac/${name}`}
/** Upload only after all images have passed the renderer checks. */
export async function saveZodiacAssets(db:SupabaseClient,date:string,images:Uint8Array[]){
 if(images.length!==13||images.some(x=>x.length<4||x[0]!==0xff||x[1]!==0xd8))throw Error('Invalid zodiac image batch');
 for(let i=0;i<images.length;i++){const {error}=await db.storage.from(bucket).upload(key(date,zodiacImageNames[i]),images[i],{contentType:'image/jpeg',upsert:true});if(error)throw new AssetError('ZODIAC_STORAGE_WRITE',retryableStorageError(error))}
}
export async function zodiacSignedUrls(db:SupabaseClient,date:string){
 const {data,error}=await db.storage.from(bucket).createSignedUrls(zodiacImageNames.map(n=>key(date,n)),3600);
 if(error||!data||data.length!==13||data.some(x=>!x.signedUrl||x.error||!isPublicHttpsUrl(x.signedUrl)))throw Error('Unable to sign zodiac images');
 return data.map(x=>x.signedUrl!);
}
