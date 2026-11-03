import { DISPOSITIVOS_SEGURIDAD, type CampoDefinicion } from "./fields";
import type {
  Equipo,
  RegistroDiario,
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
    // Lunes cerrado al publico: dia de mantenimiento y puesta a punto del agua.
    diasAbiertos: [true, false, true, true, true, true, true],
    horaApertura: "",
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

export const DIAS_SEMANA = ["Domingo", "Lunes", "Martes", "Miercoles", "Jueves", "Viernes", "Sabado"];

/** 0 = domingo ... 6 = sabado, para una fecha YYYY-MM-DD local. */
export function diaSemana(fecha: string): number {
  const [y, m, d] = fecha.split("-").map(Number);
  return new Date(y, m - 1, d).getDay();
}

/** Dia con publico: el boton "Hoy no abrimos / Hoy si abrimos" manda sobre el horario. */
export function diaConPublico(inst: Instalacion, registro: Pick<RegistroDiario, "fecha" | "abiertoAlPublico">): boolean {
  return registro.abiertoAlPublico ?? inst.operacion.diasAbiertos[diaSemana(registro.fecha)] ?? true;
}

/** shortcut: los festivos no se detectan; usan la franja de lunes a viernes salvo que caigan en fin de semana. */
export function franjaDelDia(inst: Instalacion, fecha: string) {
  const d = diaSemana(fecha);
  return d === 0 || d === 6 ? inst.operacion.franjaFinDeSemana : inst.operacion.franjaSemana;
}

export function dentroDeFranja(inst: Instalacion, fecha: string, hora: string): boolean {
  const { inicio, fin } = franjaDelDia(inst, fecha);
  if (!inicio || !fin) return true;
  return hora >= inicio && hora <= fin;
}

export function aplicaCianurico(inst: Instalacion): boolean {
  return inst.operacion.desinfectante === "cloro_pastillas" || inst.presentacion === "cubierta";
}

/** Revisiones de equipos configurados (mas valvulas), con la frecuencia elegida en cada equipo. */
export function revisionesDelEstanque(inst: Instalacion, fijas: CampoDefinicion[]): CampoDefinicion[] {
  const deEquipos: CampoDefinicion[] = inst.operacion.equipos
    .filter((e) => e.revision !== "ninguna")
    .map((e) => ({
      id: `equipo-${e.id}`,
      label: `Revision: ${e.nombre || TIPO_EQUIPO_LABEL[e.tipo]}`,
      frecuencia: e.revision as Exclude<RevisionEquipo, "ninguna">,
      tipo: "checkbox",
      grupo: "Mantenimiento",
    }));
  return [...deEquipos, ...fijas];
}

/**
 * Factores de Langelier por umbral (se usa el mayor umbral <= valor).
 * shortcut: tablas estandar de piscinas; reemplazar por las de la Res. 234 cuando se transcriban.
 */
const FACTOR_TEMPERATURA: [number, number][] = [[0, 0], [3, 0.1], [8, 0.2], [12, 0.3], [16, 0.4], [19, 0.5], [24, 0.6], [29, 0.7], [34, 0.8], [41, 0.9]];
const FACTOR_DUREZA: [number, number][] = [[5, 0.3], [25, 1.0], [50, 1.3], [75, 1.5], [100, 1.6], [150, 1.8], [200, 1.9], [300, 2.1], [400, 2.2], [800, 2.5], [1000, 2.6]];
const FACTOR_ALCALINIDAD: [number, number][] = [[5, 0.7], [25, 1.4], [50, 1.7], [75, 1.9], [100, 2.0], [150, 2.2], [200, 2.3], [300, 2.5], [400, 2.6], [800, 2.9], [1000, 3.0]];

function factor(tabla: [number, number][], valor: number): number {
  let f = tabla[0][1];
  for (const [umbral, v] of tabla) if (valor >= umbral) f = v;
  return f;
}

/** ISL = pH + CT + CD + CA − 12,1 */
export function indiceLangelier(
  ph: number | null,
  temperatura: number | null,
  dureza: number | null,
  alcalinidad: number | null,
): number | null {
  if (ph === null || temperatura === null || dureza === null || alcalinidad === null) return null;
  const isl =
    ph + factor(FACTOR_TEMPERATURA, temperatura) + factor(FACTOR_DUREZA, dureza) + factor(FACTOR_ALCALINIDAD, alcalinidad) - 12.1;
  return Math.round(isl * 100) / 100;
}

/**
 * Pasa el dato de reposicion a m³ segun el metodo configurado.
 * shortcut: "minutos" no se convierte (falta el caudal de llenado en la configuracion).
 */
export function reposicionAM3(
  inst: Instalacion,
  valor: number | null,
  lecturaAnterior: number | null,
): number | null {
  if (valor === null) return null;
  switch (inst.operacion.metodoReposicion) {
    case "m3":
      return valor;
    case "centimetros":
      return inst.areaSuperficial ? Math.round(inst.areaSuperficial * (valor / 100) * 100) / 100 : null;
    case "medidor":
      return lecturaAnterior !== null && valor >= lecturaAnterior ? Math.round((valor - lecturaAnterior) * 100) / 100 : null;
    default:
      return null;
  }
}

/** Volumen recirculado (m³) = caudal (L/min) × horas de la motobomba × 60 / 1000. */
export function volumenRecirculado(inst: Instalacion, horasEquipos: Record<string, number | null>): number | null {
  const bomba = inst.operacion.equipos.find((e) => e.tipo === "motobomba" && e.registraHoras);
  const horas = bomba ? horasEquipos[bomba.id] : null;
  if (!inst.operacion.caudalLmin || horas === null || horas === undefined) return null;
  return Math.round(((inst.operacion.caudalLmin * horas * 60) / 1000) * 10) / 10;
}
