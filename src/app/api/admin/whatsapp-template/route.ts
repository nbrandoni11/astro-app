import { NextResponse } from 'next/server';
import { provisionSingleTemplate, singleTemplateStatus } from '@/lib/single-template';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;
function authorized(req:Request) {
  return !!process.env.CRON_SECRET && req.headers.get('authorization') === 'Bearer '+process.env.CRON_SECRET;
}
export async function GET(req:Request) {
  if (!authorized(req)) return NextResponse.json({error:'Unauthorized'},{status:401});
  try { return NextResponse.json(await singleTemplateStatus()); }
  catch(e) { return NextResponse.json({error:e instanceof Error?e.message:'Error consultando plantilla'},{status:502}); }
}
export async function POST(req:Request) {
  if (!authorized(req)) return NextResponse.json({error:'Unauthorized'},{status:401});
  // Only this exact, versioned template; no arbitrary template or message payloads.
  try { return NextResponse.json(await provisionSingleTemplate()); }
  catch(e) { return NextResponse.json({error:e instanceof Error?e.message:'Error creando plantilla'},{status:502}); }
}
