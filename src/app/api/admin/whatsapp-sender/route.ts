import { NextResponse } from 'next/server';
import { whatsappSenderStatus,requestAstralDisplayName } from '@/lib/whatsapp-sender';
export const dynamic='force-dynamic';
export const maxDuration=120;
function authorized(req:Request) {
  return !!process.env.CRON_SECRET && req.headers.get('authorization')==='Bearer '+process.env.CRON_SECRET;
}
export async function GET(req:Request) {
  if(!authorized(req))return NextResponse.json({error:'Unauthorized'},{status:401});
  try{return NextResponse.json(await whatsappSenderStatus());}
  catch(e){return NextResponse.json({error:e instanceof Error?e.message:'No se pudo consultar el remitente'},{status:502});}
}
export async function POST(req:Request) {
  if(!authorized(req))return NextResponse.json({error:'Unauthorized'},{status:401});
  try{return NextResponse.json(await requestAstralDisplayName());}
  catch(e){return NextResponse.json({error:e instanceof Error?e.message:'No se pudo solicitar el nombre'},{status:502});}
}
