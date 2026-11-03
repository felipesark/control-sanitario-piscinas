import type { CategoriaInstalacion, MomentoDia, RegistroDiario, TipoEstructura } from "./types";
import {
  PERFIL_RES234,
  obtenerPackRangos,
  obtenerRangos as obtenerRangosDeCatalogo,
  type CatalogoRangos,
  type ContextoRango,
  type PackRangos,
  type RangoLegal,
} from "./rangos/motor";

export type { CatalogoRangos, ContextoRango, PackRangos, RangoLegal };
export { PERFIL_RES234, motorRangosListo, obtenerPackRangos, resumenEstadoCatalogo } from "./rangos/motor";
export { LIMITES_FISICOS } from "./rangos/perfil-res234";

export function obtenerRangos(
  tipoOCtx: TipoEstructura | ContextoRango = "IA",
  categoria: CategoriaInstalacion | null = null,
  catalogo: CatalogoRangos = PERFIL_RES234,
): Record<string, RangoLegal> {
  return obtenerRangosDeCatalogo(tipoOCtx, categoria, catalogo);
}

/** critico = factor critico (No apto); advertencia = rojo sin No apto; info = amarillo (fuera del ideal). */
export type NivelAlerta = "critico" | "advertencia" | "info";

export interface Alerta {
  id: string;
  nivel: NivelAlerta;
  campo: string;
  valor: number | string;
  mensaje: string;
  norma: string;
}

export type EstadoValor = "ok" | "ideal" | "fuera";

export function fueraDeRango(valor: number, rango: RangoLegal): boolean {
  if (rango.min !== undefined && valor < rango.min) return true;
  if (rango.max !== undefined && valor > rango.max) return true;
  return false;
}

/** Verde (ok), amarillo (dentro de norma pero fuera del ideal) o rojo (fuera). */
export function estadoValor(valor: number, rango: RangoLegal): EstadoValor {
  if (fueraDeRango(valor, rango)) return "fuera";
  if (rango.idealMin !== undefined && valor < rango.idealMin) return "ideal";
  if (rango.idealMax !== undefined && valor > rango.idealMax) return "ideal";
  return "ok";
}

const fmt = (n: number) => String(n).replace(".", ",");

export function textoRango(rango: RangoLegal): string {
  const partes: string[] = [];
  if (rango.min !== undefined && rango.max !== undefined) {
    partes.push(`${fmt(rango.min)} – ${fmt(rango.max)}`);
  } else if (rango.max !== undefined) {
    partes.push(`máximo ${fmt(rango.max)}`);
  } else if (rango.min !== undefined) {
    partes.push(`mínimo ${fmt(rango.min)}`);
  }
  if (rango.idealMin !== undefined && rango.idealMax !== undefined) {
    partes.push(`ideal ${fmt(rango.idealMin)} – ${fmt(rango.idealMax)}`);
  } else if (rango.idealMin !== undefined) {
    partes.push(`ideal desde ${fmt(rango.idealMin)}`);
  }
  return `${partes.join(" · ")} ${rango.unidad}`;
}

const MOMENTO_LABEL: Record<MomentoDia, string> = {
  inicio: "inicio",
  cierre: "cierre",
  verificacion: "verificacion",
};

