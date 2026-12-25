import { scheduledReadingDate } from "@/lib/delivery-schedule";
import { ensurePublicReading } from "@/lib/public-reading";
import { subscriptionAccess } from "@/lib/subscription-access";
import { NextRequest, NextResponse } from "next/server";
import { deliveryTimezone, localParts } from "@/lib/location-time";
import { ensureAnnualReports } from "@/lib/annual-reports";
import { supabaseAdmin } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

function getBaseUrl(req: NextRequest) {
    if (process.env.APP_URL) return process.env.APP_URL;

    const host = req.headers.get("host");
    const protocol = host?.includes("localhost") ? "http" : "https";
    return `${protocol}://${host}`;
}

function isAuthorized(req: NextRequest) {
    const secret = process.env.CRON_SECRET;
    return !!secret && req.headers.get("authorization") === `Bearer ${secret}`;
}

function normalizePhone(value: string | null | undefined) {
    return String(value || "").replace(/\D/g, "");
}

async function runDailyAll(req: NextRequest) {
    if (!isAuthorized(req)) {
        return NextResponse.json(
            { ok: false, error: "Unauthorized" },
            { status: 401 }
        );
    }

    try {
        const {error:billingError}=await supabaseAdmin.rpc('expire_subscription_access');
        if(billingError)throw billingError;
        const { data: users, error } = await supabaseAdmin
            .from("users")
            .select("*")
            .or("subscription_status.eq.active,owner_access.eq.true")
            .not("auth_user_id", "is", null);

        if (error) {
            return NextResponse.json(
                {
                    ok: false,
                    error: "Error obteniendo usuarios activos",
                    details: error.message,
                },
                { status: 500 }
            );
        }

        const baseUrl = getBaseUrl(req);
        try { await ensurePublicReading(); } catch(e) { console.error("[public-reading]",e instanceof Error?e.message:"generation failed"); }
        const generationResults = [];

        // ─────────────────────────────────────────────
        // 1. GENERAR HORÓSCOPOS
        // ─────────────────────────────────────────────

        const orderedUsers = [...(users || [])].sort((a: any, b: any) => {
            const aTime = Date.parse(a.last_payment_at || a.created_at || 0) || 0;
            const bTime = Date.parse(b.last_payment_at || b.created_at || 0) || 0;
            return bTime - aTime;
        });

        const processedPhones = new Set<string>();
        const reportsDue = [];

        for (const user of orderedUsers) {
            if(!subscriptionAccess(user).allowed)continue;
            const { data: trips, error: tripsError } = await supabaseAdmin.from("user_trips").select("*").eq("user_id", user.id).is("cancelled_at", null);
            if (tripsError) { generationResults.push({ userId: user.id, ok: false, error: "Error consultando viajes" }); continue; }
            const timezone = deliveryTimezone(user.residence, trips ?? [], user.timezone);
            const targetDate=scheduledReadingDate(user,timezone);
            if (!targetDate) continue;

            const normalizedPhone = normalizePhone(user.phone_whatsapp);

            if (!normalizedPhone) {
                generationResults.push({
                    userId: user.id,
                    full_name: user.full_name,
                    ok: false,
                    skipped: true,
                    error: "Usuario activo sin WhatsApp",
                });
                continue;
            }

            if (processedPhones.has(normalizedPhone)) {
                generationResults.push({
                    userId: user.id,
                    full_name: user.full_name,
                    ok: false,
                    skipped: true,
                    error: "WhatsApp duplicado en otra suscripción activa",
                });
                continue;
            }

            processedPhones.add(normalizedPhone);

            try {
                if (user.residence) reportsDue.push({ user, trips: trips ?? [] });
                const response = await fetch(`${baseUrl}/api/run-daily`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${process.env.CRON_SECRET}`,
                    },
                    body: JSON.stringify({
                        userId: user.id, targetDate,
                    }),
                    cache: "no-store",
                });

                const data = await response.json();

                generationResults.push({
                    userId: user.id,
                    full_name: user.full_name,
                    ok: response.ok,
                    data,
                });
            } catch (err: any) {
                generationResults.push({
                    userId: user.id,
                    full_name: user.full_name,
                    ok: false,
                    error: err?.message || "Error generando horóscopo",
                });
            }
        }

        // ─────────────────────────────────────────────
        // 2. ENVIAR TODOS LOS PENDING
        // ─────────────────────────────────────────────

        let sendingResult: any = null;

        try {
            const sendResponse = await fetch(
                `${baseUrl}/api/send-pending-horoscopes`,
                {
                    method: "GET",
                    headers: {
                        Authorization: `Bearer ${process.env.CRON_SECRET}`,
                    },
                    cache: "no-store",
                }
            );

            const sendData = await sendResponse.json();

            sendingResult = {
                ok: sendResponse.ok,
                data: sendData,
            };
        } catch (err: any) {
            sendingResult = {
                ok: false,
                error: err?.message || "Error enviando horóscopos",
            };
        }

        // Complete daily delivery before spending time on annual reports.
        for (const entry of reportsDue) {
            try { await ensureAnnualReports(entry.user, entry.trips); }
            catch (e) { console.error("[annual-reports]", e instanceof Error ? e.message : "generation failed"); }
        }
        return NextResponse.json({
            ok: true,
            generated: generationResults.length,
            generationResults,
            sendingResult,
        });
    } catch (error: any) {
        console.error("ERROR RUN-DAILY-ALL:", error);

        return NextResponse.json(
            {
                ok: false,
                error: "Error en run-daily-all",
                details: error?.message || "Desconocido",
            },
            { status: 500 }
        );
    }
}

export async function GET(req: NextRequest) {
    return runDailyAll(req);
}

export async function POST(req: NextRequest) {
    return runDailyAll(req);
}
