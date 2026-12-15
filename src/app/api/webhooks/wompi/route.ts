import { NextResponse } from "next/server";
import { activateSubscription } from "@/lib/subscription-service";
import { getApprovedLinkPayment, verifyWompiEvent, type WompiSignedEvent } from "@/lib/wompi";

export async function POST(request: Request) {
  let event: WompiSignedEvent;
  try {
    event = JSON.parse(await request.text()) as WompiSignedEvent;
  } catch {
    return NextResponse.json({ error: "JSON invalido" }, { status: 400 });
  }

  if (!verifyWompiEvent(event, process.env.WOMPI_INTEGRITY_SECRET)) {
    return NextResponse.json({ error: "Firma invalida" }, { status: 401 });
  }

  const tx = event.data.transaction as { id?: string; status?: string } | undefined;
  if (event.event !== "transaction.updated" || tx?.status !== "APPROVED" || !tx.id) {
    return NextResponse.json({ received: true });
  }

  try {
    const pago = await getApprovedLinkPayment(tx.id);
    if (!pago) {
      console.warn(`Wompi: transaccion ${tx.id} aprobada sin link de suscripcion reconocible`);
      return NextResponse.json({ received: true });
    }
    await activateSubscription({
      userId: pago.userId,
      plan: pago.plan,
      proveedor: "wompi",
      transactionId: tx.id,
      montoCop: pago.montoCop,
    });
  } catch (e) {
    // 500 para que Wompi reintente; activateSubscription ignora transacciones ya aplicadas.
    console.error("Wompi webhook error:", e);
    return NextResponse.json({ error: "Error procesando evento" }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
