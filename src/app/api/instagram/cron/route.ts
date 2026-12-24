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
 try{return NextResponse.json(await runInstagramWorker({manual:true,date}))}
 catch{console.error('[instagram] manual worker failed');return NextResponse.json({error:'No se pudo procesar la publicación'},{status:500})}
}


