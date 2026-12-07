import {timingSafeEqual} from 'node:crypto';
import {NextResponse} from 'next/server';
import {runInstagramWorker} from '@/lib/instagram-worker';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=300;
function authorized(request:Request){
 const secret=process.env.CRON_SECRET;if(!secret)return false;
 const supplied=Buffer.from(request.headers.get('authorization')??'');const expected=Buffer.from(`Bearer ${secret}`);
 return supplied.length===expected.length&&timingSafeEqual(supplied,expected);
}
export async function GET(request:Request){
 if(!authorized(request))return NextResponse.json({error:'Unauthorized'},{status:401});
 try{return NextResponse.json(await runInstagramWorker())}catch{console.error('[instagram] worker failed');return NextResponse.json({error:'No se pudo procesar la publicación'},{status:500})}
}
