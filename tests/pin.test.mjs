import { test } from "node:test";
import assert from "node:assert/strict";
import { crearPin, identificarPorPin, registrarFallo, PIN_BLOQUEO_MS } from "../src/lib/pin.ts";

test("reconoce a la persona por su PIN y a nadie con otro PIN", async () => {
  const carlos = { id: "c", nombre: "Carlos", ...(await crearPin("1234")) };
  const luisa = { id: "l", nombre: "Luisa", ...(await crearPin("9876")) };
  const sinPin = { id: "s", nombre: "Sin PIN" };
  const personas = [sinPin, carlos, luisa];
  assert.equal((await identificarPorPin("9876", personas))?.id, "l");
  assert.equal((await identificarPorPin("1234", personas))?.id, "c");
  assert.equal(await identificarPorPin("0000", personas), null);
  assert.equal(await identificarPorPin("12a4", personas), null);
});

test("no guarda el PIN en claro y rechaza PIN mal formado", async () => {
  const p = await crearPin("4321");
  assert.ok(!JSON.stringify(p).includes("4321"));
  await assert.rejects(() => crearPin("123"));
});

test("cinco fallos bloquean cinco minutos", () => {
  let e = { fallos: 0, bloqueadoHasta: 0 };
  for (let i = 0; i < 4; i++) e = registrarFallo(e, 1000);
  assert.equal(e.bloqueadoHasta, 0);
  e = registrarFallo(e, 1000);
  assert.equal(e.bloqueadoHasta, 1000 + PIN_BLOQUEO_MS);
  assert.equal(e.fallos, 0);
});
