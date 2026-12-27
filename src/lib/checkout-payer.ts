import type { MercadoPagoSubscription } from "./mercadopago-subscription";

export function normalizePayerEmail(value: unknown): string {
  if (typeof value !== "string") throw new Error("Correo de pago inválido");
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Correo de pago inválido");
  return email;
}

// Account ownership is established by the signed registration/session and
// external_reference, never by the payer's email.
export async function existingCheckoutForPayer(
  subscription: MercadoPagoSubscription,
  accountId: string,
  payerEmail: string,
  request: typeof fetch = fetch,
) {
  if (String(subscription.external_reference) !== accountId) throw new Error("Suscripción no vinculada al perfil");
  if (["authorized", "paused"].includes(subscription.status || "")) {
    return {subscriptionId: subscription.id, init_point: "https://www.mercadopago.com.ar/subscriptions", manageExisting: true};
  }
  if (["cancelled", "canceled"].includes(subscription.status || "")) return null;
  if (subscription.status !== "pending") throw new Error("Estado de suscripción desconocido");
  if (subscription.payer_email?.trim().toLowerCase() === payerEmail && subscription.init_point) {
    return {subscriptionId: subscription.id, init_point: subscription.init_point, reused: true};
  }
  // Retire the unpaid checkout before replacing it, so its old email-bound
  // link cannot later authorize a second monthly subscription.
  const response = await request("https://api.mercadopago.com/preapproval/" + encodeURIComponent(subscription.id), {
    method: "PUT",
    headers: {Authorization: "Bearer " + process.env.MP_ACCESS_TOKEN, "Content-Type": "application/json"},
    body: JSON.stringify({status: "cancelled"}),
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
  });
  const result = await response.json();
  if (!response.ok || result.id !== subscription.id || !["cancelled", "canceled"].includes(result.status)) {
    throw new Error("No se pudo reemplazar el pago pendiente");
  }
  return null;
}
