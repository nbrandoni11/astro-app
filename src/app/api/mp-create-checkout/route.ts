import { planCheckout, discoverPlanSubscription, mpRequest, subscriptionProfile } from "@/lib/mercadopago-checkout-plan";
import { validCheckoutToken } from "@/lib/checkout-token";
import { createClient } from "@/lib/supabase-server";
import { subscriptionAccess } from "@/lib/subscription-access";


import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getMercadoPagoSubscription, syncMercadoPagoSubscriptionById } from "@/lib/mercadopago-subscription";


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

    if(profile.registration_completed_at === null) {
      const {data:completed,error:completedError}=await supabaseAdmin.from("users").select("id")
        .ilike("email",email).not("registration_completed_at","is",null).neq("id",profile.id).limit(1);
      if(completedError)throw completedError;
      if(completed?.length)return NextResponse.json({ok:false,code:"ACCOUNT_EXISTS",error:"Ya tenés una cuenta. Ingresá desde Mi cuenta para continuar."},{status:409});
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

    // Recover completion even when the buyer closed Mercado Pago and its webhook
    // has not arrived yet. Association is verified from the API, never email.
    const discoveredId = await discoverPlanSubscription(profile.id);
    const subscriptionId = discoveredId || profile.mercadopago_subscription_id;
    if (subscriptionId) {
      const existing = await getMercadoPagoSubscription(subscriptionId);
      await subscriptionProfile(existing);
      if (["authorized","paused"].includes(existing.status || "")) {
        await syncMercadoPagoSubscriptionById(existing.id);
        return NextResponse.json({ok:true,subscriptionId:existing.id,init_point:"https://www.mercadopago.com.ar/subscriptions",manageExisting:true});
      }
      if (existing.status === "pending") {
        const cancelled = await mpRequest("/preapproval/"+encodeURIComponent(existing.id),{status:"cancelled"},"PUT");
        if(cancelled.id!==existing.id || !["cancelled","canceled"].includes(cancelled.status))throw new Error("No pudimos reemplazar el pago pendiente");
        const {error:retireError}=await supabaseAdmin.from("users").update({mercadopago_subscription_status:"cancelled"})
          .eq("id",profile.id).eq("mercadopago_subscription_id",existing.id);
        if(retireError)throw retireError;
      } else if (!["cancelled","canceled"].includes(existing.status || "")) {
        throw new Error("Estado de suscripción desconocido");
      }
    }
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://idastral.com";
    const backUrl = appUrl+"/gracias?userId="+encodeURIComponent(userId)+(body.checkoutToken ? "&checkoutToken="+encodeURIComponent(body.checkoutToken) : "");
    const checkout = await planCheckout(profile.id,backUrl);
    return NextResponse.json({ok:true,...checkout});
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

