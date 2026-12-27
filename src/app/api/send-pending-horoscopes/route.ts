import { isSingleReading, parseSingleReading, singleReadingVariables } from '@/lib/single-reading';
import { readingSummary } from '@/lib/whatsapp-summary';
import { readingLink } from '@/lib/reading-link';
import { approvedSingleDeliveryTemplate } from '@/lib/single-template';
import { readingIsDue } from "@/lib/delivery-schedule";
import { deliveryTimezone } from "@/lib/location-time";
import { DAILY_HOROSCOPE_1_CONTENT_SID, DAILY_HOROSCOPE_2_CONTENT_SID, sendTwilioTemplate } from "@/lib/whatsapp-templates";
import { subscriptionAccess } from "@/lib/subscription-access";
import { fitThreeSections, horoscopeDateLabel, smartTrim } from "@/lib/whatsapp-content";
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";

export const maxDuration=300;

// Límites conservadores para las variables.
// El mensaje final de Twilio tiene un límite de 1600 caracteres.
// Dejamos margen para todo el contenido fijo de los templates.
const MESSAGE_1_VARIABLES_MAX = 1125;
const MESSAGE_2_VARIABLES_MAX = 900;

type PendingHoroscope = {
    id: string;
    user_id: string;
    horoscope_text: string;
    horoscope_date: string;
    whatsapp_message_1: string | null;
    whatsapp_message_2: string | null;
};

function templateDate(value: string) {
    horoscopeDateLabel(value); // Validate the stored reading date before formatting.
    return value.split("-").reverse().join("/");
}

function normalizePhone(value: string | null | undefined) {
    return String(value || "").replace(/\D/g, "");
}

// Explicit, authenticated retry of one failed part. Never replay the delivered part.
export async function POST(req: Request) {
    const secret = process.env.CRON_SECRET;
    if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
        return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }
    let body: { horoscopeId?: string; part?: number; brief?: boolean; legacySecondPart?: boolean };
    try { body = await req.json(); } catch {
        return NextResponse.json({ ok: false, error: "Invalid JSON" }, { status: 400 });
    }
    if (!body.horoscopeId || ![1, 2].includes(body.part || 0)) {
        return NextResponse.json({ ok: false, error: "horoscopeId and part (1 or 2) required" }, { status: 400 });
    }
    const part = body.part as 1 | 2;
    const statusColumn = part === 1 ? "twilio_status_1" : "twilio_status_2";
    try {
        const { data: item, error } = await supabaseAdmin.from("daily_horoscopes")
            .select("id,user_id,horoscope_date,whatsapp_message_1,whatsapp_message_2,twilio_status_1,twilio_status_2")
            .eq("id", body.horoscopeId).is("superseded_at",null).single();
        if (error || !item) return NextResponse.json({ ok: false, error: "Horoscope not found" }, { status: 404 });
        const previousStatus = item[statusColumn];
        if (previousStatus !== "failed" && previousStatus !== "undelivered") {
            return NextResponse.json({ ok: false, error: "Only a failed part can be retried" }, { status: 409 });
        }
        const { data: user } = await supabaseAdmin.from("users")
            .select("*").eq("id", item.user_id).single();
        if (!user?.phone_whatsapp || !subscriptionAccess(user).allowed) {
            return NextResponse.json({ ok: false, error: "No active recipient" }, { status: 409 });
        }
        let contentSid: string;
        let contentVariables: Record<string,string>;
        if (isSingleReading(item.whatsapp_message_1)) {
            if (part !== 1) return NextResponse.json({error:"Esta lectura tiene un único mensaje"},{status:400});
            const selected = await approvedSingleDeliveryTemplate();
            contentSid = selected.sid;
            contentVariables = singleReadingVariables(parseSingleReading(JSON.parse(item.whatsapp_message_1)),item.horoscope_date,readingLink(item.id),contentSid,selected.presentation).variables;
        } else {
            const raw = JSON.parse(part === 1 ? item.whatsapp_message_1 : item.whatsapp_message_2);
            const sections: [string, string, string] = part === 1
                ? [raw.panorama_general, raw.trabajo_dinero, raw.relaciones]
                : [raw.energia_interna, raw.sintesis_dia, raw.base_astrologica];
            if (sections.some(value => typeof value !== "string" || !value.trim())) {
                throw new Error("Missing WhatsApp sections");
            }
            // An explicit brief retry isolates variable length/content without altering the saved reading.
            const retrySections = body.brief === true
                ? sections.map(section => smartTrim(section, 80)) as [string, string, string]
                : sections;
            const date = templateDate(item.horoscope_date);
            const [a, b, c] = fitThreeSections(...retrySections,
                part === 1 ? MESSAGE_1_VARIABLES_MAX : MESSAGE_2_VARIABLES_MAX);
            const variables: Record<string, string> = part === 1
                ? { "1": smartTrim(user.full_name?.split(" ")[0] || "Astral", 60), "2": date, "3": a, "4": b, "5": c }
                : { "1": date, "2": a, "3": b, "4": c };
            const useLegacy = part === 2 && body.legacySecondPart === true;
            contentSid = useLegacy ? "HX2b143759542c2a6ea54bfbe3b050ed67"
                : part === 1 ? DAILY_HOROSCOPE_1_CONTENT_SID : DAILY_HOROSCOPE_2_CONTENT_SID;
            contentVariables = useLegacy
                ? { "1": `Fecha de la lectura: ${date}. Energía interna: ${a} Síntesis del día: ${b} Base astrológica: ${c}` }
                : variables;
        }
        const { data: claimed, error: claimError } = await supabaseAdmin.from("daily_horoscopes")
            .update({ [statusColumn]: "retrying" }).eq("id", item.id)
            .eq(statusColumn, previousStatus).select("id").maybeSingle();
        if (claimError) throw new Error(claimError.message);
        if (!claimed) return NextResponse.json({ ok: false, error: "Already being retried" }, { status: 409 });
        const appUrl = process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || "https://idastral.com";
        let response: Response;
        try {
            response = await sendTwilioTemplate(user.phone_whatsapp,
                contentSid, contentVariables, `${appUrl}/api/twilio-status?horoscopeId=${item.id}&part=${part}`);
        } catch {
            // An ambiguous network outcome must be reconciled before another attempt.
            await supabaseAdmin.from("daily_horoscopes").update({ send_status: "error",
                send_error: `Retry part ${part}: network outcome unknown; reconcile Twilio before retrying` }).eq("id", item.id);
            throw new Error("Twilio retry outcome unknown");
        }
        const data = await response.json();
        if (!response.ok || !data.sid) {
            await supabaseAdmin.from("daily_horoscopes").update({ [statusColumn]: previousStatus,
                send_status: "error", send_error: `Retry part ${part}: ${data.code || response.status} ${data.message || "rejected"}` })
                .eq("id", item.id).eq(statusColumn, "retrying");
            return NextResponse.json({ ok: false, error: "Twilio rejected retry", code: data.code }, { status: 502 });
        }
        const sidColumn = part === 1 ? "twilio_message_sid_1" : "twilio_message_sid_2";
        const { error: saveError } = await supabaseAdmin.from("daily_horoscopes")
            .update({ [sidColumn]: data.sid, [statusColumn]: data.status || "accepted",
                send_status: "submitted", send_error: null, sent_at: null })
            .eq("id", item.id).eq(statusColumn, "retrying");
        if (saveError) throw new Error(saveError.message);
        return NextResponse.json({ ok: true, sid: data.sid, part, status: data.status });
    } catch (error) {
        return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : "Retry failed" }, { status: 500 });
    }
}

