"use client";

import { useState, type ReactNode } from "react";
import { PIN_LARGO, registrarFallo, type EstadoFallos } from "@/lib/pin";

/* Piezas del flujo del operador (diseno Glu): pantalla de paso, opciones de un toque y teclados. */

export function Check({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.6" aria-hidden>
      <path d="M5 12.5l4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Aviso({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
      <path d="M12 4 2.8 20h18.4L12 4Z" strokeLinejoin="round" />
      <path d="M12 10v4.5M12 17.2v.3" strokeLinecap="round" />
    </svg>
  );
}

export function Tarjeta({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 ${className}`}>{children}</div>
  );
}

export function BotonPrincipal({
  children,
  onClick,
  disabled,
  type = "button",
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  type?: "button" | "submit";
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className="w-full rounded-2xl bg-[var(--btn)] px-4 py-4 text-base font-bold text-[var(--btn-text)] transition active:scale-[0.99] disabled:bg-[var(--disabled)] disabled:text-[var(--muted)]"
    >
      {children}
    </button>
  );
}

export function BotonSecundario({ children, onClick }: { children: ReactNode; onClick?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full rounded-2xl border-2 border-[var(--muted)]/50 bg-[var(--surface)] px-4 py-3.5 text-base font-bold text-[var(--foreground)]"
    >
      {children}
    </button>
  );
}

/** Pantalla de un paso: volver, contador, barra de pasos, titulo y pie fijo abajo. */
export function PantallaPaso({
  etiqueta,
  onVolver,
  paso,
  total,
  titulo,
  descripcion,
  children,
  pie,
}: {
  etiqueta: string;
  onVolver: () => void;
  paso?: number;
  total?: number;
  titulo?: string;
  descripcion?: string;
  children: ReactNode;
  pie?: ReactNode;
}) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-[var(--canvas)] px-5 pb-5 safe-top">
      <div className="flex items-center gap-3 pt-6">
        <button type="button" onClick={onVolver} aria-label="Volver" className="-ml-1 rounded-lg p-1 text-[var(--foreground)]">
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden>
            <path d="M15 5l-7 7 7 7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <p className="flex-1 truncate text-sm font-medium text-[var(--muted)]">{etiqueta}</p>
        {paso && total ? (
          <p className="text-sm font-bold">
            {paso} de {total}
          </p>
        ) : null}
      </div>
      {paso && total ? (
        <div className="mt-3 flex gap-1.5" aria-hidden>
          {Array.from({ length: total }, (_, i) => (
            <span key={i} className={`h-1.5 flex-1 rounded-full ${i < paso ? "bg-[var(--btn)]" : "bg-[var(--line)]"}`} />
          ))}
        </div>
      ) : null}
      {titulo ? <h1 className="font-display mt-5 text-[1.9rem] font-bold leading-tight">{titulo}</h1> : null}
      {descripcion ? <p className="mt-1 text-sm text-[var(--muted)]">{descripcion}</p> : null}
      <div className="mt-3 flex-1 space-y-3">{children}</div>
      {pie ? <div className="sticky bottom-0 mt-4 space-y-2 bg-[var(--canvas)] pt-2 safe-bottom">{pie}</div> : null}
    </div>
  );
}

export type TonoOpcion = "cumple" | "falla" | "neutro";

/** Boton de un toque. La opcion que cumple se ve en verde como guia. */
export function Opcion({
  activo,
  tono,
  onClick,
  children,
  className = "",
}: {
  activo: boolean;
  tono: TonoOpcion;
  onClick: () => void;
  children: ReactNode;
  className?: string;
}) {
  const estilo = activo
    ? tono === "cumple"
      ? "border-[var(--ok)] bg-[var(--ok-soft)] text-[var(--ok)]"
      : tono === "falla"
        ? "border-[var(--bad)] bg-[var(--bad-soft)] text-[var(--bad)]"
        : "border-[var(--btn)] bg-[var(--sky-soft)] text-[var(--foreground)]"
    : tono === "cumple"
      ? "border-[var(--ok)] bg-[var(--surface)] text-[var(--ok)]"
      : "border-[var(--muted)]/50 bg-[var(--surface)] text-[var(--foreground)]";
  return (
    <button
      type="button"
      aria-pressed={activo}
      onClick={onClick}
      className={`flex min-h-12 items-center justify-center gap-1.5 rounded-xl border-2 px-3 py-2 text-sm font-bold leading-tight transition ${estilo} ${className}`}
    >
      {activo ? <Check /> : null}
      {children}
    </button>
  );
}

/** Pregunta con dos opciones; la primera es la que cumple. */
export function Pregunta<T extends string | boolean>({
  titulo,
  detalle,
  value,
  onChange,
  opciones,
}: {
  titulo: string;
  detalle?: string;
  value: T | null;
  onChange: (v: T) => void;
  opciones: { valor: T; label: string; tono: TonoOpcion }[];
}) {
  return (
    <Tarjeta>
      <p className="font-bold">{titulo}</p>
      {detalle ? <p className="text-xs text-[var(--muted)]">{detalle}</p> : null}
      <div className="mt-2.5 grid grid-cols-2 gap-2">
        {opciones.map((o) => (
          <Opcion key={String(o.valor)} activo={value === o.valor} tono={o.tono} onClick={() => onChange(o.valor)}>
            {o.label}
          </Opcion>
        ))}
      </div>
    </Tarjeta>
  );
}

/** Caja pequena para un numero corto (banistas, horas, cantidades). */
export function CajaNumero({
  value,
  onChange,
  sufijo,
  label,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  sufijo?: string;
  label: string;
}) {
  return (
    <label className="flex items-baseline gap-1 rounded-xl border-2 border-[var(--muted)]/60 bg-[var(--surface)] px-2.5 py-1.5">
      <input
        aria-label={label}
        inputMode="decimal"
        value={value ?? ""}
        onChange={(e) => {
          const t = e.target.value.replace(",", ".").trim();
          onChange(t === "" || Number.isNaN(Number(t)) ? null : Number(t));
        }}
        className="font-display w-14 bg-transparent text-right text-xl font-bold outline-none"
      />
      {sufijo ? <span className="font-display text-lg font-bold">{sufijo}</span> : null}
    </label>
  );
}

function Tecla({ children, onClick, label, className = "" }: { children: ReactNode; onClick: () => void; label?: string; className?: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={`flex h-14 items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--surface)] text-xl font-medium active:bg-[var(--sky-soft)] ${className}`}
    >
      {children}
    </button>
  );
}

const Borrar = () => (
  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
    <path d="M9 5h11v14H9l-6-7 6-7Z" strokeLinejoin="round" />
    <path d="m12 9 5 6M17 9l-5 6" strokeLinecap="round" />
  </svg>
);

/** Teclado numerico con coma y "Siguiente". */
export function TecladoNumerico({
  onTecla,
  onBorrar,
  onSiguiente,
  conComa = true,
}: {
  onTecla: (t: string) => void;
  onBorrar: () => void;
  onSiguiente: () => void;
  conComa?: boolean;
}) {
  return (
    <div className="grid grid-cols-4 gap-2">
      {["1", "2", "3"].map((d) => (
        <Tecla key={d} onClick={() => onTecla(d)}>{d}</Tecla>
      ))}
      <Tecla label="Borrar" onClick={onBorrar} className="bg-[var(--sky-soft)]">
        <Borrar />
      </Tecla>
      {["4", "5", "6"].map((d) => (
        <Tecla key={d} onClick={() => onTecla(d)}>{d}</Tecla>
      ))}
      <button
        type="button"
        onClick={onSiguiente}
        className="row-span-3 flex flex-col items-center justify-center gap-1 rounded-xl bg-[var(--btn)] text-sm font-bold text-[var(--btn-text)]"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden>
          <path d="M9 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        Siguiente
      </button>
      {["7", "8", "9"].map((d) => (
        <Tecla key={d} onClick={() => onTecla(d)}>{d}</Tecla>
      ))}
      {conComa ? <Tecla label="Coma" onClick={() => onTecla(",")}>,</Tecla> : <span />}
      <Tecla onClick={() => onTecla("0")} className="col-span-2">0</Tecla>
    </div>
  );
}

export interface CampoMedida {
  id: string;
  label: string;
  detalle?: string;
  valor: number | null;
  onChange: (v: number | null) => void;
  /** "ok" = En rango, "fuera" = Fuera de rango. */
  estado?: "ok" | "ideal" | "fuera" | null;
  limite?: { min: number; max: number };
}

const aTexto = (v: number | null) => (v === null ? "" : String(v).replace(".", ","));

const FEMENINO = /^(presi|temperatura|alcalinidad|dureza|humedad)/i;
/** "Escribe el cloro libre con el teclado." / "Escribe la presión..." */
function pista(label: string) {
  const l = /^(pH|ORP|CO)/.test(label) ? label : label.toLowerCase();
  return `Escribe ${FEMENINO.test(label) ? "la" : "el"} ${l} con el teclado.`;
}

/** Lista de medidas que se escriben con el teclado, una a la vez. */
export function MedidasConTeclado({
  campos,
  activo,
  onActivar,
  onTerminar,
  aviso,
  arriba,
}: {
  campos: CampoMedida[];
  activo: number;
  onActivar: (i: number) => void;
  onTerminar: () => void;
  aviso?: ReactNode;
  arriba?: ReactNode;
}) {
  const campo = campos[Math.min(activo, campos.length - 1)];
  const [texto, setTexto] = useState(aTexto(campo.valor));
  const [error, setError] = useState("");
  const [campoId, setCampoId] = useState(campo.id);
  // Al cambiar de campo, el texto arranca con lo que ya tenia ese campo.
  if (campoId !== campo.id) {
    setCampoId(campo.id);
    setTexto(aTexto(campo.valor));
    setError("");
  }

  const escribir = (t: string) => {
    setError("");
    setTexto(t);
    const n = Number(t.replace(",", "."));
    campo.onChange(t === "" || Number.isNaN(n) ? null : n);
  };

  const tecla = (d: string) => {
    if (d === "," && (texto.includes(",") || texto === "")) return;
    const [, dec] = texto.split(",");
    if (dec !== undefined && dec.length >= 2) return;
    if (texto.replace(",", "").length >= 5) return;
    escribir(texto === "0" && d !== "," ? d : texto + d);
  };

  const siguiente = () => {
    if (campo.valor === null) return setError(pista(campo.label));
    if (campo.limite && (campo.valor < campo.limite.min || campo.valor > campo.limite.max)) {
      return setError(`${aTexto(campo.valor)} no es posible: revisa el valor (${campo.limite.min} a ${campo.limite.max}).`);
    }
    const vacio = campos.findIndex((c, i) => i > activo && c.valor === null);
    if (activo < campos.length - 1) return onActivar(vacio >= 0 ? vacio : activo + 1);
    const pendiente = campos.findIndex((c) => c.valor === null);
    if (pendiente >= 0) return onActivar(pendiente);
    onTerminar();
  };

  return (
    <div className="flex flex-1 flex-col">
      {arriba}
      <div className="space-y-2.5">
        {campos.map((c, i) => {
          const sel = i === activo;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => onActivar(i)}
              className={`flex w-full items-center justify-between gap-3 rounded-2xl border-2 bg-[var(--surface)] px-4 py-3 text-left ${
                sel ? "border-[var(--btn)] ring-4 ring-[var(--sky)]/40" : "border-[var(--line)]"
              }`}
            >
              <span className="min-w-0">
                <span className="block font-bold">{c.label}</span>
                {c.detalle ? <span className="block text-xs text-[var(--muted)]">{c.detalle}</span> : null}
              </span>
              <span className="shrink-0 text-right">
                <span
                  className={`font-display block text-3xl font-bold ${
                    c.valor === null ? "text-[var(--muted)]" : c.estado === "fuera" ? "text-[var(--bad)]" : c.estado === "ok" ? "text-[var(--ok)]" : ""
                  }`}
                >
                  {sel ? texto || "0,0" : aTexto(c.valor) || "0,0"}
                </span>
                {c.valor !== null && c.estado ? (
                  <span className={`block text-xs font-bold ${c.estado === "fuera" ? "text-[var(--bad)]" : c.estado === "ok" ? "text-[var(--ok)]" : "text-[var(--warn)]"}`}>
                    {c.estado === "fuera" ? "Fuera de rango" : c.estado === "ok" ? "En rango" : "Fuera del ideal"}
                  </span>
                ) : null}
              </span>
            </button>
          );
        })}
      </div>
      <p role={error ? "alert" : undefined} className={`mt-3 text-sm font-medium ${error ? "text-[var(--bad)]" : "text-[var(--muted)]"}`}>
        {error || pista(campo.label)}
      </p>
      {aviso}
      <div className="flex-1" />
      <div className="sticky bottom-0 bg-[var(--canvas)] pt-3 safe-bottom">
        <TecladoNumerico onTecla={tecla} onBorrar={() => escribir(texto.slice(0, -1))} onSiguiente={siguiente} />
      </div>
    </div>
  );
}

const CLAVE_FALLOS = "glu-pin-fallos";

// Fuera del componente: solo se llama desde manejadores de eventos.
const ahora = () => Date.now();

function leerFallos(): EstadoFallos {
  try {
    return { fallos: 0, bloqueadoHasta: 0, ...JSON.parse(localStorage.getItem(CLAVE_FALLOS) ?? "{}") };
  } catch {
    return { fallos: 0, bloqueadoHasta: 0 };
  }
}

/**
 * Teclado de PIN. onPin devuelve un mensaje de error o null si firmo.
 * Cinco fallos seguidos bloquean la firma en este equipo durante 5 minutos.
 */
export function PinPad({
  titulo = `Escribe tu PIN de ${PIN_LARGO} números`,
  detalle = "Glu sabe quién firma por el PIN.",
  onPin,
}: {
  titulo?: string;
  detalle?: string;
  onPin: (pin: string) => Promise<string | null>;
}) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);

  const enviar = async (completo: string) => {
    const estado = leerFallos();
    const t = ahora();
    if (estado.bloqueadoHasta > t) {
      const min = Math.ceil((estado.bloqueadoHasta - t) / 60000);
      setError(`Demasiados intentos. Espera ${min} min o pide al administrador que restablezca tu PIN.`);
      setPin("");
      return;
    }
    setOcupado(true);
    const fallo = await onPin(completo);
    setOcupado(false);
    if (fallo) {
      localStorage.setItem(CLAVE_FALLOS, JSON.stringify(registrarFallo(estado, ahora())));
      setError(fallo);
      setPin("");
    } else {
      localStorage.removeItem(CLAVE_FALLOS);
    }
  };

  const tecla = (d: string) => {
    if (ocupado || pin.length >= PIN_LARGO) return;
    setError("");
    const next = pin + d;
    setPin(next);
    if (next.length === PIN_LARGO) void enviar(next);
  };

  return (
    <div className="text-center">
      <p className="font-bold">{titulo}</p>
      <p className="text-sm text-[var(--muted)]">{detalle}</p>
      <div className="my-4 flex justify-center gap-3" aria-label={`${pin.length} de ${PIN_LARGO} números`}>
        {Array.from({ length: PIN_LARGO }, (_, i) => (
          <span
            key={i}
            className={`h-5 w-5 rounded-full border-2 border-[var(--foreground)] ${i < pin.length ? "bg-[var(--foreground)]" : ""}`}
          />
        ))}
      </div>
      {error ? (
        <p role="alert" className="mb-3 text-sm font-semibold text-[var(--bad)]">
          {error}
        </p>
      ) : null}
      <div className="grid grid-cols-3 gap-2">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <Tecla key={d} onClick={() => tecla(d)}>{d}</Tecla>
        ))}
        <span />
        <Tecla onClick={() => tecla("0")}>0</Tecla>
        <Tecla label="Borrar" onClick={() => setPin((p) => p.slice(0, -1))} className="bg-[var(--sky-soft)]">
          <Borrar />
        </Tecla>
      </div>
    </div>
  );
}
