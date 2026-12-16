"use client";

import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { Tarjeta } from "@/components/flujo";
import { useAppData } from "@/hooks/useAppData";
import { horaLegible } from "@/lib/estado-estanque";

const ORDEN = [1, 2, 3, 4, 5, 6, 0];
const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

/** Solo lectura: el horario lo cambia el administrador en Configuración. */
export default function HorarioPage() {
  const { data } = useAppData();
  const rango = (f: { inicio: string; fin: string }) =>
    f.inicio && f.fin ? `${horaLegible(f.inicio)} a ${horaLegible(f.fin)}` : "Sin definir";

  return (
    <AppShell active="/horario" title="Horario" plain>
      <div className="mx-auto max-w-md space-y-4 pt-2 lg:max-w-2xl">
        <h1 className="font-display text-4xl font-bold">Horario</h1>
        {data?.instalaciones.map((inst) => {
          const op = inst.operacion;
          return (
            <Tarjeta key={inst.id}>
              <h2 className="text-lg font-bold">{inst.nombre}</h2>
              <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Días con público">
                {ORDEN.map((d) => {
                  const abierto = op.diasAbiertos[d] ?? true;
                  return (
                    <span
                      key={d}
                      title={`${DIAS[d]}: ${abierto ? "abierto" : "cerrado"}`}
                      className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                        abierto ? "bg-[var(--sky-soft)] text-[var(--sky)]" : "bg-[var(--pending)] text-[var(--muted)] line-through"
                      }`}
                    >
                      {DIAS[d].slice(0, 3)}
                    </span>
                  );
                })}
              </div>
              <dl className="mt-3 space-y-1.5 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-[var(--muted)]">Abre al público</dt>
                  <dd className="font-semibold">{op.horaApertura ? horaLegible(op.horaApertura) : "Sin definir"}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-[var(--muted)]">Cierre entre semana</dt>
                  <dd className="font-semibold">{rango(op.franjaSemana)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-[var(--muted)]">Cierre fin de semana y festivos</dt>
                  <dd className="font-semibold">{rango(op.franjaFinDeSemana)}</dd>
                </div>
              </dl>
            </Tarjeta>
          );
        })}
        <p className="text-sm text-[var(--muted)]">
          El inicio se hace antes de abrir. El cierre, dentro de la franja de máxima ocupación. Para cambiar el horario:{" "}
          <Link href="/configuracion" className="font-bold text-[var(--sky)] underline">
            Configuración
          </Link>
          .
        </p>
      </div>
    </AppShell>
  );
}
