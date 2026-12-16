"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Aviso, BotonPrincipal, Opcion, PantallaPaso, PinPad, Tarjeta } from "@/components/flujo";
import { useAppData } from "@/hooks/useAppData";
import { formatFechaHoy, registroParaAnotar, saveRegistro } from "@/lib/storage";
import { horaActual } from "@/lib/defaults";
import { identificarPorPin } from "@/lib/pin";
import { EVENTOS, eventoInfo, estadoEstanque, firmaDe, personasQueFirman } from "@/lib/estado-estanque";
import type { TipoEvento } from "@/lib/types";

export default function EventoPage() {
  const router = useRouter();
  const { data } = useAppData();
  const [estanqueId, setEstanqueId] = useState<string | null>(null);
  const [tipo, setTipo] = useState<TipoEvento | null>(null);
  const [nota, setNota] = useState("");
  const [firmar, setFirmar] = useState(false);

  if (!data) return <p className="p-6 text-sm text-[var(--muted)]">Cargando...</p>;

  const estanque = data.instalaciones.find((i) => i.id === estanqueId) ?? data.instalaciones[0];
  const personas = personasQueFirman(data.establecimiento);
  const etiqueta = "Reportar evento";

  if (!estanque) {
    return (
      <PantallaPaso etiqueta={etiqueta} onVolver={() => router.push("/")} titulo="No hay estanques">
        <Link href="/configuracion" className="font-bold underline">
          Ir a Configuración
        </Link>
      </PantallaPaso>
    );
  }

  if (!tipo) {
    return (
      <PantallaPaso etiqueta={etiqueta} onVolver={() => router.push("/")} titulo="¿Qué pasó?">
        {data.instalaciones.length > 1 ? (
          <div className="grid grid-cols-2 gap-2">
            {data.instalaciones.map((i) => (
              <Opcion key={i.id} activo={i.id === estanque.id} tono="neutro" onClick={() => setEstanqueId(i.id)}>
                {i.nombre}
              </Opcion>
            ))}
          </div>
        ) : null}
        <div className="overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)]">
          {EVENTOS.map((e) => (
            <button
              key={e.tipo}
              type="button"
              onClick={() => setTipo(e.tipo)}
              className="flex w-full items-center justify-between gap-3 border-b border-[var(--line)] px-4 py-3 text-left last:border-b-0"
            >
              <span>
                <span className={`block font-bold ${e.noApto ? "text-[var(--bad)]" : ""}`}>{e.titulo}</span>
                <span className="block text-sm text-[var(--muted)]">{e.detalle}</span>
              </span>
              <span aria-hidden className="text-xl text-[var(--muted)]">
                ›
              </span>
            </button>
          ))}
        </div>
        <p className="text-center text-sm text-[var(--muted)]">Hora, persona y estanque se anotan solos.</p>
      </PantallaPaso>
    );
  }

  const info = eventoInfo(tipo);
  const notaObligatoria = tipo === "observacion";
  const sinPin = personas.every((p) => !p.pinHash);

  const guardar = async (pin: string) => {
    const persona = await identificarPorPin(pin, personas);
    if (!persona) return "PIN incorrecto. Intenta de nuevo.";
    const hoy = formatFechaHoy();
    const r = registroParaAnotar(hoy, estanque.id);
    const next = {
      ...r,
      eventos: [...r.eventos, { id: crypto.randomUUID(), tipo, hora: horaActual(), nota: nota.trim(), firma: firmaDe(persona) }],
    };
    if (info.noApto) {
      const ctx = {
        tipoEstructura: estanque.tipoEstructura,
        categoria: estanque.categoria,
        cubierta: estanque.presentacion === "cubierta",
        aforo: estanque.maximoBanistas,
      };
      next.evaluacionEstanque = estadoEstanque(next, ctx, data.rangosCatalogo).apto ? "apto" : "no_apto";
    }
    saveRegistro(next);
    router.push("/");
    return null;
  };

  return (
    <PantallaPaso
      etiqueta={`${etiqueta} · ${estanque.nombre}`}
      onVolver={() => (firmar ? setFirmar(false) : setTipo(null))}
      titulo={info.titulo}
      descripcion={info.detalle}
      pie={
        firmar ? undefined : (
          <BotonPrincipal disabled={notaObligatoria && !nota.trim()} onClick={() => setFirmar(true)}>
            {notaObligatoria && !nota.trim() ? "Falta escribir qué pasó" : "Firmar"}
          </BotonPrincipal>
        )
      }
    >
      {info.noApto ? (
        <Tarjeta className="border-[var(--bad)] bg-[var(--bad-soft)]">
          <p className="flex items-center gap-2 font-bold text-[var(--bad)]">
            <Aviso /> {estanque.nombre} queda «No apto»
          </p>
          <p className="mt-1 text-sm">Desaloja el estanque. Vuelve a «Apto» con una nueva medición en rango.</p>
        </Tarjeta>
      ) : null}
      {firmar ? (
        sinPin ? (
          <Tarjeta className="border-[var(--warn)] bg-[var(--warn-soft)]">
            <p className="font-bold text-[var(--warn)]">Nadie tiene PIN todavía</p>
            <Link href="/configuracion" className="mt-2 inline-block text-sm font-bold underline">
              Ir a Configuración
            </Link>
          </Tarjeta>
        ) : (
          <PinPad onPin={guardar} />
        )
      ) : (
        <label className="block">
          <span className="font-bold">{notaObligatoria ? "¿Qué pasó?" : "Nota (opcional)"}</span>
          <textarea
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            rows={4}
            className="mt-2 w-full rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 py-2.5"
          />
        </label>
      )}
    </PantallaPaso>
  );
}
