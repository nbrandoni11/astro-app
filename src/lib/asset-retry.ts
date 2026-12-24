/** Recoverable asset errors are explicitly classified; unknown failures fail closed. */
export class AssetError extends Error {constructor(public readonly code:string,public readonly retryable:boolean){super(code)}}
export function classifyAssetError(error:unknown):AssetError{
 if(error instanceof AssetError)return error;
 const m=error instanceof Error?error.message:'';
 if(/^(Protocol error|Failed to launch|Browser unavailable)/i.test(m)||error instanceof TypeError||error instanceof DOMException&&error.name==='TimeoutError')return new AssetError('ASSET_TRANSIENT',true);
 if(/^Text overflow|^Cover overflow/.test(m))return new AssetError('ASSET_LAYOUT_INVALID',false);
 return new AssetError('ASSET_UNEXPECTED',false);
}
export function claimableAsset(row:any,now=Date.now()):boolean{
 if(row.assets_status==='ready')return false;
 if(row.assets_status==='rendering'&&(!row.assets_claimed_at||Date.parse(row.assets_claimed_at)>now-20*60*1000))return false;
 if(Number(row.assets_attempts??0)>=3)return false;
 if(row.assets_status==='failed'&&row.assets_retryable===false)return false;
 if(row.assets_next_attempt_at&&Date.parse(row.assets_next_attempt_at)>now)return false;
 return ['pending','failed','rendering'].includes(row.assets_status);
}
export function failedAssetUpdate(error:unknown,now=Date.now()){
 const e=classifyAssetError(error);return {assets_status:'failed',assets_error_code:e.code,assets_retryable:e.retryable,assets_next_attempt_at:e.retryable?new Date(now+5*60*1000).toISOString():null};
}
