import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { verifyWompiEvent, buildWompiSku, parseWompiSku } from "../src/lib/wompi-signature.ts";

// Ejemplo de la documentacion de eventos de Wompi.
const SECRET = "prod_events_OcHnIzeBl5socpwByQ4hA52Em3USQ93Z";
const docEvent = () => ({
  event: "transaction.updated",
  data: { transaction: { id: "1234-1610641025-49201", status: "APPROVED", amount_in_cents: 4490000 } },
  signature: {
    properties: ["transaction.id", "transaction.status", "transaction.amount_in_cents"],
    checksum: createHash("sha256")
      .update("1234-1610641025-49201APPROVED44900001530291411" + SECRET)
      .digest("hex").toUpperCase(),
  },
  timestamp: 1530291411,
});

test("acepta el evento firmado como indica Wompi (hex en mayusculas)", () => {
  assert.equal(verifyWompiEvent(docEvent(), SECRET), true);
});

test("rechaza evento alterado, secreto incorrecto o sin firma", () => {
  const alterado = docEvent();
  alterado.data.transaction.amount_in_cents = 100;
  assert.equal(verifyWompiEvent(alterado, SECRET), false);
  assert.equal(verifyWompiEvent(docEvent(), "otro"), false);
  assert.equal(verifyWompiEvent(docEvent(), undefined), false);
  assert.equal(verifyWompiEvent({ ...docEvent(), signature: undefined }, SECRET), false);
});

test("sku ida y vuelta, y rechaza sku ajeno", () => {
  const userId = "3f2b1c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";
  const sku = buildWompiSku("anual", userId);
  assert.ok(sku.length <= 36);
  assert.deepEqual(parseWompiSku(sku), { plan: "anual", userId });
  assert.deepEqual(parseWompiSku(buildWompiSku("mensual", userId))?.plan, "mensual");
  assert.equal(parseWompiSku("PROD-123"), null);
  assert.equal(parseWompiSku(null), null);
});
