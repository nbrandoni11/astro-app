import type { SupabaseClient } from '@supabase/supabase-js';
import JSZip from 'jszip';

export const instagramImageNames=['00-portada.jpg','01-sinopsis.jpg','02-general.jpg','03-amor.jpg','04-trabajo-dinero.jpg','05-bienestar.jpg','06-consejo.jpg'] as const;
const bucket='instagram-carousel';
function assertDate(date:string){if(!/^\d{4}-\d{2}-\d{2}$/.test(date))throw new Error('Invalid date')}

/** Copy already-rendered JPEG bytes to a private bucket; never transcode. */
export async function saveInstagramAssets(db:SupabaseClient,date:string,zipBytes:Uint8Array):Promise<void>{
  assertDate(date);
  const zip=await JSZip.loadAsync(zipBytes);
  for(const name of instagramImageNames){
    const file=zip.file(name);if(!file)throw new Error(`Missing image ${name}`);
    const bytes=await file.async('uint8array');
    if(bytes.length<4||bytes[0]!==0xff||bytes[1]!==0xd8)throw new Error('Invalid JPEG image');
    // Upsert makes a partially uploaded batch recoverable; callers must serialize rendering.
    const {error}=await db.storage.from(bucket).upload(`${date}/${name}`,bytes,{contentType:'image/jpeg',upsert:true});
    if(error)throw new Error('Unable to store Instagram image');
  }
}

/** URLs are temporary bearer credentials: never log or expose them in the admin UI. */
export async function instagramSignedUrls(db:SupabaseClient,date:string):Promise<string[]>{
  assertDate(date);
  const {data,error}=await db.storage.from(bucket).createSignedUrls(instagramImageNames.map(name=>`${date}/${name}`),3600);
  if(error||!data||data.length!==instagramImageNames.length||data.some(x=>!x.signedUrl||x.error))throw new Error('Unable to sign Instagram images');
  return data.map(x=>x.signedUrl!);
}
