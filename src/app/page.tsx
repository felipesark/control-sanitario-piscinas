"use client";

import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { SubscriptionBanner } from "@/components/SubscriptionBanner";
import { Aviso, Check } from "@/components/flujo";
import { useAppData } from "@/hooks/useAppData";
import { formatFechaHoy, registroParaAnotar, saveRegistro } from "@/lib/storage";
import { diaConPublico, faltantesActivacion, franjaDelDia } from "@/lib/operacion";
import { evaluarRegistro } from "@/lib/rangos-legales";
import { eventoInfo, estadoEstanque, fechaLarga, horaLegible, numero } from "@/lib/estado-estanque";
import { exportarLibroRangoPDF } from "@/lib/pdf-export";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import type { AppData, Instalacion, MomentoDia, RegistroDiario } from "@/lib/types";

const MOMENTO_TEXTO: Record<MomentoDia, string> = { inicio: "el inicio", cierre: "el cierre", verificacion: "la nueva medición" };

function contexto(inst: Instalacion) {
  return {
    tipoEstructura: inst.tipoEstructura,
    categoria: inst.categoria,
    cubierta: inst.presentacion === "cubierta",
    aforo: inst.maximoBanistas,
  };
}

/** Como va cada estanque hoy. */
function resumenEstanque(data: AppData, inst: Instalacion, hoy: string) {
  const r = data.registros.find((x) => x.fecha === hoy && x.instalacionId === inst.id) ?? null;
  const conPublico = diaConPublico(inst, { fecha: hoy, abiertoAlPublico: r?.abiertoAlPublico ?? null });
  const inicio = r?.progreso.inicio ?? false;
  const cierre = r?.progreso.cierre ?? false;
  const total = conPublico ? 2 : 1;
  const hechos = Number(inicio) + Number(conPublico && cierre);
  const tieneDatos = Boolean(r && (inicio || r.eventos.length));
  const estado = r && tieneDatos ? estadoEstanque(r, contexto(inst), data.rangosCatalogo) : null;
  const alertas = r ? evaluarRegistro(r, contexto(inst), data.rangosCatalogo).filter((a) => a.nivel === "critico") : [];
  const fallaEn = (m: MomentoDia) => alertas.some((a) => a.id.endsWith(`-${m}`));
  return { inst, r, conPublico, inicio, cierre, total, hechos, estado, alertas, fallaEn, sinActivar: faltantesActivacion(inst).length > 0 };
}

type Resumen = ReturnType<typeof resumenEstanque>;

/** "pH 7,6 en el cierre." a partir de la primera alerta critica de una medicion. */
function textoProblema(e: Resumen): string | null {
  const a = e.alertas.find((x) => /-(inicio|cierre|verificacion)$/.test(x.id));
  if (!a) return null;
  const m = a.id.split("-").at(-1) as MomentoDia;
  const nombre = a.campo.replace(/\s*\(.*\)$/, "");
  return `${nombre} ${typeof a.valor === "number" ? numero(a.valor) : a.valor} en ${MOMENTO_TEXTO[m]}.`;
}

function Ficha({
  titulo,
  sub,
  tono,
  href,
}: {
  titulo: string;
  sub: string;
  tono: "hecho" | "ahora" | "despues" | "falla";
  href?: string;
}) {
  const estilo = {
    hecho: "bg-[var(--ok-soft)] text-[var(--ok)] border-transparent",
    ahora: "bg-[var(--sky-soft)] border-[var(--sky)] text-[var(--sky)]",
    despues: "bg-[var(--pending)] border-transparent text-[var(--muted)]",
    falla: "bg-[var(--bad-soft)] border-transparent text-[var(--bad)]",
  }[tono];
  const contenido = (
    <>
      <span className="flex items-center justify-between font-bold text-[var(--foreground)]">
        {titulo}
        {tono === "hecho" ? (
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--ok)] text-white">
            <Check className="h-3.5 w-3.5" />
          </span>
        ) : tono === "falla" ? (
          <Aviso className="h-5 w-5 text-[var(--bad)]" />
        ) : null}
      </span>
      <span className="block text-sm font-semibold">{sub}</span>
    </>
  );
  const cls = `block rounded-xl border-2 px-3 py-2.5 ${estilo}`;
  return href ? (
    <Link href={href} className={cls}>
      {contenido}
    </Link>
  ) : (
    <div className={cls}>{contenido}</div>
  );
}

