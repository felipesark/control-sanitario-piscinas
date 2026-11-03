import type { CatalogoRangos, EntradaCatalogoRango } from "./types";

const FUENTE = "Res. 234/2026 Anexo I (confirmado por Sebastian, 21-oct-2026)";

type Fila = Omit<EntradaCatalogoRango, "fuente" | "estado" | "activo" | "categoria">;

const fila = (f: Fila): EntradaCatalogoRango => ({
  ...f,
  categoria: "todas",
  fuente: f.parametro === "humedadRelativa" ? "Res. 929/2026 tabla 3" : FUENTE,
  estado: "confirmado",
  activo: true,
});

/**
 * Perfil normativo definitivo ("Glu — Datos del operador", v2).
 * No se edita desde la app: cambiarlo es cambiar esta version.
 * Acido cianurico en cubiertas = 0 se aplica en el motor (ContextoRango.cubierta).
 */
export const PERFIL_RES234: CatalogoRangos = {
  version: "res234-2026-v2",
  norma: "Resolucion 234 de 2026",
  actualizadoEn: "2026-10-21T00:00:00.000Z",
  produccionHabilitada: true,
  entradas: [
    fila({ id: "ph", parametro: "ph", tipoEstructura: "ambos", min: 6.8, max: 7.3, unidad: "pH" }),
    fila({ id: "cloroLibre-IA", parametro: "cloroLibre", tipoEstructura: "IA", min: 2.0, max: 4.0, unidad: "mg/L" }),
    fila({ id: "cloroLibre-ES", parametro: "cloroLibre", tipoEstructura: "ES", min: 2.0, max: 5.0, unidad: "mg/L", notas: "Ideal 3,0" }),
    fila({ id: "cloroCombinado-IA", parametro: "cloroCombinado", tipoEstructura: "IA", max: 0.3, unidad: "mg/L" }),
    fila({ id: "cloroCombinado-ES", parametro: "cloroCombinado", tipoEstructura: "ES", max: 0.4, unidad: "mg/L" }),
    fila({ id: "orp", parametro: "orp", tipoEstructura: "ambos", max: 700, idealMin: 650, unidad: "mV" }),
    fila({ id: "temperaturaAgua", parametro: "temperaturaAgua", tipoEstructura: "ambos", max: 40, unidad: "°C" }),
    fila({ id: "acidoCianurico", parametro: "acidoCianurico", tipoEstructura: "ambos", max: 15, unidad: "mg/L" }),
    fila({ id: "alcalinidadTotal", parametro: "alcalinidadTotal", tipoEstructura: "ambos", min: 80, max: 200, unidad: "mg/L CaCO₃" }),
    fila({ id: "durezaCalcica", parametro: "durezaCalcica", tipoEstructura: "ambos", max: 700, idealMin: 200, idealMax: 400, unidad: "mg/L CaCO₃" }),
    fila({ id: "indiceLangelier", parametro: "indiceLangelier", tipoEstructura: "ambos", min: -0.5, max: 0.5, unidad: "ISL" }),
    fila({ id: "humedadRelativa", parametro: "humedadRelativa", tipoEstructura: "ambos", min: 50, max: 70, unidad: "%" }),
  ],
};

/** Limites fisicos: un valor fuera de aqui se rechaza al digitar. */
export const LIMITES_FISICOS: Record<string, { min: number; max: number }> = {
  ph: { min: 0, max: 14 },
  cloroLibre: { min: 0, max: 20 },
  cloroCombinado: { min: 0, max: 20 },
  cloroTotal: { min: 0, max: 20 },
  orp: { min: 0, max: 1200 },
  temperaturaAgua: { min: 0, max: 50 },
  temperaturaAire: { min: -5, max: 50 },
  humedadRelativa: { min: 0, max: 100 },
  co2: { min: 0, max: 5000 },
  acidoCianurico: { min: 0, max: 300 },
  alcalinidadTotal: { min: 0, max: 500 },
  durezaCalcica: { min: 0, max: 2000 },
  presion: { min: 0, max: 100 },
  horas: { min: 0, max: 24 },
};
