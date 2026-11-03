import { DISPOSITIVOS_SEGURIDAD } from "./fields";
import type {
  Equipo,
  FuncionProducto,
  Instalacion,
  OperacionEstanque,
  RevisionEquipo,
  TipoEquipo,
} from "./types";

export const DESINFECTANTE_LABEL = {
  cloro_liquido: "Cloro liquido",
  cloro_pastillas: "Cloro en pastillas",
  cloracion_salina: "Cloracion salina",
} as const;

export const FILTRO_LABEL = { arena_vidrio: "Arena o vidrio", cartucho: "Cartucho" } as const;

export const REPOSICION_LABEL = {
  medidor: "Medidor (lectura)",
  minutos: "Minutos de llenado",
  centimetros: "Centimetros de nivel",
  m3: "m³ directo",
} as const;

export const FUNCION_PRODUCTO_LABEL: Record<FuncionProducto, string> = {
  desinfectante: "Desinfectante",
  elevador_ph: "Elevador de pH",
  reductor_ph: "Reductor de pH (acido)",
  neutralizador: "Neutralizador de cloro",
  elevador_alcalinidad: "Elevador de alcalinidad",
  reductor_alcalinidad: "Reductor de alcalinidad",
  elevador_calcio: "Elevador de calcio",
  otro: "Otro",
};

export const TIPO_EQUIPO_LABEL: Record<TipoEquipo, string> = {
  motobomba: "Motobomba",
  clorador: "Clorador o generador de cloro salino",
  dosificador: "Dosificador",
  filtro: "Filtro",
  flujometro: "Flujometro",
  manometro: "Manometro",
  calentador: "Calentador",
  otro: "Otro",
};

/** Revision sugerida por tipo (se puede cambiar). */
export const REVISION_SUGERIDA: Record<TipoEquipo, RevisionEquipo> = {
  motobomba: "mensual",
  clorador: "mensual",
  dosificador: "mensual",
  filtro: "trimestral",
  flujometro: "ninguna",
  manometro: "ninguna",
  calentador: "mensual",
  otro: "ninguna",
};

export function nuevoEquipo(tipo: TipoEquipo, nombre = TIPO_EQUIPO_LABEL[tipo]): Equipo {
  return {
    id: crypto.randomUUID(),
    tipo,
    nombre,
    marcaModelo: "",
    potencia: null,
    potenciaUnidad: "HP",
    registraHoras: tipo === "motobomba" || tipo === "clorador",
    revision: REVISION_SUGERIDA[tipo],
  };
}

export function defaultOperacion(): OperacionEstanque {
  return {
    desinfectante: null,
    tipoFiltro: null,
    presionNormalPsi: null,
    caudalLmin: null,
    profundidadMin: null,
    profundidadMedia: null,
    profundidadMax: null,
    franjaSemana: { inicio: "", fin: "" },
    franjaFinDeSemana: { inicio: "", fin: "" },
    metodoReposicion: null,
    productos: [],
    dispositivosInstalados: DISPOSITIVOS_SEGURIDAD.map((d) => d.id),
    tieneLavapies: true,
    tieneAtracciones: false,
    equipos: [
      nuevoEquipo("motobomba", "Motobomba principal"),
      nuevoEquipo("clorador"),
      nuevoEquipo("filtro"),
      nuevoEquipo("manometro"),
      nuevoEquipo("flujometro"),
    ],
  };
}

/** Rellena campos que no existian en datos guardados antes de la etapa 2. */
export function normalizarOperacion(op: Partial<OperacionEstanque> | undefined): OperacionEstanque {
  return { ...defaultOperacion(), ...(op ?? {}) };
}

/**
 * Aforo Antioquia: 1 banista por 2,2 m² (<1 m), 2,7 m² (1–1,5 m) o 4,0 m² (>1,5 m).
 * shortcut: usa la profundidad media para elegir el factor; si Sebastian define areas por tramo, calcular por tramo.
 */
export function calcularAforo(area: number | null, profundidadMedia: number | null): number | null {
  if (!area || area <= 0 || profundidadMedia === null || profundidadMedia <= 0) return null;
  const m2PorBanista = profundidadMedia < 1 ? 2.2 : profundidadMedia <= 1.5 ? 2.7 : 4.0;
  return Math.floor(area / m2PorBanista);
}

/** Periodo de recirculacion en horas = volumen / caudal. */
export function periodoRecirculacionHoras(volumenM3: number | null, caudalLmin: number | null): number | null {
  if (!volumenM3 || !caudalLmin || caudalLmin <= 0) return null;
  return (volumenM3 * 1000) / caudalLmin / 60;
}

/** Limite de periodo: 6 h piscinas, 0,5 h spas (estructura similar). Infantiles (1 h) aun no es una clase. */
export function limitePeriodoHoras(tipo: Instalacion["tipoEstructura"]): number {
  return tipo === "ES" ? 0.5 : 6;
}

/** Datos sin los cuales el estanque no se activa. */
export function faltantesActivacion(
  inst: Pick<Instalacion, "volumen" | "areaSuperficial" | "operacion">,
): string[] {
  const op = inst.operacion;
  const faltan: string[] = [];
  const req = (cond: unknown, label: string) => {
    if (cond === null || cond === undefined || cond === "" || cond === false) faltan.push(label);
  };
  req(op.desinfectante, "Desinfectante");
  req(op.tipoFiltro, "Tipo de filtro");
  req(op.presionNormalPsi, "Presion normal de trabajo del filtro");
  req(inst.volumen, "Volumen");
  req(op.caudalLmin, "Caudal de recirculacion");
  req(inst.areaSuperficial, "Area superficial");
  req(op.profundidadMin, "Profundidad minima");
  req(op.profundidadMedia, "Profundidad media");
  req(op.profundidadMax, "Profundidad maxima");
  req(op.franjaSemana.inicio && op.franjaSemana.fin, "Franja de maxima ocupacion (lunes a viernes)");
  req(op.franjaFinDeSemana.inicio && op.franjaFinDeSemana.fin, "Franja de maxima ocupacion (fines de semana y festivos)");
  req(op.metodoReposicion, "Metodo de agua de reposicion");
  req(op.productos.some((p) => p.funcion === "desinfectante" && p.nombre.trim()), "Producto desinfectante en la lista de quimicos");
  return faltan;
}
