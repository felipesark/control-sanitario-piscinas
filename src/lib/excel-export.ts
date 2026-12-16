"use client";

import * as XLSX from "xlsx";
import type { AppData, RegistroDiario } from "./types";
import { LABORES_OPERACION, MANTENIMIENTO_REPARACIONES } from "./fields";
import { formatFechaLegible } from "./storage";
import { evaluarRegistro } from "./rangos-legales";
import { filtrarRegistrosPorRango } from "./export-range";

function val(v: unknown): string | number {
  if (v === null || v === undefined || v === "") return "";
  if (typeof v === "boolean") return v ? "Si" : "No";
  return v as string | number;
}

function buildResumenRows(data: AppData, registros: RegistroDiario[]) {
  return registros.map((r) => {
    const op = data.establecimiento.operadores.find((o) => o.id === r.operadorId);
    const sv = data.establecimiento.salvavidas.find((s) => s.id === r.salvavidasId);
    const tipo =
      data.instalaciones.find((i) => i.id === r.instalacionId)?.tipoEstructura ??
      data.configuracion.tipoEstructura ??
      "IA";
    const categoria =
      data.instalaciones.find((i) => i.id === r.instalacionId)?.categoria ??
      data.configuracion.categoria ??
      null;
    const alertas = evaluarRegistro(
      r,
      {
        tipoEstructura: tipo,
        categoria,
        cubierta: data.instalaciones.find((i) => i.id === r.instalacionId)?.presentacion === "cubierta",
      },
      data.rangosCatalogo,
    );
    const labores = Object.values(r.labores).filter(Boolean).length;

    return {
      Fecha: formatFechaLegible(r.fecha),
      "Fecha ISO": r.fecha,
      Operador: op?.nombre ?? "",
      Salvavidas: sv?.nombre ?? "",
      "Hora inicio": r.condiciones.horaInicio,
      "Hora final": r.condiciones.horaFinal,
      "Temp. aire (°C)": val(r.condiciones.temperaturaAire),
      Banistas: val(r.condiciones.numeroBanistas),
      "Horas filtracion": val(r.condiciones.horasFiltracion),
      Color: val(r.calidadFisica.color),
      "Materia flotante": val(r.calidadFisica.materiaFlotante),
      Olor: val(r.calidadFisica.olor),
      Transparencia: val(r.calidadFisica.transparencia),
      "Servicio": r.abiertoAlPublico === false ? "Sin servicio al publico" : "Con publico",
      "pH 1a medicion": val(r.calidadQuimica.ph.inicio),
      "pH 2a medicion": val(r.calidadQuimica.ph.cierre),
      "pH 3a medicion": val(r.calidadQuimica.ph.verificacion),
      "Cloro libre 1a": val(r.calidadQuimica.cloroLibre.inicio),
      "Cloro libre 2a": val(r.calidadQuimica.cloroLibre.cierre),
      "Cloro libre 3a": val(r.calidadQuimica.cloroLibre.verificacion),
      "Cloro total 1a": val(r.calidadQuimica.cloroTotal.inicio),
      "Cloro total 2a": val(r.calidadQuimica.cloroTotal.cierre),
      "Cloro combinado 1a": val(r.calidadQuimica.cloroCombinado.inicio),
      "Cloro combinado 2a": val(r.calidadQuimica.cloroCombinado.cierre),
      "Cloro combinado 3a": val(r.calidadQuimica.cloroCombinado.verificacion),
      "Turbidez (UNT)": val(r.calidadQuimica.turbidez),
      "Temp. agua (°C)": val(r.calidadQuimica.temperatura),
      "Indice Langelier": val(r.indices.indiceLangelier),
      "Indice riesgo": val(r.indices.indiceRiesgo),
      Labores: labores,
      Alertas: alertas.length,
      "Detalle alertas": alertas.map((a) => `${a.campo}: ${a.mensaje}`).join(" | "),
      Firmado: r.estadoDia === "cerrado" || r.firmaOperador ? "Si" : "No",
      "Firmas (PIN)": Object.entries(r.firmas ?? {})
        .filter(([, f]) => f)
        .map(([m, f]) => `${m}: ${f!.nombre}`)
        .join(" | "),
      Incidencias: r.incidencias,
      Observaciones: r.observaciones,
    };
  });
}

function buildLaboresRows(registros: RegistroDiario[]) {
  return registros.map((r) => {
    const row: Record<string, string | number> = {
      Fecha: formatFechaLegible(r.fecha),
      "Fecha ISO": r.fecha,
    };
    for (const labor of LABORES_OPERACION) {
      row[labor.label] = r.labores[labor.id] ? "X" : "";
    }
    return row;
  });
}

function buildMantenimientoRows(registros: RegistroDiario[]) {
  return registros.map((r) => {
    const row: Record<string, string | number> = {
      Fecha: formatFechaLegible(r.fecha),
      "Fecha ISO": r.fecha,
    };
    for (const item of MANTENIMIENTO_REPARACIONES) {
      row[item.label] = r.mantenimiento[item.id] ? "X" : "";
    }
    return row;
  });
}

export function exportarLibroRangoExcel(
  data: AppData,
  desde: string,
  hasta: string,
): boolean {
  const registros = filtrarRegistrosPorRango(data.registros, desde, hasta);
  if (registros.length === 0) return false;

  const cfg = data.configuracion;
  const wb = XLSX.utils.book_new();

  const info = [
    ["Libro de Control Sanitario de Piscinas"],
    ["Razon social", cfg.razonSocial],
    ["NIT", cfg.nit],
    ["Estanque", cfg.nombreEstanque],
    ["Municipio", cfg.municipio],
    ["Rango desde", desde],
    ["Rango hasta", hasta],
    ["Registros exportados", registros.length],
    ["Generado", new Date().toLocaleString("es-CO")],
  ];
  const wsInfo = XLSX.utils.aoa_to_sheet(info);
  wsInfo["!cols"] = [{ wch: 24 }, { wch: 40 }];
  XLSX.utils.book_append_sheet(wb, wsInfo, "Informacion");

  const resumen = buildResumenRows(data, registros);
  const wsResumen = XLSX.utils.json_to_sheet(resumen);
  wsResumen["!cols"] = Object.keys(resumen[0] ?? {}).map((key) => ({
    wch: Math.min(28, Math.max(12, key.length + 2)),
  }));
  XLSX.utils.book_append_sheet(wb, wsResumen, "Registros");

  const labores = buildLaboresRows(registros);
  const wsLabores = XLSX.utils.json_to_sheet(labores);
  XLSX.utils.book_append_sheet(wb, wsLabores, "Labores");

  const mantenimiento = buildMantenimientoRows(registros);
  const wsMant = XLSX.utils.json_to_sheet(mantenimiento);
  XLSX.utils.book_append_sheet(wb, wsMant, "Mantenimiento");

  XLSX.writeFile(wb, `control-sanitario-${desde}_${hasta}.xlsx`);
  return true;
}
