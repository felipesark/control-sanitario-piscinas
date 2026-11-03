"use client";

import { useState } from "react";
import { NumberInput } from "@/components/ui";
import { estadoValor, fueraDeRango, textoRango, type RangoLegal } from "@/lib/rangos-legales";

interface MedidaInputProps {
  value: number | null;
  onChange: (value: number | null) => void;
  rango?: RangoLegal;
  limite?: { min: number; max: number };
}

function parse(text: string): number | null {
  if (text.trim() === "") return null;
  const n = Number(text.replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

const COLOR = {
  ok: "border-emerald-500! text-emerald-600!",
  ideal: "border-amber-500! text-amber-600!",
  fuera: "border-red-500! text-red-600!",
};

/**
 * Validacion al digitar (documento del operador, en orden):
 * 1. fuera del limite fisico: se rechaza; 3. fuera de rango: doble digitacion; luego verde/amarillo/rojo.
 * Solo se entrega al padre un valor valido y, si esta fuera de rango, confirmado.
 */
export function MedidaInput({ value, onChange, rango, limite }: MedidaInputProps) {
  const [draft, setDraft] = useState(value === null ? "" : String(value));
  const [confirmacion, setConfirmacion] = useState("");
  const [tocado, setTocado] = useState(false);

  const imposible = (n: number) => Boolean(limite && (n < limite.min || n > limite.max));
  const fuera = (n: number) => Boolean(rango && fueraDeRango(n, rango));

  const n = parse(draft);
  const esImposible = n !== null && imposible(n);
  const pendiente = n !== null && !esImposible && fuera(n) && value !== n;
  const estado = value !== null && rango ? estadoValor(value, rango) : null;

  return (
    <>
      <NumberInput
        value={draft}
        className={estado ? COLOR[estado] : ""}
        onFocus={() => setTocado(false)}
        onBlur={() => setTocado(true)}
        onChange={(e) => {
          const text = e.target.value;
          const x = parse(text);
          setDraft(text);
          setConfirmacion("");
          onChange(x === null || imposible(x) || fuera(x) ? null : x);
        }}
      />
      {esImposible && tocado ? (
        <span className="mt-1 block text-xs font-medium text-red-600">
          Valor imposible (límite físico {limite!.min} – {limite!.max}). Revise la lectura.
        </span>
      ) : null}
      {pendiente && tocado ? (
        <span className="mt-2 block rounded-xl border border-red-500/40 bg-red-500/10 p-2 text-xs text-red-600">
          Fuera de rango. Escriba el valor otra vez para confirmar.
          <NumberInput
            aria-label="Confirmar valor"
            className="mt-1.5"
            value={confirmacion}
            onChange={(e) => {
              setConfirmacion(e.target.value);
              if (parse(e.target.value) === n) onChange(n);
            }}
          />
          {confirmacion && parse(confirmacion) !== n ? (
            <span className="mt-1 block font-medium">No coincide con el primer valor.</span>
          ) : null}
        </span>
      ) : null}
      {rango ? (
        <span className="mt-1 block text-xs text-[var(--muted)]">Rango: {textoRango(rango)}</span>
      ) : null}
    </>
  );
}