export function evaluarRegistro(
  registro: RegistroDiario,
  ctx: ContextoRango = { tipoEstructura: "IA", categoria: null },
  catalogo: CatalogoRangos = PERFIL_RES234,
): Alerta[] {
  const alertas: Alerta[] = [];
  const pack = obtenerPackRangos(catalogo, ctx) ?? {};

  const revisar = (
    id: string,
    campo: string,
    valor: number | null,
    rango: RangoLegal | undefined,
    nivel: Exclude<NivelAlerta, "info">,
  ) => {
    if (valor === null || !rango) return;
    const estado = estadoValor(valor, rango);
    if (estado === "ok") return;
    alertas.push({
      id,
      nivel: estado === "fuera" ? nivel : "info",
      campo,
      valor,
      mensaje: `${campo}: ${fmt(valor)} ${rango.unidad} (${estado === "fuera" ? "rango" : "fuera del ideal"}: ${textoRango(rango)})`,
      norma: rango.norma,
    });
  };

  (["inicio", "cierre", "verificacion"] as MomentoDia[]).forEach((m) => {
    const q = registro.calidadQuimica;
    const l = MOMENTO_LABEL[m];
    revisar(`ph-${m}`, `pH (${l})`, q.ph[m], pack.ph, "critico");
    revisar(`cloro-${m}`, `Cloro libre (${l})`, q.cloroLibre[m], pack.cloroLibre, "critico");
    revisar(`combinado-${m}`, `Cloro combinado (${l})`, q.cloroCombinado[m], pack.cloroCombinado, "critico");
    revisar(`orp-${m}`, `ORP (${l})`, q.potencialOxidacion[m], pack.orp, "advertencia");
  });

  const q = registro.calidadQuimica;
  revisar("temperatura", "Temperatura del agua", q.temperatura, pack.temperaturaAgua, "advertencia");
  revisar("cianurico", "Acido cianurico", q.acidoCianurico, pack.acidoCianurico, "advertencia");
  revisar("alcalinidad", "Alcalinidad total", q.alcalinidadTotal, pack.alcalinidadTotal, "advertencia");
  revisar("dureza", "Dureza calcica", q.durezaCalcica, pack.durezaCalcica, "advertencia");
  revisar("langelier", "Indice de Langelier", registro.indices.indiceLangelier, pack.indiceLangelier, "advertencia");

  if (ctx.cubierta) {
    revisar("humedad", "Humedad relativa", registro.condiciones.humedadRelativa, pack.humedadRelativa, "advertencia");
    const aire = registro.condiciones.temperaturaAire;
    if (aire !== null && q.temperatura !== null) {
      const diferencia = aire - q.temperatura;
      if (diferencia < 1 || diferencia > 3) {
        alertas.push({
          id: "aire-agua",
          nivel: "advertencia",
          campo: "Temperatura del aire",
          valor: aire,
          mensaje: `El aire debe estar 1 a 3 °C por encima del agua (hoy: ${fmt(diferencia)} °C).`,
          norma: "Res. 929/2026 tabla 3",
        });
      }
    }
  }

  // Factores criticos del Modelo IVC (numeral 9); el olor no es factor critico.
  (
    [
      ["color", "Color", "critico"],
      ["materiaFlotante", "Materias flotantes", "critico"],
      ["transparencia", "Transparencia (fondo no visible)", "critico"],
      ["olor", "Olor", "advertencia"],
    ] as const
  ).forEach(([campo, label, nivel]) => {
    if (registro.calidadFisica[campo] === "no_aceptable") {
      alertas.push({
        id: `fisica-${campo}`,
        nivel,
        campo: label,
        valor: "No aceptable",
        mensaje: `Calidad fisica: ${label.toLowerCase()} no aceptable`,
        norma: "Modelo IVC Antioquia, numeral 9",
      });
    }
  });

  if (registro.otrosElementos?.revestimiento === "no_aceptable" && registro.fallas?.revestimiento === "hongos") {
    alertas.push({
      id: "hongos",
      nivel: "critico",
      campo: "Hongos en paredes o pisos",
      valor: "Revestimiento",
      mensaje: "Revestimiento no aceptable por hongos o biopelicula.",
      norma: "Modelo IVC Antioquia, numeral 9",
    });
  }

  const banistas = registro.condiciones.numeroBanistas;
  if (ctx.aforo && banistas !== null && banistas > ctx.aforo) {
    alertas.push({
      id: "aforo",
      nivel: "critico",
      campo: "Bañistas por encima del aforo",
      valor: banistas,
      mensaje: `${banistas} bañistas con aforo de ${ctx.aforo}.`,
      norma: "Modelo IVC Antioquia, numeral 9",
    });
  }

  if (registro.ajustes.accidenteContaminacion) {
    alertas.push({
      id: "contaminacion",
      nivel: "critico",
      campo: "Contaminacion fecal",
      valor: "Si",
      mensaje:
        "Se registro accidente por contaminacion. Aplicar protocolo de choque y vaciado segun norma.",
      norma: "Res. 234/2026 Art. 6 y 15",
    });
  }

  return alertas;
}
