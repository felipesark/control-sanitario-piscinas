import type { Frecuencia } from "./types";

export interface CampoDefinicion {
  id: string;
  label: string;
  frecuencia: Frecuencia;
  unidad?: string;
  tipo: "numero" | "texto" | "aceptable" | "checkbox" | "momento" | "sino";
  grupo: string;
  nota?: string;
}

/**
 * Bitacora de labores (Anexo A). No condiciona el cumplimiento ni impide firmar.
 * Grupo "Diarias" y "Opcionales" salen en el cierre; "Semanales" en el primer registro del dia en que tocan.
 */
export const LABORES_OPERACION: CampoDefinicion[] = [
  { id: "limpiezaMaterialFlotante", label: "Limpieza de material flotante", frecuencia: "diaria", tipo: "checkbox", grupo: "Diarias" },
  { id: "limpiezaParedes", label: "Limpieza y desinfección de paredes y rompeolas", frecuencia: "diaria", tipo: "checkbox", grupo: "Diarias" },
  { id: "aspirado", label: "Aspirado del fondo", frecuencia: "diaria", tipo: "checkbox", grupo: "Diarias" },
  { id: "trampasCanastillas", label: "Trampas y canastillas", frecuencia: "diaria", tipo: "checkbox", grupo: "Diarias" },
  { id: "desinfeccionDesnatadores", label: "Desinfección de desnatadores", frecuencia: "diaria", tipo: "checkbox", grupo: "Opcionales" },
  { id: "duchas", label: "Duchas de preinmersión", frecuencia: "diaria", tipo: "checkbox", grupo: "Opcionales" },
  { id: "andenes", label: "Andenes perimetrales y alrededores", frecuencia: "diaria", tipo: "checkbox", grupo: "Opcionales" },
  { id: "instalacionesSanitarias", label: "Instalaciones sanitarias", frecuencia: "diaria", tipo: "checkbox", grupo: "Opcionales" },
  { id: "lavadoFiltro", label: "Lavado del filtro (retrolavado o lavado de cartucho)", frecuencia: "diaria", tipo: "checkbox", grupo: "Opcionales" },
  { id: "primerosAuxilios", label: "Local de primeros auxilios", frecuencia: "semanal", tipo: "checkbox", grupo: "Semanales" },
  { id: "productosQuimicos", label: "Local de productos químicos", frecuencia: "semanal", tipo: "checkbox", grupo: "Semanales" },
  { id: "localOperacion", label: "Cuarto de máquinas", frecuencia: "semanal", tipo: "checkbox", grupo: "Semanales" },
  { id: "atracciones", label: "Atracciones acuáticas", frecuencia: "semanal", tipo: "checkbox", grupo: "Semanales" },
  { id: "bronceadores", label: "Bronceadores o escoria en la línea de flotación", frecuencia: "semanal", tipo: "checkbox", grupo: "Semanales" },
  { id: "vestidores", label: "Vestidores y guardarropa", frecuencia: "semanal", tipo: "checkbox", grupo: "Semanales" },
  { id: "desnatadores", label: "Desnatadores", frecuencia: "semanal", tipo: "checkbox", grupo: "Semanales" },
  { id: "trampaCabello", label: "Trampa de cabellos", frecuencia: "semanal", tipo: "checkbox", grupo: "Semanales" },
];

/** Revisiones fijas; las de cada equipo salen de su configuracion (ver revisionesDelEstanque). */
export const MANTENIMIENTO_REPARACIONES: CampoDefinicion[] = [
  { id: "valvulas", label: "Revisión de válvulas", frecuencia: "mensual", tipo: "checkbox", grupo: "Mantenimiento" },
];

/** Anexo A, seccion 6. Revision diaria; solo salen los instalados en el estanque. */
export const DISPOSITIVOS_SEGURIDAD: CampoDefinicion[] = [
  { id: "cerramiento", label: "Cerramiento (puertas, chapas, bisagras y postes)", frecuencia: "diaria", tipo: "aceptable", grupo: "Seguridad" },
  { id: "alarmaPerimetral", label: "Alarma perimetral", frecuencia: "diaria", tipo: "aceptable", grupo: "Seguridad" },
  { id: "alarmaInmersion", label: "Alarma de inmersión", frecuencia: "diaria", tipo: "aceptable", grupo: "Seguridad" },
  { id: "liberacionVacio", label: "Sistema de liberación de vacío", frecuencia: "diaria", tipo: "aceptable", grupo: "Seguridad" },
  { id: "botonEmergencia", label: "Botón de parada de emergencia", frecuencia: "diaria", tipo: "aceptable", grupo: "Seguridad" },
  { id: "rejillas", label: "Rejilla antiatrapamiento", frecuencia: "diaria", tipo: "aceptable", grupo: "Seguridad" },
  { id: "tapones", label: "Tapones de seguridad en las succiones de pared", frecuencia: "diaria", tipo: "aceptable", grupo: "Seguridad" },
];

