"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type {
  FaseOperacion,
  FuncionProducto,
  Instalacion,
  MomentoDia,
  MotivoFalla,
  RegistroDiario,
  ValorAceptable,
} from "@/lib/types";
import {
  DISPOSITIVOS_SEGURIDAD,
  LABORES_OPERACION,
  MANTENIMIENTO_REPARACIONES,
  MOTIVO_FALLA_LABEL,
  OTROS_ELEMENTOS,
  type CampoDefinicion,
} from "@/lib/fields";
import { horaActual } from "@/lib/defaults";
import {
  abrirCorreccion,
  formatFechaHoy,
  getBanistasZona,
  getOrCreateRegistro,
  listRegistros,
  saveRegistro,
  setBanistasZona,
} from "@/lib/storage";
import {
  estadoValor,
  evaluarRegistro,
  LIMITES_FISICOS,
  obtenerRangos,
  type CatalogoRangos,
  type RangoLegal,
} from "@/lib/rangos-legales";
import {
  faseDesbloqueada,
  faseFinal,
  filtrarCamposPorVencimiento,
  parametrosPeriodicosVisibles,
  siguienteFaseDisponible,
  sugerenciaAjuste,
  ultimoValorPeriodico,
  validarFase,
  type ErrorValidacion,
} from "@/lib/registro-rules";
import {
  dentroDeFranja,
  diaConPublico,
  faltantesActivacion,
  franjaDelDia,
  indiceLangelier,
  REPOSICION_LABEL,
  reposicionAM3,
  revisionesDelEstanque,
  volumenRecirculado,
} from "@/lib/operacion";
import { estadoEstanque, firmaDe, horaLegible, numero, type PersonaFirma } from "@/lib/estado-estanque";
import { identificarPorPin } from "@/lib/pin";
import {
  Aviso,
  BotonPrincipal,
  BotonSecundario,
  CajaNumero,
  Check,
  MedidasConTeclado,
  Opcion,
  PantallaPaso,
  PinPad,
  Pregunta,
  Tarjeta,
  type CampoMedida,
} from "@/components/flujo";

export type Flujo = FaseOperacion | "verificacion";

interface RegistroFormProps {
  fecha: string;
  instalacion: Instalacion;
  catalogoRangos: CatalogoRangos;
  personas: PersonaFirma[];
  /** Lo que se pidio desde Hoy; "verificacion" es la "Nueva medicion". */
  flujoPedido?: Flujo;
  onSalir: () => void;
}

type Vista = "paso" | "alerta" | "productos" | "falla-seg" | "falla-otro";
type PasoId = "agua" | "medida" | "revision" | "dia" | "firma";
type Quimico = "ph" | "cloroLibre" | "cloroTotal" | "potencialOxidacion";

const PASOS: Record<Flujo, { id: PasoId; titulo: string }[]> = {
  inicio: [
    { id: "agua", titulo: "Mira el agua" },
    { id: "medida", titulo: "Mide el agua" },
    { id: "revision", titulo: "Productos y revisión" },
    { id: "firma", titulo: "Firma" },
  ],
  cierre: [
    { id: "medida", titulo: "Segunda medición" },
    { id: "dia", titulo: "El día" },
    { id: "firma", titulo: "Firma" },
  ],
  verificacion: [
    { id: "medida", titulo: "Nueva medición" },
    { id: "firma", titulo: "Firma" },
  ],
};

const ETIQUETA: Record<Flujo, string> = { inicio: "Inicio", cierre: "Cierre", verificacion: "Nueva medición" };

/** "Cerramiento (puertas, chapas...)" -> ["Cerramiento", "Puertas, chapas..."] */
function partes(label: string): [string, string | undefined] {
  const m = /^(.*?)\s*[(,]\s*(.*?)\)?$/.exec(label);
  if (!m) return [label, undefined];
  return [m[1], m[2].charAt(0).toUpperCase() + m[2].slice(1)];
}

function rangoCorto(r: RangoLegal | undefined): string | undefined {
  if (!r) return undefined;
  const u = r.unidad && !/^(unidades|upH|pH)$/i.test(r.unidad) ? ` ${r.unidad}` : "";
  if (r.min !== undefined && r.max !== undefined) return `Rango ${numero(r.min)} a ${numero(r.max)}${u}`;
  if (r.max !== undefined) return `Máximo ${numero(r.max)}${u}`;
  if (r.min !== undefined) return `Mínimo ${numero(r.min)}${u}`;
  return undefined;
}

const PARAM_DE_ALERTA: Record<string, { param: "ph" | "cloroLibre" | "cloroCombinado"; label: string; campo: Quimico }> = {
  ph: { param: "ph", label: "pH", campo: "ph" },
  cloro: { param: "cloroLibre", label: "Cloro libre", campo: "cloroLibre" },
  combinado: { param: "cloroCombinado", label: "Cloro combinado", campo: "cloroTotal" },
};

function funcionParaAjuste(param: string, valor: number, rango: RangoLegal | undefined): FuncionProducto | null {
  const bajo = rango?.min !== undefined && valor < rango.min;
  if (param === "ph") return bajo ? "elevador_ph" : "reductor_ph";
  if (param === "cloroLibre") return bajo ? "desinfectante" : "neutralizador";
  if (param === "cloroCombinado") return "desinfectante";
  return null;
}

function validarVerificacion(r: RegistroDiario): ErrorValidacion[] {
  const q = r.calidadQuimica;
  const e: ErrorValidacion[] = [];
  if (q.ph.verificacion === null) e.push({ id: "ph-verificacion", mensaje: "Falta el pH." });
  if (q.cloroLibre.verificacion === null) e.push({ id: "cloroLibre-verificacion", mensaje: "Falta el cloro libre." });
  if (q.cloroTotal.verificacion === null) e.push({ id: "cloroTotal-verificacion", mensaje: "Falta el cloro total." });
  const libre = q.cloroLibre.verificacion;
  const total = q.cloroTotal.verificacion;
  if (libre !== null && total !== null && total < libre) {
    e.push({ id: "cloroTotal-verificacion", mensaje: "El cloro total no puede ser menor que el libre." });
  }
  return e;
}

function pertenece(paso: PasoId, slot: MomentoDia, id: string): boolean {
  switch (paso) {
    case "agua":
      return id.startsWith("fisica-");
    case "medida":
      return (
        id.endsWith(`-${slot}`) ||
        ["temperatura", "temperaturaAire", "humedadRelativa", "co2", "orden", "motivoFueraFranja"].includes(id) ||
        (id.startsWith("param-") && id !== "param-cloradorFuncionando")
      );
    case "revision":
      return id === "productos" || id.startsWith("seg-") || id.startsWith("otro-") || id === "param-cloradorFuncionando";
    case "dia":
      return id === "banistas" || id === "reposicion" || id.startsWith("horas-");
    default:
      return false;
  }
}

