import { createHash, timingSafeEqual } from "node:crypto";

// Sin imports locales: tests/wompi-signature.test.mjs lo carga directo con Node.

export interface WompiSignedEvent {
  event?: string;
  data: Record<string, unknown>;
  signature?: { properties?: string[]; checksum?: string };
  timestamp?: number;
}

/** Checksum de eventos Wompi: SHA256(valores de signature.properties + timestamp + secreto de eventos). */
export function verifyWompiEvent(event: WompiSignedEvent, secret: string | undefined): boolean {
  const sig = event?.signature;
  if (!secret || !sig?.checksum || !Array.isArray(sig.properties) || event.timestamp == null) {
    return false;
  }
  const values = sig.properties.map((path) =>
    path.split(".").reduce<unknown>(
      (obj, key) => (obj as Record<string, unknown> | undefined)?.[key],
      event.data,
    ),
  );
  const expected = createHash("sha256")
    .update(values.join("") + String(event.timestamp) + secret)
    .digest("hex");
  const given = sig.checksum.toLowerCase();
  return given.length === expected.length &&
    timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

// El sku del link (max 36 caracteres) lleva plan + usuario: "m" | "a" + uuid sin guiones.
export function buildWompiSku(plan: "mensual" | "anual", userId: string): string {
  return (plan === "anual" ? "a" : "m") + userId.replace(/-/g, "");
}

export function parseWompiSku(
  sku: string | null | undefined,
): { plan: "mensual" | "anual"; userId: string } | null {
  const m = /^([am])([0-9a-f]{32})$/i.exec(sku ?? "");
  if (!m) return null;
  const h = m[2].toLowerCase();
  return {
    plan: m[1].toLowerCase() === "a" ? "anual" : "mensual",
    userId: `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`,
  };
}