/** Anexo A, seccion 7. El lavapies solo si el estanque lo tiene. */
export const OTROS_ELEMENTOS: CampoDefinicion[] = [
  { id: "lavapies", label: "Lavapiés, con agua limpia y desinfectada", frecuencia: "diaria", tipo: "aceptable", grupo: "Otros" },
  { id: "duchaPreinmersion", label: "Ducha de preinmersión", frecuencia: "diaria", tipo: "aceptable", grupo: "Otros" },
  { id: "anden", label: "Andén perimetral", frecuencia: "diaria", tipo: "aceptable", grupo: "Otros" },
  { id: "revestimiento", label: "Revestimiento del estanque (baldosín o membrana)", frecuencia: "diaria", tipo: "aceptable", grupo: "Otros" },
  { id: "peldanos", label: "Peldaños de escaleras y pasamanos", frecuencia: "diaria", tipo: "aceptable", grupo: "Otros" },
  { id: "tapasDesnatadores", label: "Tapas de desnatadores", frecuencia: "diaria", tipo: "aceptable", grupo: "Otros" },
  { id: "rejillasDesnatadores", label: "Rejillas de desnatadores", frecuencia: "diaria", tipo: "aceptable", grupo: "Otros" },
];

export const MOTIVO_FALLA_LABEL = {
  danado: "Dañado",
  sucio: "Sucio",
  no_funciona: "No funciona",
  hongos: "Hongos o biopelícula",
  otro: "Otro",
} as const;

/**
 * Datos semanales del primer registro del dia en que tocan.
 * Los ids de calidadQuimica se leen de ahi; presion/caudal/clorador de condiciones.
 */
export const PARAMETROS_PERIODICOS: CampoDefinicion[] = [
  { id: "presionTrabajo", label: "Presión del manómetro (psi)", frecuencia: "semanal", tipo: "numero", grupo: "Equipos", unidad: "psi", nota: "Diaria opcional" },
  { id: "caudalFlujometro", label: "Caudal del flujómetro (L/min)", frecuencia: "semanal", tipo: "numero", grupo: "Equipos", unidad: "L/min" },
  { id: "cloradorFuncionando", label: "Clorador funcionando", frecuencia: "semanal", tipo: "sino", grupo: "Equipos" },
  { id: "temperatura", label: "Temperatura del agua (°C)", frecuencia: "semanal", tipo: "numero", grupo: "Quimica", unidad: "°C" },
  { id: "acidoCianurico", label: "Ácido cianúrico (mg/L)", frecuencia: "semanal", tipo: "numero", grupo: "Quimica", unidad: "mg/L" },
  { id: "alcalinidadTotal", label: "Alcalinidad total (mg/L CaCO₃)", frecuencia: "semanal", tipo: "numero", grupo: "Quimica", unidad: "mg/L" },
  { id: "durezaCalcica", label: "Dureza cálcica (mg/L CaCO₃)", frecuencia: "semanal", tipo: "numero", grupo: "Quimica", unidad: "mg/L" },
];

export const FRECUENCIA_LABEL: Record<Frecuencia, string> = {
  diaria: "Diaria",
  semanal: "Semanal",
  mensual: "Mensual",
  trimestral: "Trimestral",
  anual: "Anual",
  eventual: "Eventual",
};

export const MOMENTO_LABEL = {
  inicio: "Inicio",
  cierre: "Cierre",
  verificacion: "Verificacion",
} as const;

export const FASE_LABEL: Record<
  import("./types").FaseOperacion,
  { titulo: string; subtitulo: string }
> = {
  inicio: {
    titulo: "1. Inicio del dia",
    subtitulo: "Antes de abrir",
  },
  cierre: {
    titulo: "2. Cierre",
    subtitulo: "Dentro de la franja de maxima ocupacion",
  },
};

export const FRECUENCIA_DIAS: Record<Exclude<Frecuencia, "eventual">, number> = {
  diaria: 1,
  semanal: 7,
  mensual: 30,
  trimestral: 90,
  anual: 365,
};
