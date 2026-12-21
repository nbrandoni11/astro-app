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
 const date=(body as {date?:unknown}|null)?.date;
 if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||Number.isNaN(Date.parse(`${date}T00:00:00Z`))||new Date(`${date}T00:00:00Z`).toISOString().slice(0,10)!==date)return NextResponse.json({error:'Invalid date'},{status:400});
 if ((body as {once?:unknown}).once !== undefined) {
  const action=(body as {once?:unknown}).once;
  const today=new Date().toLocaleDateString('en-CA',{timeZone:'America/Argentina/Buenos_Aires'});
  if(date!=='2026-12-21'||today!==date||!['prepare','zodiac','verify','prepare-zodiac'].includes(String(action)))return NextResponse.json({error:'Not authorized for date or action'},{status:403});
  try {
   const {supabaseAdmin}=await import('@/lib/supabase-admin');
   if(action==='verify'){
    const results=[];
    for(const table of ['instagram_publications','instagram_zodiac_publications'] as const){
     const {data,error}=await supabaseAdmin.from(table).select('status,media_id').eq('content_date',date).maybeSingle();
     if(error||data?.status!=='published'||!/^\d+$/.test(data.media_id??'')){results.push({kind:table,status:data?.status??'missing'});continue;}
     const token=process.env.META_ACCESS_TOKEN;if(!token)throw Error('Missing Meta configuration');
     const res=await fetch('https://graph.facebook.com/v27.0/'+data.media_id+'?fields=id,permalink,media_type',{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:AbortSignal.timeout(15000)});
     if(!res.ok)throw Error('Meta verification failed');const item=await res.json();const u=new URL(item.permalink);
     if(item.id!==data.media_id||item.media_type!=='CAROUSEL_ALBUM'||!(u.hostname==='www.instagram.com'||u.hostname==='instagram.com'))throw Error('Unexpected Meta response');
     results.push({kind:table,status:'published',permalink:u.toString()});
    } return NextResponse.json({results});
   }
   if(action==='prepare-zodiac'){
    try {const {prepareZodiacAssets}=await import('@/lib/zodiac-content');await prepareZodiacAssets(supabaseAdmin,date);return NextResponse.json({status:'ready'});}
    catch(error){const msg=error instanceof Error?error.message:'unknown';return NextResponse.json({status:'error',reason:msg.replace(/https?:\/\/\S+/g,'[url]').slice(0,240)},{status:500});}
   }
   if(action==='zodiac'){
    const {data,error}=await supabaseAdmin.from('instagram_publications').select('status').eq('content_date',date).maybeSingle();
    if(error||data?.status!=='published')return NextResponse.json({error:'General carousel must be published first'},{status:409});
   }
   const [{runDualCloudWorker},{generateGeneralTransits:generate},{generateDailyImages:render}]=await Promise.all([import('@/lib/dual-cloud-worker'),import('@/lib/general-transits-core'),import('@/lib/daily-images-core')]);
   const internal:typeof fetch=async(url,init)=>{const req=new Request(url,init);const path=new URL(req.url).pathname;if(path==='/api/general-transits')return generate(req,true);if(path==='/api/generate-daily-images')return render(req,true);throw Error('Ruta interna no permitida')};
   const now=new Date(action==='prepare'?'2026-12-21T10:00:00Z':'2026-12-21T15:00:00Z');
   return NextResponse.json(await runDualCloudWorker({now,request:internal}));
  } catch {return NextResponse.json({error:'One-time operation failed'},{status:500});}
 }
 try{return NextResponse.json(await runInstagramWorker({manual:true,date}))}
 catch{console.error('[instagram] manual worker failed');return NextResponse.json({error:'No se pudo procesar la publicación'},{status:500})}
}

