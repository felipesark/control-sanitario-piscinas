import { createAdminClient } from "@/lib/supabase/admin";
import { extensionDays } from "@/lib/subscription";
import type { PlanId } from "@/lib/plans";

// supabase-js devuelve { error } en vez de lanzar: sin esto el webhook responde 200 y el pago se pierde.
function must<T extends { error: unknown }>(result: T): T {
  if (result.error) throw result.error;
  return result;
}

export async function activateSubscription(params: {
  userId: string;
  plan: PlanId;
  proveedor: "stripe" | "wompi";
  instalacionId?: string;
  customerId?: string;
  subscriptionId?: string;
  transactionId?: string;
  montoCop?: number;
}): Promise<void> {
  const admin = createAdminClient();
  const days = extensionDays(params.plan);
  const fechaVencimiento = new Date();
  fechaVencimiento.setDate(fechaVencimiento.getDate() + days);

  // El proveedor reintenta eventos: una transaccion ya registrada no se vuelve a aplicar.
  if (params.transactionId) {
    const { data: dup } = must(await admin.from("suscripciones").select("id")
      .eq("proveedor_transaction_id", params.transactionId).limit(1).maybeSingle());
    if (dup) return;
  }

  // Insertar primero: si falla, el usuario conserva su suscripcion actual.
  const { data: nueva } = must(await admin.from("suscripciones").insert({
    user_id: params.userId,
    instalacion_id: params.instalacionId ?? null,
    plan: params.plan,
    estado: "activa",
    proveedor: params.proveedor,
    proveedor_customer_id: params.customerId ?? null,
    proveedor_subscription_id: params.subscriptionId ?? null,
    proveedor_transaction_id: params.transactionId ?? null,
    monto_cop: params.montoCop ?? null,
    fecha_inicio: new Date().toISOString(),
    fecha_vencimiento: fechaVencimiento.toISOString(),
    updated_at: new Date().toISOString(),
  }).select("id").single());

  must(await admin.from("suscripciones").update({
    estado: "vencida",
    updated_at: new Date().toISOString(),
  }).eq("user_id", params.userId).in("estado", ["trial", "activa"]).neq("id", nueva!.id));

  if (params.instalacionId) {
    // Nunca reasignar una instalacion que ya tiene otro dueno.
    const { data: inst } = must(await admin.from("instalaciones").select("user_id")
      .eq("id", params.instalacionId).maybeSingle());
    if (inst?.user_id && inst.user_id !== params.userId) {
      console.warn(`instalacion ${params.instalacionId} pertenece a otro usuario; no se enlaza`);
      return;
    }

    must(await admin.from("profiles").update({
      instalacion_id: params.instalacionId,
    }).eq("id", params.userId));

    must(await admin.from("instalaciones").upsert({
      id: params.instalacionId,
      user_id: params.userId,
      updated_at: new Date().toISOString(),
    }));
  }
}

export async function renewStripeSubscription(params: {
  userId: string;
  subscriptionId: string;
  customerId: string;
  plan: PlanId;
}): Promise<void> {
  const admin = createAdminClient();
  const days = extensionDays(params.plan);
  const fechaVencimiento = new Date();
  fechaVencimiento.setDate(fechaVencimiento.getDate() + days);

  const { data: existing } = must(await admin
    .from("suscripciones")
    .select("id")
    .eq("proveedor_subscription_id", params.subscriptionId)
    .eq("estado", "activa")
    .maybeSingle());

  if (existing) {
    must(await admin.from("suscripciones").update({
      fecha_vencimiento: fechaVencimiento.toISOString(),
      updated_at: new Date().toISOString(),
    }).eq("id", existing.id));
  } else {
    await activateSubscription({
      userId: params.userId,
      plan: params.plan,
      proveedor: "stripe",
      customerId: params.customerId,
      subscriptionId: params.subscriptionId,
    });
  }
}

export async function cancelStripeSubscription(subscriptionId: string): Promise<void> {
  const admin = createAdminClient();
  must(await admin.from("suscripciones").update({
    estado: "cancelada",
    updated_at: new Date().toISOString(),
  }).eq("proveedor_subscription_id", subscriptionId));
}
