import { isSingleReading } from '@/lib/single-reading';
import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";

function validateTwilioSignature(
  req: Request,
  formEntries: Array<[string, string]>
) {
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const receivedSignature = req.headers.get("x-twilio-signature");

  if (!authToken || !receivedSignature) {
    return false;
  }

  const incomingUrl = new URL(req.url);
  const baseUrl =
    process.env.APP_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    incomingUrl.origin;

  const callbackUrl =
    `${baseUrl.replace(/\/$/, "")}${incomingUrl.pathname}${incomingUrl.search}`;

  const sorted = [...formEntries].sort(([a], [b]) => a.localeCompare(b));
  let payload = callbackUrl;

  for (const [key, value] of sorted) {
    payload += key + value;
  }

  const expected = createHmac("sha1", authToken)
    .update(payload)
    .digest("base64");

  const expectedBuffer = Buffer.from(expected);
  const receivedBuffer = Buffer.from(receivedSignature);

  if (expectedBuffer.length !== receivedBuffer.length) {
    return false;
  }

  return timingSafeEqual(expectedBuffer, receivedBuffer);
}

function isDelivered(status: string | null) {
  return status === "delivered" || status === "read";
}

function isFailed(status: string | null) {
  return status === "failed" || status === "undelivered";
}

export async function POST(req: Request) {
  try {
    const url = new URL(req.url);
    const horoscopeId = url.searchParams.get("horoscopeId");
    const part = url.searchParams.get("part");

    if (!horoscopeId || (part !== "1" && part !== "2")) {
      return NextResponse.json(
        { ok: false, error: "Invalid callback target" },
        { status: 400 }
      );
    }

    const formData = await req.formData();
    const entries = Array.from(formData.entries()).map(
      ([key, value]) => [key, String(value)] as [string, string]
    );

    if (!validateTwilioSignature(req, entries)) {
      return NextResponse.json(
        { ok: false, error: "Invalid Twilio signature" },
        { status: 401 }
      );
    }

    const status = String(formData.get("MessageStatus") || "").toLowerCase();
    const sid = String(
      formData.get("MessageSid") || formData.get("SmsSid") || ""
    );
    const errorCode = formData.get("ErrorCode")
      ? String(formData.get("ErrorCode"))
      : null;
    const errorMessage = formData.get("ErrorMessage")
      ? String(formData.get("ErrorMessage"))
      : null;

    if (!status || !sid) {
      return NextResponse.json(
        { ok: false, error: "Missing Twilio status data" },
        { status: 400 }
      );
    }

    const { data: current, error: currentError } = await supabaseAdmin
      .from("daily_horoscopes")
      .select("twilio_message_sid_1,twilio_message_sid_2,twilio_status_1,twilio_status_2,whatsapp_message_1")
      .eq("id", horoscopeId).single();
    if (currentError || !current) throw new Error("Horoscope not found");
    const single = isSingleReading(current.whatsapp_message_1);
    if (single && part === "2") return NextResponse.json({ok:true,ignored:true});
    const currentSid = part === "1" ? current.twilio_message_sid_1 : current.twilio_message_sid_2;
    const currentStatus = part === "1" ? current.twilio_status_1 : current.twilio_status_2;
    // Ignore callbacks from an older attempt and out-of-order delivery regressions.
    if ((currentStatus === "retrying" && currentSid === sid) ||
        (currentStatus !== "retrying" && currentSid && currentSid !== sid) ||
        (isDelivered(currentStatus) && !isDelivered(status)) ||
        (currentStatus === "read" && status === "delivered")) {
      return NextResponse.json({ ok: true, ignored: true });
    }

    const update =
      part === "1"
        ? {
            twilio_message_sid_1: sid,
            twilio_status_1: status,
          }
        : {
            twilio_message_sid_2: sid,
            twilio_status_2: status,
          };

    const { error: updateError } = await supabaseAdmin
      .from("daily_horoscopes")
      .update(update)
      .eq("id", horoscopeId);

    if (updateError) {
      throw new Error(updateError.message);
    }

    const { data: horoscope, error: selectError } = await supabaseAdmin
      .from("daily_horoscopes")
      .select("twilio_status_1,twilio_status_2,send_error")
      .eq("id", horoscopeId)
      .single();

    if (selectError || !horoscope) {
      throw new Error(selectError?.message || "Horoscope not found");
    }

    const status1 = horoscope.twilio_status_1;
    const status2 = single ? "delivered" : horoscope.twilio_status_2;

    if (isFailed(status1) || isFailed(status2)) {
      const failedPart = isFailed(status1) ? "1" : "2";
      const failedStatus = isFailed(status1) ? status1 : status2;

      await supabaseAdmin
        .from("daily_horoscopes")
        .update({
          send_status: "error",
          send_error: part !== failedPart && horoscope.send_error ? horoscope.send_error : [
            `WhatsApp mensaje ${failedPart}: ${failedStatus}`,
            part === failedPart && errorCode ? `código ${errorCode}` : null,
            part === failedPart ? errorMessage || null : null,
          ]
            .filter(Boolean)
            .join(" · "),
        })
        .eq("id", horoscopeId);
    } else if (isDelivered(status1) && isDelivered(status2)) {
      await supabaseAdmin
        .from("daily_horoscopes")
        .update({
          send_status: "delivered",
          sent_at: new Date().toISOString(),
          send_error: null,
        })
        .eq("id", horoscopeId);
    } else {
      await supabaseAdmin
        .from("daily_horoscopes")
        .update({
          send_status: "submitted",
          send_error: null,
        })
        .eq("id", horoscopeId)
        .neq("send_status", "error");
    }

    return NextResponse.json({ ok: true });
  } catch (error: any) {
    console.error("[twilio-status]", error);

    return NextResponse.json(
      { ok: false, error: error?.message || "Status callback error" },
      { status: 500 }
    );
  }
}

