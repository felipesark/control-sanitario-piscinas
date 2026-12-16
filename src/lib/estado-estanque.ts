import type {
  Establecimiento,
  FirmaPin,
  MomentoDia,
  Operador,
  RegistroDiario,
  TipoEvento,
} from "./types";
import { evaluarRegistro, type Alerta, type CatalogoRangos, type ContextoRango } from "./rangos-legales";

export const EVENTOS: { tipo: TipoEvento; titulo: string; detalle: string; noApto?: boolean }[] = [
  { tipo: "contaminacion", titulo: "Contaminación", detalle: "Heces, vómito o sangre. Queda «No apto»", noApto: true },
  { tipo: "accidente", titulo: "Accidente o rescate", detalle: "Ahogamiento, lesión u otro" },
  { tipo: "derrame", titulo: "Derrame de químicos", detalle: "Derrame o liberación. Queda «No apto»", noApto: true },
  { tipo: "averia", titulo: "Avería o mantenimiento", detalle: "Equipo o dispositivo de seguridad" },
  { tipo: "cierre_temporal", titulo: "Cierre temporal", detalle: "Con su reapertura" },
  { tipo: "vaciado", titulo: "Vaciado", detalle: "Al llenar se trata como reapertura" },
  { tipo: "retrolavado", titulo: "Retrolavado con desinfección", detalle: "O limpieza del prefiltro" },
  { tipo: "plaguicidas", titulo: "Plaguicidas", detalle: "En instalaciones anexas" },
  { tipo: "observacion", titulo: "Observación", detalle: "Texto libre para el libro" },
];

export const eventoInfo = (tipo: TipoEvento) => EVENTOS.find((e) => e.tipo === tipo)!;

export type PersonaFirma = Operador & { rol: FirmaPin["rol"] };

export function personasQueFirman(est: Establecimiento): PersonaFirma[] {
  return [
    ...est.operadores.map((o) => ({ ...o, rol: "Piscinero" as const })),
    ...est.salvavidas.map((s) => ({ ...s, rol: "Salvavidas" as const })),
  ];
}

export function firmaDe(p: PersonaFirma): FirmaPin {
  return { personaId: p.id, nombre: p.nombre, rol: p.rol, fecha: new Date().toISOString() };
}

export function horaDeMomento(r: RegistroDiario, m: MomentoDia): string {
  return m === "verificacion" ? r.horaVerificacion : r.horasFase[m];
}

/** Ultima medicion firmada del dia (la que manda sobre el estado del estanque). */
export function ultimaMedicion(r: RegistroDiario): MomentoDia | null {
  const medidos = (["inicio", "cierre", "verificacion"] as MomentoDia[]).filter(
    (m) => r.calidadQuimica.ph[m] !== null && (m === "verificacion" ? r.horaVerificacion : r.progreso[m]),
  );
  medidos.sort((a, b) => horaDeMomento(r, a).localeCompare(horaDeMomento(r, b)));
  return medidos.at(-1) ?? null;
}

function momentoDeAlerta(id: string): MomentoDia | null {
  const m = /-(inicio|cierre|verificacion)$/.exec(id);
  return m ? (m[1] as MomentoDia) : null;
}

export interface EstadoEstanque {
  apto: boolean;
  /** Alertas criticas que lo dejan "No apto" ahora. */
  criticos: Alerta[];
  /** Eventos que dejaron "No apto" y aun no tienen una nueva medicion despues. */
  eventos: RegistroDiario["eventos"];
  ultima: MomentoDia | null;
}

/**
 * Apto o no apto ahora. Una medicion cuenta solo si es la ultima del dia; lo que no es medicion
 * (observacion fisica, aforo, eventos de contaminacion o derrame) solo lo levanta una nueva medicion
 * de verificacion posterior, como pide el diseno: "Vuelve a Apto solo con una nueva medicion en rango".
 */
export function estadoEstanque(
  r: RegistroDiario,
  ctx: ContextoRango,
  catalogo?: CatalogoRangos,
): EstadoEstanque {
  const ultima = ultimaMedicion(r);
  const verificado = ultima === "verificacion";
  const criticos = evaluarRegistro(r, ctx, catalogo).filter((a) => {
    if (a.nivel !== "critico") return false;
    const m = momentoDeAlerta(a.id);
    return m ? m === ultima : !verificado;
  });
  const eventos = r.eventos.filter(
    (e) => eventoInfo(e.tipo).noApto && !(verificado && r.horaVerificacion > e.hora),
  );
  return { apto: criticos.length === 0 && eventos.length === 0, criticos, eventos, ultima };
}

/** "14:01" -> "2:01 p. m." */
export function horaLegible(hora: string): string {
  const [h, m] = hora.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return hora;
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "a. m." : "p. m."}`;
}

/** "2026-11-17" -> "Martes 17 de noviembre" */
export function fechaLarga(fecha: string): string {
  const [y, mo, d] = fecha.split("-").map(Number);
  const texto = new Date(y, mo - 1, d).toLocaleDateString("es-CO", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  return texto.charAt(0).toUpperCase() + texto.slice(1).replace(",", "");
}

export const numero = (n: number | null | undefined) => (n == null ? "—" : String(n).replace(".", ","));