/** Cuantas respuestas faltan: una por pregunta (las revisiones cuentan como una). */
function faltantes(errores: ErrorValidacion[]): number {
  return new Set(errores.map((e) => (e.id.startsWith("seg-") ? "seg" : e.id.startsWith("otro-") ? "otro" : e.id))).size;
}

export function RegistroForm({ fecha, instalacion, catalogoRangos, personas, flujoPedido, onSalir }: RegistroFormProps) {
  const [registro, setRegistro] = useState<RegistroDiario | null>(null);
  const [historial, setHistorial] = useState<RegistroDiario[]>([]);
  const [flujo, setFlujo] = useState<Flujo>("inicio");
  const [paso, setPaso] = useState(0);
  const [vista, setVista] = useState<Vista>("paso");
  const [campoActivo, setCampoActivo] = useState(0);
  const [errores, setErrores] = useState<ErrorValidacion[]>([]);
  const [itemFalla, setItemFalla] = useState<string | null>(null);
  const [verLabores, setVerLabores] = useState(false);
  const [noAplicoCierre, setNoAplicoCierre] = useState(false);
  const [cantidadAlerta, setCantidadAlerta] = useState<number | null>(null);
  const [motivoCorreccion, setMotivoCorreccion] = useState("");

  const op = instalacion.operacion;
  const esCubierta = instalacion.presentacion === "cubierta";
  // useAppData refresca cada 4 s con objetos nuevos: el efecto solo depende de valores simples
  // para no reiniciar lo que el operador esta escribiendo.
  const configKey = `${op.dispositivosInstalados.join(",")}|${op.tieneLavapies}`;

  useEffect(() => {
    const loaded = getOrCreateRegistro(fecha, instalacion.id);
    if (loaded.estadoDia === "en_progreso" && !loaded.progreso.inicio) {
      const hora = horaActual();
      loaded.condiciones = { ...loaded.condiciones, horaInicio: loaded.condiciones.horaInicio || hora };
      loaded.horasFase = { ...loaded.horasFase, inicio: loaded.horasFase.inicio || hora };
      // Solo se revisa lo instalado en este estanque.
      loaded.dispositivosSeguridad = Object.fromEntries(
        op.dispositivosInstalados.map((id) => [id, loaded.dispositivosSeguridad[id] ?? null]),
      );
      loaded.otrosElementos = Object.fromEntries(
        OTROS_ELEMENTOS.filter((o) => o.id !== "lavapies" || op.tieneLavapies).map((o) => [
          o.id,
          loaded.otrosElementos[o.id] ?? null,
        ]),
      );
    }
    const banistasZona = getBanistasZona(instalacion.zonaHumedaId, fecha);
    if (banistasZona !== null) {
      loaded.condiciones = { ...loaded.condiciones, numeroBanistas: banistasZona };
    }
    if (flujoPedido === "verificacion") {
      // Cada "Nueva medicion" se escribe desde cero.
      const q = loaded.calidadQuimica;
      loaded.calidadQuimica = {
        ...q,
        ph: { ...q.ph, verificacion: null },
        cloroLibre: { ...q.cloroLibre, verificacion: null },
        cloroTotal: { ...q.cloroTotal, verificacion: null },
        cloroCombinado: { ...q.cloroCombinado, verificacion: null },
      };
    }
    setRegistro(loaded);
    setHistorial(listRegistros(instalacion.id).filter((r) => r.fecha !== fecha));
    setFlujo(
      flujoPedido === "verificacion" || (flujoPedido && faseDesbloqueada(loaded, flujoPedido, instalacion))
        ? flujoPedido
        : siguienteFaseDisponible(loaded, instalacion),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ver configKey
  }, [fecha, instalacion.id, instalacion.zonaHumedaId, configKey, flujoPedido]);

  if (!registro) return <p className="p-6 text-sm text-[var(--muted)]">Cargando registro...</p>;

  const etiqueta = `${ETIQUETA[flujo]} · ${instalacion.nombre}`;
  const faltan = faltantesActivacion(instalacion);
  if (faltan.length && registro.estadoDia !== "cerrado") {
    return (
      <PantallaPaso etiqueta={etiqueta} onVolver={onSalir} titulo="Estanque sin activar" descripcion="El administrador debe completar estos datos en Configuración.">
        <Tarjeta>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {faltan.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </Tarjeta>
      </PantallaPaso>
    );
  }

  const slot: MomentoDia = flujo;
  const fase: FaseOperacion = flujo === "verificacion" ? (registro.progreso.inicio ? "cierre" : "inicio") : flujo;
  const cerrado = registro.estadoDia === "cerrado" || registro.bloqueado;
  const yaFirmado = flujo !== "verificacion" && (registro.progreso[flujo] || cerrado);
  const conPublico = diaConPublico(instalacion, registro);
  const final = faseFinal(registro, instalacion);
  const ctx = {
    tipoEstructura: instalacion.tipoEstructura,
    categoria: instalacion.categoria,
    cubierta: esCubierta,
    aforo: instalacion.maximoBanistas,
  };
  const rangos = obtenerRangos(ctx, null, catalogoRangos);
  const periodicos = flujo === "inicio" ? parametrosPeriodicosVisibles(fecha, historial, instalacion) : [];
  const productos = [...op.productos].sort(
    (a, b) => Number(b.funcion === "desinfectante") - Number(a.funcion === "desinfectante"),
  );
  const laboresDelDia = LABORES_OPERACION.filter((l) => l.grupo !== "Semanales");
  const diarias = laboresDelDia.filter((l) => l.grupo === "Diarias");
  const todasDiarias = diarias.every((l) => registro.labores[l.id]);
  const laboresSemanales = filtrarCamposPorVencimiento(
    LABORES_OPERACION.filter((l) => l.grupo === "Semanales" && (l.id !== "atracciones" || op.tieneAtracciones)),
    fecha,
    historial,
    "labores",
  );
  const revisiones = filtrarCamposPorVencimiento(
    revisionesDelEstanque(instalacion, MANTENIMIENTO_REPARACIONES),
    fecha,
    historial,
    "mantenimiento",
  );
  const horaCierre = registro.condiciones.horaFinal || horaActual();
  const fueraDeFranja = flujo === "cierre" && !dentroDeFranja(instalacion, fecha, horaCierre);
  const franja = franjaDelDia(instalacion, fecha);
  const pasos = PASOS[flujo];
  const pasoActual = Math.min(paso, pasos.length - 1);
  const actual = pasos[pasoActual];

  // El cierre se valida con la hora actual para saber ya si esta fuera de la franja.
  const prueba: RegistroDiario =
    flujo === "cierre" ? { ...registro, condiciones: { ...registro.condiciones, horaFinal: horaCierre } } : registro;
  const erroresDe = (p: PasoId) =>
    flujo === "verificacion"
      ? validarVerificacion(registro).filter((e) => pertenece(p, slot, e.id))
      : validarFase(prueba, flujo, historial, instalacion).filter((e) => pertenece(p, slot, e.id));

  const update = (partial: Partial<RegistroDiario>) => {
    if (yaFirmado) return;
    const next = { ...registro, ...partial };
    setRegistro(next);
    if (errores.length) setErrores([]);
  };

  const irA = (i: number) => {
    setPaso(i);
    setVista("paso");
    setErrores([]);
    setCampoActivo(0);
    window.scrollTo({ top: 0 });
  };

  const siguiente = () => {
    const errs = erroresDe(actual.id);
    if (errs.length) return setErrores(errs);
    irA(pasoActual + 1);
  };

  const setQuimica = (campo: Quimico, s: MomentoDia, value: number | null) => {
    const q = { ...registro.calidadQuimica, [campo]: { ...registro.calidadQuimica[campo], [s]: value } };
    const libre = q.cloroLibre[s];
    const total = q.cloroTotal[s];
    // Cloro combinado = total − libre; lo calcula la app.
    q.cloroCombinado = {
      ...q.cloroCombinado,
      [s]: libre !== null && total !== null && total >= libre ? Math.round((total - libre) * 100) / 100 : null,
    };
    update({ calidadQuimica: q });
  };

  const estado = (v: number | null, r?: RangoLegal) => (v !== null && r ? estadoValor(v, r) : null);

  // --- Medidas del paso con teclado ---
  const q = registro.calidadQuimica;
  const c = registro.condiciones;
  const quimico = (campo: Quimico, label: string, detalle: string | undefined, r: RangoLegal | undefined, limite: string): CampoMedida => ({
    id: `${campo}-${slot}`,
    label,
    detalle,
    valor: q[campo][slot],
    onChange: (v) => setQuimica(campo, slot, v),
    estado: estado(q[campo][slot], r),
    limite: LIMITES_FISICOS[limite],
  });
  const campos: CampoMedida[] = [
    quimico("ph", "pH", rangoCorto(rangos.ph), rangos.ph, "ph"),
    quimico("cloroLibre", "Cloro libre", rangoCorto(rangos.cloroLibre), rangos.cloroLibre, "cloroLibre"),
    {
      ...quimico(
        "cloroTotal",
        "Cloro total",
        rangos.cloroCombinado?.max !== undefined ? `Combinado máx. ${numero(rangos.cloroCombinado.max)} mg/L` : undefined,
        undefined,
        "cloroTotal",
      ),
      estado: estado(q.cloroCombinado[slot], rangos.cloroCombinado),
    },
  ];
  if (flujo === "inicio") {
    campos.push({
      ...quimico("potencialOxidacion", "ORP", rangoCorto(rangos.orp) ?? "Requiere medidor de ORP", rangos.orp, "orp"),
      id: "orp-inicio",
    });
    if (esCubierta) {
      campos.push(
        {
          id: "temperatura",
          label: "Temperatura del agua",
          detalle: rangoCorto(rangos.temperaturaAgua) ?? "°C",
          valor: q.temperatura,
          onChange: (v) => update({ calidadQuimica: { ...q, temperatura: v } }),
          estado: estado(q.temperatura, rangos.temperaturaAgua),
          limite: LIMITES_FISICOS.temperaturaAgua,
        },
        {
          id: "temperaturaAire",
          label: "Temperatura del aire",
          detalle: "1 a 3 °C por encima del agua",
          valor: c.temperaturaAire,
          onChange: (v) => update({ condiciones: { ...c, temperaturaAire: v } }),
          limite: LIMITES_FISICOS.temperaturaAire,
        },
        {
          id: "humedadRelativa",
          label: "Humedad relativa",
          detalle: rangoCorto(rangos.humedadRelativa) ?? "%",
          valor: c.humedadRelativa,
          onChange: (v) => update({ condiciones: { ...c, humedadRelativa: v } }),
          estado: estado(c.humedadRelativa, rangos.humedadRelativa),
          limite: LIMITES_FISICOS.humedadRelativa,
        },
        {
          id: "co2",
          label: "CO₂",
          detalle: "Rango 400 a 600 ppm",
          valor: c.co2,
          onChange: (v) => update({ condiciones: { ...c, co2: v } }),
          estado: estado(c.co2, { min: 400, max: 600, unidad: "ppm", norma: "Res. 929/2026 tabla 3" }),
          limite: LIMITES_FISICOS.co2,
        },
      );
    }
    for (const p of periodicos) {
      if (p.id === "cloradorFuncionando") continue;
      if (p.id === "presionTrabajo" || p.id === "caudalFlujometro") {
        const id = p.id;
        campos.push({
          id: `param-${id}`,
          label: id === "presionTrabajo" ? "Presión del manómetro" : "Caudal del flujómetro",
          detalle: `Toca esta semana · ${p.unidad}`,
          valor: c[id],
          onChange: (v) => update({ condiciones: { ...c, [id]: v } }),
          limite: id === "presionTrabajo" ? LIMITES_FISICOS.presion : undefined,
        });
        continue;
      }
      const id = p.id as "temperatura" | "acidoCianurico" | "alcalinidadTotal" | "durezaCalcica";
      const clave = id === "temperatura" ? "temperaturaAgua" : id;
      campos.push({
        id: `param-${id}`,
        label: p.label.replace(/\s*\(.*\)$/, ""),
        detalle: `Toca esta semana · ${rangoCorto(rangos[clave]) ?? p.unidad}`,
        valor: q[id],
        onChange: (v) => update({ calidadQuimica: { ...q, [id]: v } }),
        estado: estado(q[id], rangos[clave]),
        limite: LIMITES_FISICOS[clave],
      });
    }
  }

  const criticosSlot = () =>
    evaluarRegistro(prueba, ctx, catalogoRangos).filter((a) => a.nivel === "critico" && a.id.endsWith(`-${slot}`));

  const terminarMedidas = () => {
    const errs = erroresDe("medida");
    if (errs.length) return setErrores(errs);
    setErrores([]);
    if (criticosSlot().length) {
      setCantidadAlerta(null);
      setVista("alerta");
      return;
    }
    irA(pasoActual + 1);
  };

  // --- Productos ---
  const aplicados = (f: FaseOperacion) => registro.productosAplicados.filter((p) => p.fase === f);
  const textoProductos = (f: FaseOperacion) =>
    aplicados(f)
      .map((p) => {
        const prod = op.productos.find((x) => x.id === p.productoId);
        return `${prod?.nombre ?? "Producto"} ${numero(p.cantidad)} ${prod?.unidad ?? ""}`.trim();
      })
      .join(" · ");
  const setCantidad = (f: FaseOperacion, id: string, v: number | null) => {
    const resto = registro.productosAplicados.filter((p) => !(p.productoId === id && p.fase === f));
    update({
      productosAplicados: v === null || !(v > 0) ? resto : [...resto, { productoId: id, cantidad: v, fase: f }],
      noAplicoProductos: f === "inicio" && v ? false : registro.noAplicoProductos,
    });
    if (f === "cierre" && v) setNoAplicoCierre(false);
  };

  // --- Revisiones ---
  const revisionDe = (prefijo: "seg" | "otro") =>
    prefijo === "seg"
      ? { titulo: "Dispositivos de seguridad", items: DISPOSITIVOS_SEGURIDAD, valores: registro.dispositivosSeguridad, clave: "dispositivosSeguridad" as const }
      : { titulo: "Otros elementos", items: OTROS_ELEMENTOS, valores: registro.otrosElementos, clave: "otrosElementos" as const };

  const setRevision = (
    prefijo: "seg" | "otro",
    valores: Record<string, ValorAceptable | null>,
    fallas: Record<string, MotivoFalla> = registro.fallas,
  ) => update({ [revisionDe(prefijo).clave]: valores, fallas });

  const tarjetaRevision = (prefijo: "seg" | "otro") => {
    const { titulo, items, valores } = revisionDe(prefijo);
    const visibles = items.filter((i) => i.id in valores);
    if (!visibles.length) return null;
    const nombres = visibles.map((i) => partes(i.label)[0].toLowerCase()).join(" · ");
    const fallan = visibles.filter((i) => valores[i.id] === "no_aceptable");
    const todoOk = visibles.every((i) => valores[i.id] === "aceptable");
    return (
      <Tarjeta>
        <p className="font-bold">{titulo}</p>
        <p className="mt-0.5 text-sm text-[var(--muted)]">
          {prefijo === "seg" ? `Los ${visibles.length} instalados: ${nombres}` : nombres.charAt(0).toUpperCase() + nombres.slice(1)}
        </p>
        {fallan.length ? (
          <ul className="mt-2 space-y-0.5 text-sm font-semibold text-[var(--bad)]">
            {fallan.map((i) => (
              <li key={i.id} className="flex items-center gap-1.5">
                <Aviso />
                {partes(i.label)[0]}
                {registro.fallas[i.id] ? `: ${MOTIVO_FALLA_LABEL[registro.fallas[i.id]]}` : ""}
              </li>
            ))}
          </ul>
        ) : null}
        <div className="mt-2.5 grid grid-cols-2 gap-2">
          <Opcion
            activo={todoOk}
            tono="cumple"
            onClick={() => {
              const sinFallas = { ...registro.fallas };
              visibles.forEach((i) => delete sinFallas[i.id]);
              setRevision(prefijo, Object.fromEntries(visibles.map((i) => [i.id, "aceptable"])), sinFallas);
            }}
          >
            Todo en orden
          </Opcion>
          <Opcion
            activo={fallan.length > 0}
            tono="falla"
            onClick={() => {
              // Al entrar, lo que no se ha tocado queda Aceptable: solo se marca lo que falla.
              setRevision(prefijo, Object.fromEntries(visibles.map((i) => [i.id, valores[i.id] ?? "aceptable"])));
              setItemFalla(fallan[0]?.id ?? null);
              setVista(`falla-${prefijo}`);
            }}
          >
            Algo falla
          </Opcion>
        </div>
      </Tarjeta>
    );
  };

  const filaCheck = (l: CampoDefinicion, checked: boolean, onChange: (v: boolean) => void) => (
    <button
      key={l.id}
      type="button"
      aria-pressed={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 py-2.5 text-left text-sm"
    >
      <span
        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 ${checked ? "border-[var(--ok)] bg-[var(--ok)] text-white" : "border-[var(--muted)]"}`}
      >
        {checked ? <Check className="h-3.5 w-3.5" /> : null}
      </span>
      {l.label}
    </button>
  );

  const bitacora = (
    <Tarjeta>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="font-bold">Bitácora de labores</p>
          <button type="button" onClick={() => setVerLabores((v) => !v)} className="text-sm font-semibold text-[var(--sky)] underline">
            {verLabores ? "Ocultar la lista" : "Marcar una por una"}
          </button>
        </div>
        <Opcion
          activo={todasDiarias}
          tono="neutro"
          className="max-w-[9.5rem] text-left text-xs"
          onClick={() =>
            update({
              labores: { ...registro.labores, ...Object.fromEntries(diarias.map((l) => [l.id, !todasDiarias])) },
            })
          }
        >
          Hice todas las diarias
        </Opcion>
      </div>
      {verLabores ? (
        <div className="mt-3 space-y-2">
          {laboresDelDia.map((l) => (
            <div key={l.id} className="space-y-2">
              {filaCheck(l, registro.labores[l.id] ?? false, (v) => update({ labores: { ...registro.labores, [l.id]: v } }))}
              {l.id === "lavadoFiltro" && registro.labores.lavadoFiltro ? (
                <label className="flex items-center justify-between gap-2 px-1 text-sm">
                  Hora del lavado
                  <input
                    type="time"
                    value={registro.lavadoFiltroHora}
                    onChange={(e) => update({ lavadoFiltroHora: e.target.value })}
                    className="rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2 py-1"
                  />
                </label>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </Tarjeta>
  );

  // --- Resumen de lo que se firma ---
  const medidasTexto = `pH ${numero(q.ph[slot])} · Cloro libre ${numero(q.cloroLibre[slot])} · Total ${numero(q.cloroTotal[slot])}`;
  const okSlot = criticosSlot().length === 0;
  const resumen = (): { texto: string; ok: boolean }[] => {
    if (flujo === "verificacion") return [{ texto: medidasTexto, ok: okSlot }];
    if (flujo === "inicio") {
      const malas = (
        [
          ["color", "Color"],
          ["olor", "Olor"],
          ["materiaFlotante", "Materias flotantes"],
          ["transparencia", "Fondo"],
        ] as const
      ).filter(([k]) => registro.calidadFisica[k] === "no_aceptable");
      const fallas = [...Object.values(registro.dispositivosSeguridad), ...Object.values(registro.otrosElementos)].filter(
        (v) => v === "no_aceptable",
      ).length;
      const prod = registro.noAplicoProductos ? "Sin productos" : `Productos: ${textoProductos("inicio")}`;
      return [
        malas.length
          ? { texto: `${malas.map(([, l]) => l).join(", ")} no aceptable`, ok: false }
          : { texto: "Color, olor, materias y fondo en orden", ok: true },
        { texto: medidasTexto, ok: okSlot },
        { texto: `${prod}. ${fallas ? `${fallas} ${fallas === 1 ? "falla" : "fallas"} en la revisión` : "Revisión en orden"}`, ok: fallas === 0 },
      ];
    }
    const aforo = instalacion.maximoBanistas;
    const banistas = c.numeroBanistas;
    const prodCierre = textoProductos("cierre");
    const repo = registro.reposicion.hubo
      ? `Reposición ${numero(registro.reposicion.valor)}${op.metodoReposicion ? ` (${REPOSICION_LABEL[op.metodoReposicion].toLowerCase()})` : ""}`
      : "Sin agua de reposición";
    const horas = op.equipos.filter((e) => e.registraHoras).map((e) => registro.horasEquipos[e.id] ?? null);
    const horasTxt = horas.length
      ? new Set(horas).size === 1
        ? `Equipos ${numero(horas[0])} h`
        : `Equipos ${op.equipos.filter((e) => e.registraHoras).map((e) => `${e.nombre} ${numero(registro.horasEquipos[e.id])} h`).join(", ")}`
      : "";
    return [
      { texto: medidasTexto, ok: okSlot },
      { texto: `${numero(banistas)} bañistas a la vez${aforo ? `, de ${aforo}` : ""}`, ok: !aforo || banistas === null || banistas <= aforo },
      { texto: prodCierre ? `${repo}. Productos: ${prodCierre}` : `${repo}${registro.reposicion.hubo ? ". Sin productos" : " ni productos"}`, ok: true },
      { texto: [horasTxt, todasDiarias ? "Labores diarias hechas" : "Labores diarias sin marcar"].filter(Boolean).join(" · "), ok: true },
    ];
  };

  // --- Firmar con PIN ---
  const completar = (persona: PersonaFirma): string | null => {
    const hora = horaActual();
    const firma = firmaDe(persona);
    if (flujo === "verificacion") {
      const errs = validarVerificacion(registro);
      if (errs.length) {
        irA(0);
        setErrores(errs);
        return errs[0].mensaje;
      }
      // shortcut: hay un solo hueco de verificacion por dia; una segunda "Nueva medicion" reemplaza la
      // primera. Pasar a una lista de mediciones si el libro debe mostrar varias el mismo dia.
      const next: RegistroDiario = { ...registro, horaVerificacion: hora, firmas: { ...registro.firmas, verificacion: firma } };
      next.evaluacionEstanque = estadoEstanque(next, ctx, catalogoRangos).apto ? "apto" : "no_apto";
      saveRegistro(next);
      onSalir();
      return null;
    }

    const hoy = formatFechaHoy();
    let next: RegistroDiario = {
      ...registro,
      instalacionId: instalacion.id,
      horasFase: { ...registro.horasFase, [flujo]: registro.horasFase[flujo] || hora },
    };
    if (flujo === "inicio") {
      const horaInicio = next.condiciones.horaInicio || hora;
      const todos = [...historial, next];
      next = {
        ...next,
        abiertoAlPublico: conPublico,
        condiciones: { ...next.condiciones, horaInicio },
        tardio: {
          ...next.tardio,
          inicio: fecha < hoy || Boolean(conPublico && op.horaApertura && horaInicio > op.horaApertura),
        },
        indices: {
          ...next.indices,
          indiceLangelier: indiceLangelier(
            next.calidadQuimica.ph.inicio,
            ultimoValorPeriodico(todos, "temperatura", fecha),
            ultimoValorPeriodico(todos, "durezaCalcica", fecha),
            ultimoValorPeriodico(todos, "alcalinidadTotal", fecha),
          ),
        },
      };
    } else {
      const horaFinal = next.condiciones.horaFinal || hora;
      const lecturaAnterior =
        [...historial]
          .sort((a, b) => b.fecha.localeCompare(a.fecha))
          .find((r) => r.reposicion?.valor != null)?.reposicion.valor ?? null;
      const m3 = next.reposicion.hubo ? reposicionAM3(instalacion, next.reposicion.valor, lecturaAnterior) : 0;
      const bomba = op.equipos.find((e) => e.tipo === "motobomba" && e.registraHoras);
      next = {
        ...next,
        condiciones: {
          ...next.condiciones,
          horaFinal,
          volumenRecirculado: volumenRecirculado(instalacion, next.horasEquipos),
          horasFiltracion: bomba ? (next.horasEquipos[bomba.id] ?? null) : next.condiciones.horasFiltracion,
          volumenAguaSuministrada: m3,
        },
        reposicion: { ...next.reposicion, m3 },
        tardio: { ...next.tardio, cierre: fecha < hoy || !dentroDeFranja(instalacion, fecha, horaFinal) },
      };
    }

    const issues = validarFase(next, flujo, historial, instalacion);
    if (issues.length) {
      setRegistro(next);
      const conError = pasos.findIndex((p) => issues.some((e) => pertenece(p.id, slot, e.id)));
      irA(Math.max(conError, 0));
      setErrores(issues);
      return "Falta completar un paso.";
    }

    if (flujo === "cierre" && next.condiciones.numeroBanistas !== null) {
      setBanistasZona(instalacion.zonaHumedaId, fecha, next.condiciones.numeroBanistas);
    }
    const cierraDia = flujo === final;
    // El PIN dice quien firma; operadorId/salvavidasId siguen sirviendo al PDF, Excel y Libro.
    const asignar = flujo === "inicio" || (!next.operadorId && !next.salvavidasId);
    next = {
      ...next,
      ...(asignar
        ? {
            operadorId: persona.rol === "Piscinero" ? persona.id : "",
            salvavidasId: persona.rol === "Salvavidas" ? persona.id : "",
          }
        : {}),
      firmas: { ...next.firmas, [flujo]: firma },
      progreso: { ...next.progreso, [flujo]: true },
      estadoDia: cierraDia ? "cerrado" : "en_progreso",
      bloqueado: cierraDia,
      firmaFecha: cierraDia ? firma.fecha : next.firmaFecha,
    };
    next.evaluacionEstanque = estadoEstanque(next, ctx, catalogoRangos).apto ? "apto" : "no_apto";
    saveRegistro(next);
    onSalir();
    return null;
  };

  const sinPin = personas.every((p) => !p.pinHash);

  // ===================== Vistas =====================

  if (yaFirmado) {
    const f = registro.firmas[flujo];
    return (
      <PantallaPaso etiqueta={etiqueta} onVolver={onSalir} titulo={flujo === "inicio" ? "Inicio firmado" : "Cierre firmado"}>
        <Tarjeta>
          <ul className="space-y-1.5 text-sm">
            {resumen().map((l) => (
              <li key={l.texto} className={`flex gap-2 ${l.ok ? "" : "font-semibold text-[var(--bad)]"}`}>
                {l.ok ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ok)]" /> : <Aviso className="mt-0.5 h-4 w-4 shrink-0" />}
                {l.texto}
              </li>
            ))}
          </ul>
          <p className="mt-3 border-t border-[var(--line)] pt-3 text-sm text-[var(--muted)]">
            {f ? `Firmó ${f.nombre} a las ${horaLegible(registro.horasFase[flujo as FaseOperacion])}` : "Firmado"}
            {registro.tardio[flujo as FaseOperacion] ? " · Registro tardío" : ""}
          </p>
        </Tarjeta>
        {cerrado ? (
          <Tarjeta>
            <p className="font-bold">Registrar una corrección</p>
            <p className="text-sm text-[var(--muted)]">Queda copia de la versión firmada y se vuelve a firmar con PIN.</p>
            <input
              value={motivoCorreccion}
              onChange={(e) => setMotivoCorreccion(e.target.value)}
              placeholder="Ej. error al digitar el pH del cierre"
              className="mt-2 w-full rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 py-2.5 text-sm"
            />
            <div className="mt-2">
              <BotonSecundario
                onClick={() => {
                  if (!motivoCorreccion.trim()) return;
                  const next = abrirCorreccion(registro, motivoCorreccion.trim());
                  setRegistro(next);
                  setFlujo(faseFinal(next, instalacion));
                  setMotivoCorreccion("");
                  irA(0);
                }}
              >
                Abrir corrección
              </BotonSecundario>
            </div>
          </Tarjeta>
        ) : null}
      </PantallaPaso>
    );
  }

  if (vista === "alerta") {
    const criticos = criticosSlot();
    const desalojar = conPublico && flujo !== "inicio";
    const factores = criticos.map((a) => {
      const info = PARAM_DE_ALERTA[a.id.split("-")[0]];
      return { a, info, rango: info ? rangos[info.param] : undefined };
    });
    const primero = factores.find((f) => f.info && typeof f.a.valor === "number");
    const funcion = primero ? funcionParaAjuste(primero.info.param, primero.a.valor as number, primero.rango) : null;
    const producto = funcion ? op.productos.find((p) => p.funcion === funcion) : undefined;
    const sugerencia = primero
      ? sugerenciaAjuste(primero.info.param, primero.a.valor as number, primero.rango, instalacion)
      : null;
    return (
      <PantallaPaso
        etiqueta={etiqueta}
        onVolver={() => setVista("paso")}
        paso={pasoActual + 1}
        total={pasos.length}
        pie={
          <>
            <BotonPrincipal
              onClick={() => {
                if (producto && cantidadAlerta && cantidadAlerta > 0) {
                  const resto = registro.productosAplicados.filter((p) => !(p.productoId === producto.id && p.fase === fase));
                  update({
                    productosAplicados: [...resto, { productoId: producto.id, cantidad: cantidadAlerta, fase }],
                    noAplicoProductos: fase === "inicio" ? false : registro.noAplicoProductos,
                  });
                }
                irA(pasoActual + 1);
              }}
            >
              Apliqué esto y sigo
            </BotonPrincipal>
            <BotonSecundario
              onClick={() => {
                const campo = primero?.info.campo ?? "ph";
                setQuimica(campo, slot, null);
                setVista("paso");
                setCampoActivo(Math.max(0, campos.findIndex((x) => x.id === `${campo}-${slot}`)));
              }}
            >
              Nueva medición
            </BotonSecundario>
          </>
        }
      >
        <div className="rounded-2xl border-2 border-[var(--bad)] bg-[var(--bad-soft)] p-4 text-[var(--bad)]">
          <p className="font-display flex items-center gap-2 text-4xl font-bold">
            <Aviso className="h-9 w-9" />
            {desalojar ? "Desalojar" : "No abrir"}
          </p>
          <p className="mt-2 font-bold">{instalacion.nombre} queda «No apto».</p>
          {factores.map(({ a, info, rango }) => (
            <div key={a.id} className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-[var(--surface)] px-3 py-2.5">
              <div>
                <p className="text-xs font-bold">Factor crítico</p>
                <p className="font-bold text-[var(--foreground)]">{info ? `${info.label} fuera de rango` : a.campo}</p>
                {rangoCorto(rango) ? <p className="text-xs text-[var(--muted)]">{rangoCorto(rango)}</p> : null}
              </div>
              <p className="font-display text-4xl font-bold">{typeof a.valor === "number" ? numero(a.valor) : a.valor}</p>
            </div>
          ))}
        </div>
        <Tarjeta>
          <p className="text-sm font-bold text-[var(--muted)]">Qué aplicar</p>
          {desalojar ? <p className="mt-1 font-bold">Primero saca a los bañistas. Después aplica el producto.</p> : null}
          {producto ? (
            <div className="mt-2 flex items-center justify-between gap-3">
              <div>
                <p className="font-bold">{producto.nombre}</p>
                <p className="text-xs text-[var(--muted)]">Escribe cuánto aplicaste</p>
              </div>
              <CajaNumero label={`Cantidad de ${producto.nombre}`} value={cantidadAlerta} onChange={setCantidadAlerta} sufijo={producto.unidad} />
            </div>
          ) : (
            <p className="mt-1 text-sm">{sugerencia ?? "Aplica el tratamiento que indique el administrador."}</p>
          )}
        </Tarjeta>
        <p className="text-sm">Vuelve a «Apto» solo con una nueva medición en rango. Ese botón también queda en Hoy.</p>
      </PantallaPaso>
    );
  }

  if (vista === "productos") {
    return (
      <PantallaPaso
        etiqueta={etiqueta}
        onVolver={() => setVista("paso")}
        titulo={fase === "inicio" ? "Productos antes de abrir" : "Productos después del inicio"}
        descripcion="Escribe la cantidad de cada producto que aplicaste."
        pie={<BotonPrincipal onClick={() => setVista("paso")}>Listo</BotonPrincipal>}
      >
        {productos.length === 0 ? (
          <Tarjeta>
            <p className="text-sm">No hay productos configurados. El administrador los agrega en Configuración.</p>
          </Tarjeta>
        ) : (
          productos.map((p) => (
            <Tarjeta key={p.id} className="flex items-center justify-between gap-3">
              <p className="font-bold">{p.nombre}</p>
              <CajaNumero
                label={`Cantidad de ${p.nombre}`}
                value={registro.productosAplicados.find((x) => x.productoId === p.id && x.fase === fase)?.cantidad ?? null}
                onChange={(v) => setCantidad(fase, p.id, v)}
                sufijo={p.unidad}
              />
            </Tarjeta>
          ))
        )}
      </PantallaPaso>
    );
  }

  if (vista === "falla-seg" || vista === "falla-otro") {
    const prefijo = vista === "falla-seg" ? "seg" : "otro";
    const { titulo, items, valores } = revisionDe(prefijo);
    const visibles = items.filter((i) => i.id in valores);
    const faltaMotivo = visibles.some((i) => valores[i.id] === "no_aceptable" && !registro.fallas[i.id]);
    const sel = itemFalla && valores[itemFalla] === "no_aceptable" ? visibles.find((i) => i.id === itemFalla) : undefined;
    return (
      <PantallaPaso
        etiqueta={etiqueta}
        onVolver={() => setVista("paso")}
        paso={pasoActual + 1}
        total={pasos.length}
        titulo="¿Qué falla?"
        descripcion={`${titulo}. Toca el que no está bien.`}
        pie={
          <BotonPrincipal disabled={faltaMotivo} onClick={() => setVista("paso")}>
            {faltaMotivo ? "Falta decir qué pasa" : "Guardar y volver"}
          </BotonPrincipal>
        }
      >
        <div className="space-y-2">
          {visibles.map((i) => {
            const [nombre, detalle] = partes(i.label);
            const malo = valores[i.id] === "no_aceptable";
            return (
              <button
                key={i.id}
                type="button"
                aria-pressed={malo}
                onClick={() => {
                  if (malo && itemFalla !== i.id) return setItemFalla(i.id);
                  const fallas = { ...registro.fallas };
                  if (malo) delete fallas[i.id];
                  setRevision(prefijo, { ...valores, [i.id]: malo ? "aceptable" : "no_aceptable" }, fallas);
                  setItemFalla(malo ? null : i.id);
                }}
                className={`flex w-full items-center justify-between gap-3 rounded-xl border-2 px-3 py-2.5 text-left ${
                  malo ? "border-[var(--bad)] bg-[var(--bad-soft)]" : "border-[var(--line)] bg-[var(--surface)]"
                }`}
              >
                <span className="min-w-0">
                  <span className={`block font-bold ${malo ? "text-[var(--bad)]" : ""}`}>{nombre}</span>
                  {detalle ? <span className="block text-xs text-[var(--muted)]">{detalle}</span> : null}
                </span>
                <span className={`flex shrink-0 items-center gap-1 text-sm font-bold ${malo ? "text-[var(--bad)]" : "text-[var(--ok)]"}`}>
                  {malo ? <Aviso /> : <Check />}
                  {malo ? "No aceptable" : "Aceptable"}
                </span>
              </button>
            );
          })}
        </div>
        {sel ? (
          <div>
            <p className="font-bold">¿Qué pasa con {partes(sel.label)[0].toLowerCase()}?</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {(Object.keys(MOTIVO_FALLA_LABEL) as MotivoFalla[]).map((m) => (
                <Opcion
                  key={m}
                  activo={registro.fallas[sel.id] === m}
                  tono="neutro"
                  className="rounded-full px-4"
                  onClick={() => update({ fallas: { ...registro.fallas, [sel.id]: m } })}
                >
                  {MOTIVO_FALLA_LABEL[m]}
                </Opcion>
              ))}
            </div>
          </div>
        ) : null}
        {/* shortcut: el diseno pide "Agregar una foto (opcional)"; falta guardar archivos en la nube. */}
      </PantallaPaso>
    );
  }

  const comunes = {
    etiqueta,
    onVolver: () => (pasoActual > 0 ? irA(pasoActual - 1) : onSalir()),
    paso: pasoActual + 1,
    total: pasos.length,
    titulo: actual.titulo,
  };

  if (actual.id === "medida") {
    return (
      <PantallaPaso {...comunes}>
        <MedidasConTeclado
          campos={campos}
          activo={Math.min(campoActivo, campos.length - 1)}
          onActivar={setCampoActivo}
          onTerminar={terminarMedidas}
          arriba={
            fueraDeFranja ? (
              <Tarjeta className="mb-2.5 border-[var(--warn)] bg-[var(--warn-soft)]">
                <p className="text-sm font-bold text-[var(--warn)]">
                  Fuera de la franja de máxima ocupación ({franja.inicio ? horaLegible(franja.inicio) : "—"} a{" "}
                  {franja.fin ? horaLegible(franja.fin) : "—"})
                </p>
                <input
                  value={registro.motivoFueraFranja}
                  onChange={(e) => update({ motivoFueraFranja: e.target.value })}
                  placeholder="Escribe el motivo"
                  className="mt-2 w-full rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm"
                />
              </Tarjeta>
            ) : null
          }
          aviso={
            errores.length ? (
              <ul role="alert" className="mt-1 space-y-0.5 text-sm font-semibold text-[var(--bad)]">
                {errores.map((e) => (
                  <li key={e.id + e.mensaje}>{e.mensaje}</li>
                ))}
              </ul>
            ) : null
          }
        />
      </PantallaPaso>
    );
  }

  if (actual.id === "firma") {
    const preview: RegistroDiario =
      flujo === "verificacion"
        ? { ...registro, horaVerificacion: horaActual() }
        : {
            ...prueba,
            progreso: { ...registro.progreso, [flujo]: true },
            horasFase: { ...registro.horasFase, [flujo]: registro.horasFase[flujo] || horaActual() },
          };
    const apto = estadoEstanque(preview, ctx, catalogoRangos).apto;
    return (
      <PantallaPaso {...comunes}>
        <Tarjeta>
          <p className="text-sm font-bold text-[var(--muted)]">Lo que vas a firmar</p>
          <ul className="mt-2 space-y-1.5">
            {resumen().map((l) => (
              <li key={l.texto} className={`flex gap-2 ${l.ok ? "" : "font-semibold text-[var(--bad)]"}`}>
                {l.ok ? <Check className="mt-1 h-4 w-4 shrink-0 text-[var(--ok)]" /> : <Aviso className="mt-1 h-4 w-4 shrink-0" />}
                {l.texto}
              </li>
            ))}
          </ul>
          <div className="mt-3 flex items-center justify-between gap-3 border-t border-[var(--line)] pt-3">
            <div>
              <p className="font-bold">Evaluación del estanque</p>
              <p className="text-xs text-[var(--muted)]">La calcula Glu</p>
            </div>
            <span
              className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-3 py-1.5 font-bold ${
                apto ? "bg-[var(--ok-soft)] text-[var(--ok)]" : "bg-[var(--bad-soft)] text-[var(--bad)]"
              }`}
            >
              {apto ? <Check /> : <Aviso />}
              {apto ? "Apto" : "No apto"}
            </span>
          </div>
        </Tarjeta>
        {errores.length ? (
          <ul role="alert" className="text-sm font-semibold text-[var(--bad)]">
            {errores.map((e) => (
              <li key={e.id + e.mensaje}>{e.mensaje}</li>
            ))}
          </ul>
        ) : null}
        {sinPin ? (
          <Tarjeta className="border-[var(--warn)] bg-[var(--warn-soft)]">
            <p className="font-bold text-[var(--warn)]">Nadie tiene PIN todavía</p>
            <p className="mt-1 text-sm">El administrador crea el PIN de cada persona en Configuración.</p>
            <Link href="/configuracion" className="mt-2 inline-block text-sm font-bold underline">
              Ir a Configuración
            </Link>
          </Tarjeta>
        ) : (
          <div className="pt-2">
            <PinPad
              onPin={async (pin) => {
                const persona = await identificarPorPin(pin, personas);
                return persona ? completar(persona) : "PIN incorrecto. Intenta de nuevo.";
              }}
            />
          </div>
        )}
      </PantallaPaso>
    );
  }

  const pendientes = faltantes(erroresDe(actual.id));
  const pieSiguiente = (palabra: "respuesta" | "punto") => (
    <BotonPrincipal disabled={pendientes > 0} onClick={siguiente}>
      {pendientes > 0 ? `${pendientes === 1 ? "Falta" : "Faltan"} ${pendientes} ${palabra}${pendientes === 1 ? "" : "s"}` : "Siguiente"}
    </BotonPrincipal>
  );

  if (actual.id === "agua") {
    return (
      <PantallaPaso {...comunes} pie={pieSiguiente("respuesta")}>
        {(
          [
            ["color", "Color del agua", undefined, "Aceptable", "No aceptable"],
            ["olor", "Olor del agua", undefined, "Aceptable", "No aceptable"],
            ["materiaFlotante", "Materias flotantes", "Sedimentos, grasas o aceites", "Ausentes", "Presentes"],
            ["transparencia", "Transparencia", undefined, "Fondo visible", "Fondo no visible"],
          ] as const
        ).map(([key, titulo, detalle, si, no]) => (
          <Pregunta<ValorAceptable>
            key={key}
            titulo={titulo}
            detalle={detalle}
            value={registro.calidadFisica[key]}
            onChange={(v) => update({ calidadFisica: { ...registro.calidadFisica, [key]: v } })}
            opciones={[
              { valor: "aceptable", label: si, tono: "cumple" },
              { valor: "no_aceptable", label: no, tono: "falla" },
            ]}
          />
        ))}
      </PantallaPaso>
    );
  }

  if (actual.id === "revision") {
    const cloradorToca = periodicos.some((p) => p.id === "cloradorFuncionando");
    return (
      <PantallaPaso {...comunes} pie={pieSiguiente("punto")}>
        <Tarjeta>
          <p className="font-bold">Productos aplicados antes de abrir</p>
          {aplicados("inicio").length ? <p className="mt-0.5 text-sm">{textoProductos("inicio")}</p> : null}
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <Opcion
              activo={registro.noAplicoProductos}
              tono="neutro"
              onClick={() =>
                update({
                  noAplicoProductos: true,
                  productosAplicados: registro.productosAplicados.filter((x) => x.fase !== "inicio"),
                })
              }
            >
              No apliqué productos
            </Opcion>
            <Opcion activo={aplicados("inicio").length > 0} tono="neutro" onClick={() => setVista("productos")}>
              {aplicados("inicio").length ? "Cambiar" : "+ Agregar"}
            </Opcion>
          </div>
        </Tarjeta>
        {tarjetaRevision("seg")}
        {tarjetaRevision("otro")}
        {cloradorToca ? (
          <Pregunta<boolean>
            titulo="Clorador funcionando"
            detalle="Toca esta semana"
            value={c.cloradorFuncionando}
            onChange={(v) => update({ condiciones: { ...c, cloradorFuncionando: v } })}
            opciones={[
              { valor: true, label: "Sí", tono: "cumple" },
              { valor: false, label: "No", tono: "falla" },
            ]}
          />
        ) : null}
        {laboresSemanales.length || revisiones.length ? (
          <Tarjeta>
            <p className="font-bold">Lo de esta semana</p>
            <p className="text-xs text-[var(--muted)]">Bitácora: no impide firmar.</p>
            <div className="mt-2 space-y-2">
              {laboresSemanales.map((l) =>
                filaCheck(l, registro.labores[l.id] ?? false, (v) => update({ labores: { ...registro.labores, [l.id]: v } })),
              )}
              {revisiones.map((l) =>
                filaCheck(l, registro.mantenimiento[l.id] ?? false, (v) =>
                  update({ mantenimiento: { ...registro.mantenimiento, [l.id]: v } }),
                ),
              )}
            </div>
          </Tarjeta>
        ) : (
          <p className="text-sm text-[var(--muted)]">Lo semanal no toca hoy.</p>
        )}
        {!conPublico ? bitacora : null}
      </PantallaPaso>
    );
  }

  // Paso "El día" del cierre.
  const equiposConHoras = op.equipos.filter((e) => e.registraHoras);
  return (
    <PantallaPaso {...comunes} pie={pieSiguiente("respuesta")}>
      <Tarjeta className="flex items-center justify-between gap-3">
        <div>
          <p className="font-bold">Bañistas</p>
          <p className="text-xs text-[var(--muted)]">
            El máximo a la vez.{instalacion.maximoBanistas ? ` Aforo: ${instalacion.maximoBanistas}` : ""}
          </p>
        </div>
        <CajaNumero
          label="Bañistas"
          value={c.numeroBanistas}
          onChange={(v) => update({ condiciones: { ...c, numeroBanistas: v } })}
        />
      </Tarjeta>
      <Tarjeta>
        <p className="font-bold">¿Se repuso agua hoy?</p>
        <div className="mt-2.5 grid grid-cols-2 gap-2">
          {([false, true] as const).map((v) => (
            <Opcion
              key={String(v)}
              activo={registro.reposicion.hubo === v}
              tono="neutro"
              onClick={() => update({ reposicion: { ...registro.reposicion, hubo: v, valor: v ? registro.reposicion.valor : null } })}
            >
              {v ? "Sí" : "No"}
            </Opcion>
          ))}
        </div>
        {registro.reposicion.hubo ? (
          <div className="mt-3 flex items-center justify-between gap-3">
            <p className="text-sm">{op.metodoReposicion ? REPOSICION_LABEL[op.metodoReposicion] : "Dato de reposición"}</p>
            <CajaNumero
              label="Agua de reposición"
              value={registro.reposicion.valor}
              onChange={(v) => update({ reposicion: { ...registro.reposicion, valor: v } })}
            />
          </div>
        ) : null}
      </Tarjeta>
      <Tarjeta>
        <p className="font-bold">Productos después del inicio</p>
        {aplicados("cierre").length ? <p className="mt-0.5 text-sm">{textoProductos("cierre")}</p> : null}
        <div className="mt-2.5 grid grid-cols-2 gap-2">
          <Opcion
            activo={noAplicoCierre && !aplicados("cierre").length}
            tono="neutro"
            onClick={() => {
              setNoAplicoCierre(true);
              update({ productosAplicados: registro.productosAplicados.filter((x) => x.fase !== "cierre") });
            }}
          >
            No apliqué productos
          </Opcion>
          <Opcion activo={aplicados("cierre").length > 0} tono="neutro" onClick={() => setVista("productos")}>
            {aplicados("cierre").length ? "Cambiar" : "+ Agregar"}
          </Opcion>
        </div>
      </Tarjeta>
      {equiposConHoras.length ? (
        <Tarjeta>
          <p className="font-bold">Horas de los equipos</p>
          <div className="mt-2 space-y-2">
            {equiposConHoras.map((e) => (
              <div key={e.id} className="flex items-center justify-between gap-3">
                <p className="text-sm">{e.nombre}</p>
                <CajaNumero
                  label={`Horas de ${e.nombre}`}
                  value={registro.horasEquipos[e.id] ?? null}
                  onChange={(v) => update({ horasEquipos: { ...registro.horasEquipos, [e.id]: v } })}
                  sufijo="h"
                />
              </div>
            ))}
          </div>
        </Tarjeta>
      ) : null}
      {bitacora}
    </PantallaPaso>
  );
}