export async function GET(req: Request) {
    const secret = process.env.CRON_SECRET;

    if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
        return NextResponse.json(
            { ok: false, error: "Unauthorized" },
            { status: 401 }
        );
    }

    try {
        let pendingQuery = supabaseAdmin
            .from("daily_horoscopes")
            .select(
                "id, user_id, horoscope_text, horoscope_date, whatsapp_message_1, whatsapp_message_2"
            )
            .eq("send_status", "pending")
            .is("superseded_at",null)
            .order("horoscope_date",{ascending:true})
            .limit(10);
        const horoscopeId=new URL(req.url).searchParams.get("horoscopeId");
        if(horoscopeId)pendingQuery=pendingQuery.eq("id",horoscopeId);
        else {
            // Filter by access, local date, trip and chosen time BEFORE limiting the batch.
            // Old/paused/future rows must never hide eligible deliveries behind them.
            const {data:due,error:dueError}=await supabaseAdmin.rpc("due_horoscope_ids",{p_limit:10});
            if(dueError)throw dueError;
            if(!due?.length)return NextResponse.json({ok:true,sent:0,results:[]});
            pendingQuery=pendingQuery.in("id",due.map((row:{id:string})=>row.id));
        }
        const {data:pending,error}=await pendingQuery;

        if (error) {
            return NextResponse.json(
                {
                    ok: false,
                    error: error.message,
                },
                { status: 500 }
            );
        }

        if (!pending?.length) return NextResponse.json({ok:true,processed:0,results:[]});
        let contentSid: string;
        let presentation: 'text' | 'button' = 'text';
        try { const selected = await approvedSingleDeliveryTemplate(); contentSid = selected.sid; presentation = selected.presentation; }
        catch { return NextResponse.json({ok:false,error:"La nueva plantilla todavía no está disponible; las lecturas quedan pendientes"},{status:503}); }
        const results = [];
        const processedPhones = new Set<string>();

        for (const item of (pending || []) as PendingHoroscope[]) {
            // Atomically claim the row so parallel invocations cannot send it twice.
            const { data: claimed, error: claimError } = await supabaseAdmin
                .from("daily_horoscopes")
                .update({ send_status: "processing" })
                .eq("id", item.id)
                .eq("send_status", "pending")
                .select("id")
                .maybeSingle();

            if (claimError || !claimed) {
                continue;
            }
            const { data: users, error: userError } = await supabaseAdmin
                .from("users")
                .select("*")
                .eq("id", item.user_id)
                .limit(1);

            const user = users?.[0];

            if (userError || !user) {
                await supabaseAdmin
                    .from("daily_horoscopes")
                    .update({
                        send_status: "error",
                        send_error:
                            userError?.message || "Usuario no encontrado",
                    })
                    .eq("id", item.id);

                continue;
            }

            if (!horoscopeId) {
                const {data:trips,error:tripError}=await supabaseAdmin.from("user_trips").select("*").eq("user_id",user.id).is("cancelled_at",null);
                const zone=deliveryTimezone(user.residence,trips??[],user.timezone);
                if(tripError || !readingIsDue(user,item.horoscope_date,zone)) {
                    await supabaseAdmin.from("daily_horoscopes").update({send_status:"pending"}).eq("id",item.id).eq("send_status","processing");
                    continue;
                }
            }
            if(!subscriptionAccess(user).allowed) {
                await supabaseAdmin.from("daily_horoscopes").update({send_status:"error",send_error:"Suscripción en pausa; envío bloqueado"}).eq("id",item.id);
                continue;
            }
            if (!user.phone_whatsapp) {
                await supabaseAdmin
                    .from("daily_horoscopes")
                    .update({
                        send_status: "error",
                        send_error: "Usuario sin teléfono",
                    })
                    .eq("id", item.id);

                continue;
            }

            const normalizedPhone = normalizePhone(user.phone_whatsapp);

            if (processedPhones.has(normalizedPhone)) {
                await supabaseAdmin
                    .from("daily_horoscopes")
                    .update({
                        send_status: "error",
                        send_error: "WhatsApp duplicado en otro horóscopo pendiente",
                    })
                    .eq("id", item.id);

                continue;
            }

            processedPhones.add(normalizedPhone);

            try {
                const summary = await readingSummary(item.whatsapp_message_1,item.horoscope_text);
                const {variables,text} = singleReadingVariables(summary,item.horoscope_date,readingLink(item.id),contentSid,presentation);
                // Persist the format BEFORE dispatch so even an early callback knows only one part is required.
                const {error:preparedError} = await supabaseAdmin.from("daily_horoscopes").update({
                    whatsapp_message_1:JSON.stringify(summary),whatsapp_message_2:null,
                    twilio_status_1:"retrying",twilio_status_2:null,
                }).eq("id",item.id).eq("send_status","processing");
                if (preparedError) throw preparedError;
                const {data:freshUser} = await supabaseAdmin.from("users").select("owner_access,subscription_status,subscription_paid_until,subscription_grace_until").eq("id",user.id).single();
                if (!freshUser || !subscriptionAccess(freshUser).allowed) throw new Error("Suscripción en pausa; envío bloqueado");
                const appUrl=process.env.APP_URL || "https://idastral.com";
                const response=await sendTwilioTemplate(user.phone_whatsapp,contentSid,variables,appUrl+"/api/twilio-status?horoscopeId="+item.id+"&part=1");
                const data=await response.json();
                if (!response.ok || !data.sid) {
                    await supabaseAdmin.from("daily_horoscopes").update({twilio_status_1:"failed",send_status:"error",send_error:"WhatsApp: "+(data.code || response.status)+" "+(data.message || "Solicitud rechazada")}).eq("id",item.id).eq("twilio_status_1","retrying");
                    results.push({id:item.id,status:"error",code:data.code});
                    continue;
                }
                const {error:saveError}=await supabaseAdmin.from("daily_horoscopes").update({
                    twilio_message_sid_1:data.sid,twilio_status_1:data.status || "accepted",
                    send_status:"submitted",send_error:null,sent_at:null,
                }).eq("id",item.id).eq("twilio_status_1","retrying");
                if (saveError) throw saveError;
                results.push({id:item.id,status:"submitted",sid:data.sid,characters:text.length,messages:1});
            } catch (err) {
                // Do not automatically replay ambiguous sends. Reconcile Twilio first.
                await supabaseAdmin.from("daily_horoscopes").update({send_status:"error",send_error:err instanceof Error?err.message:"Error enviando lectura"}).eq("id",item.id).in("send_status",["processing","submitting"]);
                results.push({id:item.id,status:"error"});
            }
        }

        return NextResponse.json({
            ok: true,
            processed: results.length,
            results,
        });
    } catch (err: any) {
        return NextResponse.json(
            {
                ok: false,
                error:
                    err?.message ||
                    "Error en send-pending-horoscopes",
            },
            { status: 500 }
        );
    }
}


