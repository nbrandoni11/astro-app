import type {SupabaseClient} from '@supabase/supabase-js';import {AssetError} from './asset-retry';
const bucket='instagram-carousel';
export function retryableStorageError(error:any){const status=Number(error?.statusCode??error?.status);return status===429||status>=500}
/** Persisted render output allows storage retry without rendering again. */
export async function loadRenderCheckpoint(db:SupabaseClient,path:string):Promise<Uint8Array|null>{
 const {data,error}=await db.storage.from(bucket).download(path);if(error){if(Number((error as any).statusCode??(error as any).status)===404)return null;throw new AssetError('ASSET_CHECKPOINT_READ',retryableStorageError(error))}if(!data)throw new AssetError('ASSET_CHECKPOINT_READ',false);return new Uint8Array(await data.arrayBuffer());
}
export async function saveRenderCheckpoint(db:SupabaseClient,path:string,bytes:Uint8Array):Promise<void>{
 const {error}=await db.storage.from(bucket).upload(path,bytes,{contentType:'application/zip',upsert:true});if(error)throw new AssetError('ASSET_CHECKPOINT_WRITE',retryableStorageError(error));
}

