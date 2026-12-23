import {timingSafeEqual} from 'node:crypto';
import {NextResponse} from 'next/server';
import {runInstagramWorker} from '@/lib/instagram-worker';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=300;
export async function GET(request:Request){
 const secret=process.env.INSTAGRAM_TRIGGER_SECRET;
 const given=Buffer.from(request.headers.get('authorization')??'');const expected=Buffer.from(`Bearer ${secret??''}`);
 if(!secret||given.length!==expected.length||!timingSafeEqual(given,expected))return NextResponse.json({error:'Unauthorized'},{status:401});
 try{
  const [{generateGeneralTransits:generate},{generateDailyImages:render}]=await Promise.all([import('@/lib/general-transits-core'),import('@/lib/daily-images-core')]);
  const internal:typeof fetch=async(url,init)=>{const req=new Request(url,init);const path=new URL(req.url).pathname;if(path==='/api/general-transits')return generate(req,true);if(path==='/api/generate-daily-images')return render(req,true);throw Error('Ruta interna no permitida')};
  if(process.env.ID_ASTRAL_DUAL_ENABLED==='true'){const {runDualCloudWorker}=await import('@/lib/dual-cloud-worker');return NextResponse.json(await runDualCloudWorker({request:internal}));}
  return NextResponse.json(await runInstagramWorker({request:internal}));
 }catch{console.error('[instagram] worker failed');return NextResponse.json({error:'No se pudo procesar la publicación'},{status:500})}
}

// Explicit date is required; this path never prepares or regenerates content.
export async function POST(request:Request){
 const secret=process.env.INSTAGRAM_TRIGGER_SECRET;
 const given=Buffer.from(request.headers.get('authorization')??'');const expected=Buffer.from(`Bearer ${secret??''}`);
 if(!secret||given.length!==expected.length||!timingSafeEqual(given,expected))return NextResponse.json({error:'Unauthorized'},{status:401});
 let body:unknown;
 try{body=await request.json()}catch{return NextResponse.json({error:'Invalid request'},{status:400})}
 if(body && typeof body==='object' && 'once' in body)return NextResponse.json({error:'Invalid operator action'},{status:403});
 const date=(body as {date?:unknown}|null)?.date;
 if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||Number.isNaN(Date.parse(`${date}T00:00:00Z`))||new Date(`${date}T00:00:00Z`).toISOString().slice(0,10)!==date)return NextResponse.json({error:'Invalid date'},{status:400});
 // Authenticated operator actions: current date only, no automatic schedule changes.
 const action=(body as {action?:unknown}).action;
 if(action!==undefined){
  const today=new Date().toLocaleDateString('en-CA',{timeZone:'America/Argentina/Buenos_Aires'});
  if(date!==today||!['prepare-saved','publish-zodiac','verify'].includes(String(action)))return NextResponse.json({error:'Invalid operator action or date'},{status:403});
  try{
   const {supabaseAdmin}=await import('@/lib/supabase-admin');
   if(action==='prepare-saved'){
    const {recoverCombinedFromSaved}=await import('@/lib/combined-recovery');const recovery=await recoverCombinedFromSaved(supabaseAdmin,date);
    const [{prepareInstagramContent},{prepareZodiacAssets},{prepareIndependently},{generateDailyImages:render}]=await Promise.all([import('@/lib/instagram-content'),import('@/lib/zodiac-content'),import('@/lib/independent-preparation'),import('@/lib/daily-images-core')]);
    const appUrl=process.env.APP_URL,cronSecret=process.env.CRON_SECRET;if(!appUrl||!cronSecret)throw Error('Missing configuration');
    const internal:typeof fetch=async(url,init)=>{const req=new Request(url,init);if(new URL(req.url).pathname==='/api/generate-daily-images')return render(req,true);throw Error('Unexpected generation request')};
    const {recordZodiacDiagnostic}=await import('@/lib/zodiac-diagnostics');
    const prepared=await prepareIndependently(()=>prepareInstagramContent(supabaseAdmin,appUrl,cronSecret,internal,date),()=>prepareZodiacAssets(supabaseAdmin,date),async(error)=>{const code=error instanceof Error&&/^[A-Z0-9_]+$/.test(error.message)?error.message:'GENERAL_PREPARATION_FAILED';const {error:writeError}=await supabaseAdmin.from('instagram_daily_content').update({last_error:code}).eq('content_date',date).eq('status','ready');if(writeError)throw Error('General diagnostic persistence failed')},(error)=>recordZodiacDiagnostic(supabaseAdmin,date,error));
    return NextResponse.json({recovery,prepared});
   }
   if(action==='publish-zodiac'){const {publishSavedZodiac}=await import('@/lib/zodiac-publish');return NextResponse.json(await publishSavedZodiac(date));}
   const token=process.env.META_ACCESS_TOKEN;if(!token)throw Error('Missing configuration');const {verifyCarouselMedia}=await import('@/lib/instagram-verify');const results=[];
   for(const [kind,table,count] of [['general','instagram_publications',7],['zodiac','instagram_zodiac_publications',13]] as const){
    const {data,error}=await supabaseAdmin.from(table).select('status,media_id').eq('content_date',date).maybeSingle();
    if(error)throw Error('Cannot read publication');if(data?.status!=='published'||!/^\d+$/.test(data.media_id??'')){results.push({kind,status:data?.status??'missing'});continue;}
    const res=await fetch('https://graph.facebook.com/v27.0/'+data.media_id+'?fields=id,permalink,media_type,children.limit(100){id,media_type}',{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:AbortSignal.timeout(15000)});if(!res.ok)throw Error('Instagram verification failed');results.push({kind,...verifyCarouselMedia(await res.json(),data.media_id,count)});
   }return NextResponse.json({results});
  }catch{return NextResponse.json({error:'Operator action failed'},{status:500});}
 }
 try{return NextResponse.json(await runInstagramWorker({manual:true,date}))}
 catch{console.error('[instagram] manual worker failed');return NextResponse.json({error:'No se pudo procesar la publicación'},{status:500})}
}

