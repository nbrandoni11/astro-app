import { normalizePayerEmail, existingCheckoutForPayer } from "@/lib/checkout-payer";
import { validCheckoutToken } from "@/lib/checkout-token";
import { createClient } from "@/lib/supabase-server";
import { subscriptionAccess } from "@/lib/subscription-access";


import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getMercadoPagoSubscription } from "@/lib/mercadopago-subscription";

const MONTHLY_PRICE_ARS = 4990;

function normalizePhone(value: string | null | undefined) {
  return String(value || "").replace(/\D/g, "");
}

export async function POST(req: Request) {
  try {
    const body = await req.json();

    const userId = String(body.userId || "").trim();
    const email = String(body.email || "").trim().toLowerCase();

    if (!userId || !email) {
      return NextResponse.json(
        { ok: false, error: "Faltan userId o email" },
        { status: 400 }
      );
    }

    let payerEmail: string;
    try { payerEmail = normalizePayerEmail(body.payerEmail ?? email); }
    catch { return NextResponse.json({ok:false,error:"Ingresá un correo válido para el pago."},{status:400}); }

    const client = await createClient();
    const {data:{user: sessionUser}}=await client.auth.getUser();
    if(sessionUser?.id!==userId && !validCheckoutToken(body.checkoutToken,userId,email)) return NextResponse.json({ok:false,error:"Ingresá a tu cuenta para continuar."},{status:401});
    if(req.headers.get('origin') && req.headers.get('origin')!==new URL(req.url).origin)return NextResponse.json({ok:false,error:'Origen inválido'},{status:403});
    const { data: profile, error: profileError } = await supabaseAdmin
      .from("users")
      .select(
        "*"
      )
      .eq("auth_user_id", userId)
      .single();

    if (profileError || !profile) {
      return NextResponse.json(
        { ok: false, error: "Usuario no encontrado" },
        { status: 404 }
      );
    }

    if (profile.email?.trim().toLowerCase() !== email) {
      return NextResponse.json(
        { ok: false, error: "El email no coincide con el usuario" },
        { status: 400 }
      );
    }

    if (subscriptionAccess(profile).allowed && !subscriptionAccess(profile).inGrace) {
      return NextResponse.json(
        { ok: false, alreadyActive: true, error: "La suscripción ya está activa" },
        { status: 409 }
      );
    }

    const normalizedPhone = normalizePhone(profile.phone_whatsapp);

    if (normalizedPhone) {
      const { data: activeProfiles, error: activeProfilesError } = await supabaseAdmin
        .from("users")
        .select("id,phone_whatsapp")
        .eq("subscription_status", "active")
        .neq("id", profile.id);

      if (activeProfilesError) {
        return NextResponse.json(
          { ok: false, error: "Error verificando el WhatsApp" },
          { status: 500 }
        );
      }

      const phoneConflict = activeProfiles?.some(
        (candidate) => normalizePhone(candidate.phone_whatsapp) === normalizedPhone
      );

      if (phoneConflict) {
        return NextResponse.json(
          {
            ok: false,
            whatsappAlreadyActive: true,
            error: "Este WhatsApp ya está vinculado a una suscripción activa.",
          },
          { status: 409 }
        );
      }
    }

    if (profile.mercadopago_subscription_id) {
      try {
        const existingSubscription = await getMercadoPagoSubscription(
          profile.mercadopago_subscription_id
        );

        const existingCheckout = await existingCheckoutForPayer(existingSubscription, userId, payerEmail);
        if (existingCheckout) return NextResponse.json({ok:true,...existingCheckout});
      } catch (error) {
        console.error("[mp-create-checkout] No se pudo verificar la suscripción anterior:", error);
        return NextResponse.json({ok:false,error:"No pudimos preparar el pago. Intentá nuevamente en unos minutos."},{status:503});
      }
    }

    const appUrl =
      process.env.NEXT_PUBLIC_APP_URL || "https://idastral.com";

    const backUrl =
      `${appUrl}/gracias?userId=${encodeURIComponent(userId)}${body.checkoutToken ? "&checkoutToken="+encodeURIComponent(body.checkoutToken) : ""}`;

    const response = await fetch(
      "https://api.mercadopago.com/preapproval",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.MP_ACCESS_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          reason: "ID Astral - Suscripción mensual",
          external_reference: userId,
          payer_email: payerEmail,
          auto_recurring: {
            frequency: 1,
            frequency_type: "months",
            transaction_amount: MONTHLY_PRICE_ARS,
            currency_id: "ARS",
          },
          back_url: backUrl,
          status: "pending",
        }),
      }
    );

    const data = await response.json();

    if (!response.ok || !data?.id || !data?.init_point) {
      console.error("[mp-create-checkout] Mercado Pago error:", data);

      return NextResponse.json(
        {
          ok: false,
          error: "Error creando la suscripción en Mercado Pago",
          details: data,
        },
        { status: 500 }
      );
    }

    const { error: updateError } = await supabaseAdmin
      .from("users")
      .update({
        mercadopago_subscription_id: String(data.id),
        mercadopago_subscription_status: data.status || "pending",
        mercadopago_subscription_init_point: data.init_point,
        subscription_next_payment_at: data.next_payment_date ?? null,
      })
      .eq("id", profile.id);

    if (updateError) {
      console.error(
        "[mp-create-checkout] Error guardando la suscripción:",
        updateError
      );

      return NextResponse.json(
        { ok: false, error: "Error guardando la suscripción" },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      subscriptionId: String(data.id),
      init_point: data.init_point,
      reused: false,
    });
  } catch (err: any) {
    console.error("[mp-create-checkout]", err);

    return NextResponse.json(
      {
        ok: false,
        error: err?.message || "Error creando la suscripción",
      },
      { status: 500 }
    );
  }
}
