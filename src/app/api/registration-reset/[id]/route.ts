import { NextResponse } from "next/server";
import { processRegistrationResets } from "@/lib/registration-reset";
import { supabaseAdmin } from "@/lib/supabase-admin";
export const maxDuration=120;
// Executes only a pre-authorized queued reset, never general billing work.
export async function POST(req:Request,{params}:{params:Promise<{id:string}>}) {
 if(!process.env.CRON_SECRET||req.headers.get("authorization")!=="Bearer "+process.env.CRON_SECRET)return NextResponse.json({ok:false},{status:401});
 const {id}=await params;
 if(!/^[0-9a-f-]{36}$/i.test(id))return NextResponse.json({ok:false},{status:400});
 await processRegistrationResets(id);
 const {data,error}=await supabaseAdmin.from("registration_reset_jobs").select("state").eq("id",id).maybeSingle();
 return NextResponse.json({ok:!error&&data?.state==="done",state:data?.state??"missing"},{status:error?500:200});
}
