import {timingSafeEqual} from 'node:crypto';
import {NextResponse} from 'next/server';
import {runInstagramWorker} from '@/lib/instagram-worker';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=300;
export async function GET(request:Request){
 const secret=process.env.INSTAGRAM_TRIGGER_SECRET;
 const given=Buffer.from(request.headers.get('authorization')??'');const expected=Buffer.from(`Bearer ${secret??''}`);
 if(!secret||given.length!==expected.length||!timingSafeEqual(given,expected))return NextResponse.json({error:'Unauthorized'},{status:401});
 try{
  const [{GET:generate},{GET:render}]=await Promise.all([import('@/app/api/general-transits/route'),import('@/app/api/generate-daily-images/route')]);
  const internal:typeof fetch=async(url,init)=>{const req=new Request(url,init);const path=new URL(req.url).pathname;if(path==='/api/general-transits')return generate(req);if(path==='/api/generate-daily-images')return render(req);throw Error('Ruta interna no permitida')};
  return NextResponse.json(await runInstagramWorker({request:internal}));
 }catch{console.error('[instagram] worker failed');return NextResponse.json({error:'No se pudo procesar la publicación'},{status:500})}
}
