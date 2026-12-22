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
 // Temporary read-only confirmation for the recovered 22 December carousel; no publication action.
 if ((body as {once?:unknown}).once !== undefined) {
  const today=new Date().toLocaleDateString('en-CA',{timeZone:'America/Argentina/Buenos_Aires'});
  if(date!=='2026-12-22'||today!==date||(body as {once?:unknown}).once!=='verify-zodiac')return NextResponse.json({error:'Not authorized for date or action'},{status:403});
  try {
   const {supabaseAdmin}=await import('@/lib/supabase-admin');
   const {data,error}=await supabaseAdmin.from('instagram_zodiac_publications').select('status,media_id').eq('content_date',date).single();
   if(error||data?.status!=='published'||!/^\d+$/.test(data.media_id??''))return NextResponse.json({error:'Publication not confirmed'},{status:409});
   const token=process.env.META_ACCESS_TOKEN;if(!token)throw Error('Missing Meta configuration');
   const url='https://graph.facebook.com/v27.0/'+data.media_id+'?fields=id,permalink,media_type,children.limit(100){id,media_type}';
   const response=await fetch(url,{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:AbortSignal.timeout(15000)});
   if(!response.ok)throw Error('Instagram verification failed');
   const {verifyZodiacMedia}=await import('@/lib/zodiac-media-verification');
   return NextResponse.json(verifyZodiacMedia(await response.json(),data.media_id));
  } catch {return NextResponse.json({error:'Instagram verification failed'},{status:500});}
 }
 try{return NextResponse.json(await runInstagramWorker({manual:true,date}))}
 catch{console.error('[instagram] manual worker failed');return NextResponse.json({error:'No se pudo procesar la publicación'},{status:500})}
}