export default function HoyPage() {
  const { data } = useAppData();
  const hoy = formatFechaHoy();

  if (!data) {
    return (
      <AppShell active="/" title="Hoy" plain>
        <p className="p-6 text-sm text-[var(--muted)]">Cargando...</p>
      </AppShell>
    );
  }

  const estanques = data.instalaciones.map((inst) => resumenEstanque(data, inst, hoy));
  const activos = estanques.filter((e) => !e.sinActivar);
  const siguienteInicio = activos.find((e) => !e.inicio);
  const siguienteCierre = activos.find((e) => e.conPublico && e.inicio && !e.cierre);
  const sigue = siguienteInicio
    ? { e: siguienteInicio, fase: "inicio" as const }
    : siguienteCierre
      ? { e: siguienteCierre, fase: "cierre" as const }
      : null;
  const diaCompleto = activos.length > 0 && activos.every((e) => e.hechos === e.total);
  const sinEmpezar = activos.filter((e) => !e.inicio);
  const abrimos = sinEmpezar.some((e) => e.conPublico);
  const configCompleta = Boolean(data.establecimiento.razonSocial);
  const href = (e: Resumen, fase: string) => `/registro?estanque=${e.inst.id}&fase=${fase}`;
  const franjaTxt = (inst: Instalacion) => {
    const f = franjaDelDia(inst, hoy);
    return f.inicio && f.fin ? `${horaLegible(f.inicio)} a ${horaLegible(f.fin)}` : "";
  };

  const cambiarApertura = () => {
    for (const e of sinEmpezar) {
      const r: RegistroDiario = registroParaAnotar(hoy, e.inst.id);
      saveRegistro({ ...r, abiertoAlPublico: !abrimos });
    }
  };

  return (
    <AppShell active="/" title="Hoy" plain>
      <div className="mx-auto max-w-md space-y-4 lg:max-w-2xl">
        {isSupabaseConfigured() ? <SubscriptionBanner /> : null}

        <header className="flex items-start justify-between gap-3 pt-2">
          <div className="min-w-0">
            <p className="text-sm font-medium text-[var(--muted)]">{fechaLarga(hoy)}</p>
            <h1 className="font-display text-4xl font-bold leading-tight">Hoy</h1>
            <p className="truncate text-sm text-[var(--muted)]">{data.establecimiento.razonSocial || "Configure el establecimiento"}</p>
          </div>
          <Link
            href="/evento"
            className="shrink-0 rounded-full border-2 border-[var(--muted)]/50 bg-[var(--surface)] px-4 py-2 text-sm font-bold"
          >
            Reportar evento
          </Link>
        </header>

        {!configCompleta || activos.length === 0 ? (
          <div className="rounded-2xl border-2 border-[var(--warn)] bg-[var(--warn-soft)] p-4">
            <p className="font-bold text-[var(--warn)]">Falta configurar</p>
            <p className="mt-1 text-sm">
              El administrador debe completar el establecimiento y activar los estanques antes de registrar.
            </p>
            <Link href="/configuracion" className="mt-2 inline-block text-sm font-bold underline">
              Ir a Configuración
            </Link>
          </div>
        ) : null}

        {diaCompleto ? (
          <section className="rounded-2xl border-2 border-[var(--ok)] bg-[var(--ok-soft)] p-4">
            <p className="font-display flex items-center gap-2 text-3xl font-bold text-[var(--ok)]">
              <span className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-[var(--ok)]">
                <Check className="h-5 w-5" />
              </span>
              Día completo
            </p>
            <p className="mt-1">
              {activos.length === 1
                ? "El estanque tiene todo firmado."
                : `Los ${activos.length} estanques tienen ${activos.every((e) => e.conPublico) ? "inicio y cierre" : "lo del día"} firmados.`}
            </p>
          </section>
        ) : sigue ? (
          <section className="rounded-2xl border-2 border-[var(--sky)] bg-[var(--sky-soft)] p-4">
            <p className="text-sm font-bold text-[var(--sky)]">
              Lo que sigue
              {sigue.fase === "cierre" && franjaTxt(sigue.e.inst) ? ` · de ${franjaTxt(sigue.e.inst)}` : ""}
            </p>
            <h2 className="font-display mt-1 text-2xl font-bold">
              {sigue.fase === "inicio" ? "Inicio" : "Cierre"} de {sigue.e.inst.nombre}
            </h2>
            {sigue.fase === "inicio" ? (
              <p className="mt-1">
                Antes de abrir
                {sigue.e.inst.operacion.horaApertura ? `, a las ${horaLegible(sigue.e.inst.operacion.horaApertura)}` : ""}. Son 4
                pasos cortos.
              </p>
            ) : null}
            <Link
              href={href(sigue.e, sigue.fase)}
              className="mt-3 flex items-center justify-center gap-2 rounded-2xl bg-[var(--btn)] px-4 py-4 font-bold text-[var(--btn-text)]"
            >
              {sigue.fase === "inicio" ? "Hacer el inicio" : "Hacer el cierre"}
              <span aria-hidden>›</span>
            </Link>
          </section>
        ) : null}

        <div className="flex items-center justify-between">
          <h2 className="font-bold">Estanques de hoy</h2>
          {sinEmpezar.length ? (
            <button type="button" onClick={cambiarApertura} className="text-sm font-bold text-[var(--sky)]">
              {abrimos ? "Hoy no abrimos" : "Hoy sí abrimos"}
            </button>
          ) : null}
        </div>

        {estanques.map((e) => {
          const noApto = e.estado && !e.estado.apto;
          const verificado = e.r?.firmas.verificacion && e.estado?.apto;
          const eventoMalo = e.estado?.eventos[0];
          const esSigue = (f: string) => sigue?.e.inst.id === e.inst.id && sigue.fase === f;
          return (
            <section
              key={e.inst.id}
              className={`rounded-2xl border-2 bg-[var(--surface)] p-4 ${noApto ? "border-[var(--bad)]" : "border-[var(--line)]"}`}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-lg font-bold">{e.inst.nombre}</h3>
                {noApto ? (
                  <span className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[var(--bad-soft)] px-2.5 py-1 text-sm font-bold text-[var(--bad)]">
                    <Aviso /> No apto
                  </span>
                ) : (
                  <span className={`text-sm ${e.hechos === e.total ? "font-bold text-[var(--ok)]" : "text-[var(--muted)]"}`}>
                    {e.hechos} de {e.total}
                  </span>
                )}
              </div>
              {e.sinActivar ? (
                <p className="mt-2 text-sm text-[var(--muted)]">Falta activarlo en Configuración.</p>
              ) : (
                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  <Ficha
                    titulo="Inicio"
                    href={href(e, "inicio")}
                    tono={e.inicio ? (e.fallaEn("inicio") ? "falla" : "hecho") : esSigue("inicio") ? "ahora" : "despues"}
                    sub={e.inicio ? horaLegible(e.r!.horasFase.inicio) : esSigue("inicio") ? "Ahora" : "Después"}
                  />
                  {e.conPublico ? (
                    <Ficha
                      titulo="Cierre"
                      href={e.inicio ? href(e, "cierre") : undefined}
                      tono={e.cierre ? (e.fallaEn("cierre") ? "falla" : "hecho") : esSigue("cierre") ? "ahora" : "despues"}
                      sub={e.cierre ? horaLegible(e.r!.horasFase.cierre) : esSigue("cierre") ? "Ahora" : franjaTxt(e.inst) || "Después"}
                    />
                  ) : (
                    <Ficha titulo="Cierre" tono="despues" sub="No aplica hoy" />
                  )}
                </div>
              )}
              {noApto ? (
                <>
                  <p className="mt-3 text-sm font-semibold text-[var(--bad)]">
                    {eventoMalo
                      ? `${eventoInfo(eventoMalo.tipo).titulo} a las ${horaLegible(eventoMalo.hora)}`
                      : textoProblema(e)}
                    {e.estado?.ultima && e.estado.ultima !== "inicio" && e.conPublico ? " Desalojada." : " Cerrada."}
                  </p>
                  <Link
                    href={href(e, "verificacion")}
                    className="mt-2 block rounded-2xl border-2 border-[var(--bad)] px-4 py-3 text-center font-bold text-[var(--bad)]"
                  >
                    Nueva medición
                  </Link>
                </>
              ) : verificado && textoProblema(e) ? (
                <p className="mt-3 text-sm text-[var(--muted)]">
                  {textoProblema(e)} Verificado en rango a las {horaLegible(e.r!.horaVerificacion)}
                </p>
              ) : null}
            </section>
          );
        })}

        {diaCompleto ? (
          <button
            type="button"
            onClick={() => exportarLibroRangoPDF(data, hoy, hoy)}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-[var(--muted)]/50 bg-[var(--surface)] px-4 py-3.5 font-bold"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="M7 3h7l5 5v13H7z" strokeLinejoin="round" />
              <path d="M14 3v5h5" strokeLinejoin="round" />
            </svg>
            Ver el PDF de hoy
          </button>
        ) : null}
      </div>
    </AppShell>
  );
}
