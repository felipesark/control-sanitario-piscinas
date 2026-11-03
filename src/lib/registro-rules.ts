import type { CampoDefinicion } from "./fields";
import { FRECUENCIA_DIAS, PARAMETROS_PERIODICOS } from "./fields";
import { fueraDeRango, type RangoLegal } from "./rangos-legales";
import { aplicaCianurico, dentroDeFranja, diaConPublico } from "./operacion";
import type { FaseOperacion, Frecuencia, Instalacion, RegistroDiario } from "./types";

export interface ErrorValidacion {
  id: string;
  mensaje: string;
}

export const ORDEN_FASES: FaseOperacion[] = ["inicio", "cierre"];

function parseFecha(fecha: string): Date {
  const [y, m, d] = fecha.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

function diasEntre(desde: string, hasta: string): number {
  return Math.floor((parseFecha(hasta).getTime() - parseFecha(desde).getTime()) / 86_400_000);
}

/** Intervalo en dias; null = eventual (no se muestra por cadencia). */
export function intervaloFrecuencia(frecuencia: Frecuencia): number | null {
  if (frecuencia === "eventual") return null;
  return FRECUENCIA_DIAS[frecuencia];
}

/**
 * Visible si es diaria, si nunca se registro, o si ya paso el intervalo
 * desde la ultima vez que se registro (no un dia fijo).
 */
export function esCampoVisible(frecuencia: Frecuencia, fechaActual: string, ultimaFecha: string | null): boolean {
  if (frecuencia === "diaria") return true;
  if (frecuencia === "eventual") return false;
  if (!ultimaFecha) return true;
  const intervalo = intervaloFrecuencia(frecuencia);
  if (intervalo === null) return false;
  return diasEntre(ultimaFecha, fechaActual) >= intervalo;
}

/** Valor de un dato periodico: presion, caudal y clorador viven en condiciones; el resto en calidadQuimica. */
export function valorPeriodico(r: RegistroDiario, id: string): number | boolean | null {
  if (id === "presionTrabajo" || id === "caudalFlujometro" || id === "cloradorFuncionando") {
    return r.condiciones[id] ?? null;
  }
  const v = r.calidadQuimica[id as keyof RegistroDiario["calidadQuimica"]];
  return typeof v === "number" ? v : null;
}

function anteriores(registros: RegistroDiario[], fechaActual: string) {
  return registros.filter((r) => r.fecha < fechaActual).sort((a, b) => b.fecha.localeCompare(a.fecha));
}

export function ultimaFechaParametro(registros: RegistroDiario[], id: string, fechaActual: string): string | null {
  return anteriores(registros, fechaActual).find((r) => valorPeriodico(r, id) !== null)?.fecha ?? null;
}

/** Ultimo valor numerico registrado hasta la fecha (incluida). Para Langelier con datos de la semana. */
export function ultimoValorPeriodico(registros: RegistroDiario[], id: string, fechaActual: string): number | null {
  const hasta = registros
    .filter((r) => r.fecha <= fechaActual)
    .sort((a, b) => b.fecha.localeCompare(a.fecha));
  for (const r of hasta) {
    const v = valorPeriodico(r, id);
    if (typeof v === "number") return v;
  }
  return null;
}

export function ultimaFechaCheckbox(
  registros: RegistroDiario[],
  grupo: "labores" | "mantenimiento",
  campoId: string,
  fechaActual: string,
): string | null {
  return anteriores(registros, fechaActual).find((r) => r[grupo][campoId])?.fecha ?? null;
}

export function filtrarCamposPorVencimiento(
  campos: CampoDefinicion[],
  fechaActual: string,
  registros: RegistroDiario[],
  tipo: "parametro" | "labores" | "mantenimiento",
): CampoDefinicion[] {
  return campos.filter((campo) => {
    if (campo.frecuencia === "diaria") return true;
    if (campo.frecuencia === "eventual") return false;
    const ultima =
      tipo === "parametro"
        ? ultimaFechaParametro(registros, campo.id, fechaActual)
        : ultimaFechaCheckbox(registros, tipo, campo.id, fechaActual);
    return esCampoVisible(campo.frecuencia, fechaActual, ultima);
  });
}

/**
 * Datos semanales que tocan hoy. En cubiertas la temperatura del agua es diaria (va con las mediciones);
 * el acido cianurico solo aplica con cloro en pastillas o estanque cubierto.
 */
export function parametrosPeriodicosVisibles(
  fechaActual: string,
  registros: RegistroDiario[],
  inst?: Instalacion,
): CampoDefinicion[] {
  const aplicables = PARAMETROS_PERIODICOS.filter((c) => {
    if (!inst) return true;
    if (c.id === "temperatura") return inst.presentacion !== "cubierta";
    if (c.id === "acidoCianurico") return aplicaCianurico(inst);
    return true;
  });
  return filtrarCamposPorVencimiento(aplicables, fechaActual, registros, "parametro");
}

/** Guia de ajuste: que tipo de producto toca (las dosis siguen pendientes en el documento). */
export function sugerenciaAjuste(
  parametro: string,
  valor: number | null,
  rango: RangoLegal | undefined,
  inst: Instalacion,
): string | null {
  if (valor === null || !rango || !fueraDeRango(valor, rango)) return null;
  const bajo = rango.min !== undefined && valor < rango.min;
  switch (parametro) {
    case "cloroLibre":
      if (!bajo) return "Cloro alto: neutralizador, o esperar sin dosificar.";
      return inst.operacion.desinfectante === "cloracion_salina"
        ? "Cloro bajo: subir la produccion del clorador."
        : "Cloro bajo: dosificar cloro.";
    case "ph":
      return bajo ? "pH bajo: elevador de pH." : "pH alto: acido (reductor de pH).";
    case "acidoCianurico":
      return "Cianurico alto: reponer agua.";
    case "alcalinidadTotal":
      return bajo ? "Alcalinidad baja: elevador de alcalinidad." : "Alcalinidad alta: reductor de alcalinidad.";
    case "durezaCalcica":
      return bajo ? "Dureza baja: elevador de calcio." : "Dureza alta: reponer agua.";
    default:
      return null;
  }
}

/** Ultimo registro que firma el dia: el cierre si abrio al publico, el inicio si no. */
export function faseFinal(registro: RegistroDiario, inst: Instalacion): FaseOperacion {
  return diaConPublico(inst, registro) ? "cierre" : "inicio";
}

export function faseDesbloqueada(registro: RegistroDiario, fase: FaseOperacion, inst: Instalacion): boolean {
  if (fase === "inicio") return true;
  return registro.progreso.inicio && diaConPublico(inst, registro);
}

export function siguienteFaseDisponible(registro: RegistroDiario, inst: Instalacion): FaseOperacion {
  return registro.progreso.inicio && diaConPublico(inst, registro) ? "cierre" : "inicio";
}

function falta(cond: boolean, id: string, mensaje: string, errores: ErrorValidacion[]) {
  if (cond) errores.push({ id, mensaje });
}

function medicion(registro: RegistroDiario, slot: "inicio" | "cierre", errores: ErrorValidacion[]) {
  const q = registro.calidadQuimica;
  falta(q.ph[slot] === null, `ph-${slot}`, `Falta pH (${slot}).`, errores);
  falta(q.cloroLibre[slot] === null, `cloroLibre-${slot}`, `Falta cloro residual libre (${slot}).`, errores);
  falta(q.cloroTotal[slot] === null, `cloroTotal-${slot}`, `Falta cloro total (${slot}).`, errores);
  const libre = q.cloroLibre[slot];
  const total = q.cloroTotal[slot];
  falta(
    libre !== null && total !== null && total < libre,
    `cloroTotal-${slot}`,
    `El cloro total no puede ser menor que el libre (${slot}).`,
    errores,
  );
}

function revisionItems(
  valores: Record<string, string | null>,
  registro: RegistroDiario,
  prefijo: string,
  errores: ErrorValidacion[],
) {
  for (const [id, valor] of Object.entries(valores)) {
    falta(!valor, `${prefijo}-${id}`, `Complete la revision: ${id}.`, errores);
    falta(valor === "no_aceptable" && !registro.fallas[id], `${prefijo}-${id}`, `Indique que pasa con: ${id}.`, errores);
  }
}

export function validarFase(
  registro: RegistroDiario,
  fase: FaseOperacion,
  historial: RegistroDiario[],
  inst: Instalacion,
): ErrorValidacion[] {
  const errores: ErrorValidacion[] = [];
  const cubierta = inst.presentacion === "cubierta";

  if (fase === "inicio") {
    falta(!registro.operadorId && !registro.salvavidasId, "responsable", "Indique quien registra (piscinero o salvavidas).", errores);
    (["color", "olor", "materiaFlotante", "transparencia"] as const).forEach((c) =>
      falta(!registro.calidadFisica[c], `fisica-${c}`, `Falta la observacion fisica: ${c}.`, errores),
    );
    medicion(registro, "inicio", errores);
    falta(registro.calidadQuimica.potencialOxidacion.inicio === null, "orp-inicio", "Falta ORP.", errores);
    if (cubierta) {
      falta(registro.calidadQuimica.temperatura === null, "temperatura", "Falta temperatura del agua.", errores);
      falta(registro.condiciones.temperaturaAire === null, "temperaturaAire", "Falta temperatura del aire.", errores);
      falta(registro.condiciones.humedadRelativa === null, "humedadRelativa", "Falta humedad relativa.", errores);
      falta(registro.condiciones.co2 === null, "co2", "Falta CO₂.", errores);
    }
    for (const campo of parametrosPeriodicosVisibles(registro.fecha, historial, inst)) {
      falta(valorPeriodico(registro, campo.id) === null, `param-${campo.id}`, `Hoy toca registrar: ${campo.label}.`, errores);
    }
    falta(
      !registro.noAplicoProductos && !registro.productosAplicados.some((p) => p.fase === "inicio"),
      "productos",
      "Registre los productos aplicados o marque \"No apliqué productos\".",
      errores,
    );
    revisionItems(registro.dispositivosSeguridad, registro, "seg", errores);
    revisionItems(registro.otrosElementos, registro, "otro", errores);
  }

  if (fase === "cierre") {
    falta(!registro.progreso.inicio, "orden", "No se firma el cierre sin el inicio del mismo dia.", errores);
    falta(!diaConPublico(inst, registro), "orden", "Hoy no abre al publico: el dia solo lleva inicio.", errores);
    medicion(registro, "cierre", errores);
    falta(registro.condiciones.numeroBanistas === null, "banistas", "Falta el numero de bañistas.", errores);
    falta(registro.reposicion.hubo === null, "reposicion", "Indique si se repuso agua hoy.", errores);
    falta(registro.reposicion.hubo === true && registro.reposicion.valor === null, "reposicion", "Falta el dato de agua de reposicion.", errores);
    for (const eq of inst.operacion.equipos.filter((e) => e.registraHoras)) {
      falta(
        registro.horasEquipos[eq.id] === null || registro.horasEquipos[eq.id] === undefined,
        `horas-${eq.id}`,
        `Faltan las horas de operacion: ${eq.nombre}.`,
        errores,
      );
    }
    const hora = registro.condiciones.horaFinal;
    falta(
      Boolean(hora) && !dentroDeFranja(inst, registro.fecha, hora) && !registro.motivoFueraFranja.trim(),
      "motivoFueraFranja",
      "El cierre esta fuera de la franja de maxima ocupacion: escriba el motivo.",
      errores,
    );
  }

  if (fase === faseFinal(registro, inst)) {
    falta(!registro.firmaOperador, "firma", "Falta la firma de quien registra.", errores);
  }

  return errores;
}
