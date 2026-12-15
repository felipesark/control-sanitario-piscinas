import type { PlanId } from "./plans";
import { getPlan } from "./plans";
import { getAppUrl } from "./app-url";
import { buildWompiSku, parseWompiSku } from "./wompi-signature";

export { verifyWompiEvent, type WompiSignedEvent } from "./wompi-signature";

export function isWompiConfigured(): boolean {
  return Boolean(
    process.env.WOMPI_PRIVATE_KEY &&
    process.env.NEXT_PUBLIC_WOMPI_PUBLIC_KEY,
  );
}

function wompiBaseUrl(): string {
  return process.env.WOMPI_API_URL ?? "https://sandbox.wompi.co/v1";
}

async function wompiGet<T>(path: string): Promise<T> {
  const res = await fetch(`${wompiBaseUrl()}${path}`, {
    headers: { Authorization: `Bearer ${process.env.WOMPI_PRIVATE_KEY}` },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Wompi GET ${path}: ${res.status} ${await res.text()}`);
  return ((await res.json()) as { data: T }).data;
}

export async function createWompiPaymentLink(params: {
  userId: string;
  plan: PlanId;
}): Promise<{ url: string; linkId: string }> {
  const plan = getPlan(params.plan);
  const appUrl = getAppUrl();

  // Los links no aceptan "reference" ni valores en customer_data: el usuario y el plan van en el sku.
  const body = {
    name: `Control Sanitario Piscinas - ${plan.nombre}`,
    description: plan.descripcion,
    single_use: true,
    collect_shipping: false,
    currency: "COP",
    amount_in_cents: plan.precioCop * 100,
    redirect_url: `${appUrl}/suscripcion?success=wompi&plan=${params.plan}`,
    sku: buildWompiSku(params.plan, params.userId),
  };

  const res = await fetch(`${wompiBaseUrl()}/payment_links`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.WOMPI_PRIVATE_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Wompi error: ${err}`);
  }

  const json = (await res.json()) as { data: { id: string } };
  const linkId = json.data.id;
  return { url: `https://checkout.wompi.co/l/${linkId}`, linkId };
}

/**
 * Datos del pago aprobado de un link nuestro, leidos de la API de Wompi.
 * Se consulta a Wompi porque la firma del evento no cubre payment_link_id.
 */
export async function getApprovedLinkPayment(transactionId: string): Promise<
  { userId: string; plan: PlanId; montoCop: number } | null
> {
  const tx = await wompiGet<{
    status: string;
    amount_in_cents: number;
    payment_link_id: string | null;
  }>(`/transactions/${encodeURIComponent(transactionId)}`);
  if (tx.status !== "APPROVED" || !tx.payment_link_id) return null;

  const link = await wompiGet<{ sku: string | null; amount_in_cents: number | null }>(
    `/payment_links/${encodeURIComponent(tx.payment_link_id)}`,
  );
  const ref = parseWompiSku(link.sku);
  if (!ref || link.amount_in_cents !== tx.amount_in_cents) return null;

  return { ...ref, montoCop: Math.round(tx.amount_in_cents / 100) };
}
