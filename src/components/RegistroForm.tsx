"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type {
  FaseOperacion,
  Instalacion,
  MotivoFalla,
  RegistroDiario,
  ValorAceptable,
} from "@/lib/types";
import {
  DISPOSITIVOS_SEGURIDAD,
  FASE_LABEL,
  FRECUENCIA_LABEL,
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
  evaluarRegistro,
  LIMITES_FISICOS,
  obtenerRangos,
  textoRango,
  estadoValor,
  type RangoLegal,
} from "@/lib/rangos-legales";
import {
  faseDesbloqueada,
  faseFinal,
  filtrarCamposPorVencimiento,
  ORDEN_FASES,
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
import { AlertasPanel } from "@/components/AlertasPanel";
import { MedidaInput } from "@/components/MedidaInput";
import { SignaturePad } from "@/components/SignaturePad";
import { Field, NumberInput, SaveButton, SectionCard, SelectInput, TextArea, TextInput, ToggleRow } from "@/components/ui";

interface RegistroFormProps {
  fecha: string;
  instalacion: Instalacion;
  zonaHumedaNombre: string;
  catalogoRangos: import("@/lib/rangos/types").CatalogoRangos;
  operadores: { id: string; nombre: string }[];
  salvavidas: { id: string; nombre: string }[];
  onSaved?: () => void;
}

type Slot = "inicio" | "cierre";

/** Pregunta de un toque: la opcion que cumple aparece en verde como guia. */
function UnToque<T extends string | boolean>({
  value,
  onChange,
  opciones,
}: {
  value: T | null;
  onChange: (v: T) => void;
  opciones: { valor: T; label: string; cumple?: boolean }[];
}) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {opciones.map((o) => {
        const activo = value === o.valor;
        const color = o.cumple
          ? activo
            ? "border-emerald-600 bg-emerald-600 text-white"
            : "border-emerald-500 text-emerald-600"
          : activo
            ? "border-red-600 bg-red-600 text-white"
            : "border-[var(--border)] text-[var(--foreground)]";
        return (
          <button
            key={String(o.valor)}
            type="button"
            aria-pressed={activo}
            onClick={() => onChange(o.valor)}
            className={`rounded-xl border-2 px-3 py-2.5 text-sm font-semibold transition ${color}`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Lista con "Todo en orden" o marcar el que falla; con "No aceptable" pide que pasa. */
function Revision({
  titulo,
  descripcion,
  items,
  valores,
  fallas,
  prefijo,
  invalidos,
  onChange,
}: {
  titulo: string;
  descripcion: string;
  items: CampoDefinicion[];
  valores: Record<string, ValorAceptable | null>;
  fallas: Record<string, MotivoFalla>;
  prefijo: string;
  invalidos: Set<string>;
  onChange: (valores: Record<string, ValorAceptable | null>, fallas: Record<string, MotivoFalla>) => void;
}) {
  const visibles = items.filter((i) => i.id in valores);
  if (!visibles.length) return null;
  return (
    <SectionCard title={titulo} description={descripcion}>
      <button
        type="button"
        onClick={() => {
          const sinFallas = { ...fallas };
          visibles.forEach((i) => delete sinFallas[i.id]);
          onChange(Object.fromEntries(visibles.map((i) => [i.id, "aceptable"])), sinFallas);
        }}
        className="w-full rounded-xl border-2 border-emerald-500 py-2.5 text-sm font-semibold text-emerald-600"
      >
        Todo en orden
      </button>
      {visibles.map((item) => (
        <Field key={item.id} label={item.label} invalid={invalidos.has(`${prefijo}-${item.id}`)}>
          <UnToque<ValorAceptable>
            value={valores[item.id]}
            onChange={(v) => {
              const nf = { ...fallas };
              if (v === "aceptable") delete nf[item.id];
              onChange({ ...valores, [item.id]: v }, nf);
            }}
            opciones={[
              { valor: "aceptable", label: "Aceptable", cumple: true },
              { valor: "no_aceptable", label: "No aceptable" },
            ]}
          />
          {valores[item.id] === "no_aceptable" ? (
            <SelectInput
              className="mt-2"
              aria-label={`Que pasa con ${item.label}`}
              value={fallas[item.id] ?? ""}
              onChange={(e) => onChange(valores, { ...fallas, [item.id]: e.target.value as MotivoFalla })}
            >
              <option value="">¿Qué pasa?</option>
              {(Object.keys(MOTIVO_FALLA_LABEL) as MotivoFalla[]).map((m) => (
                <option key={m} value={m}>
                  {MOTIVO_FALLA_LABEL[m]}
                </option>
              ))}
            </SelectInput>
          ) : null}
        </Field>
      ))}
    </SectionCard>
  );
}

export function RegistroForm({
  fecha,
  instalacion,
  zonaHumedaNombre,
  catalogoRangos,
  operadores,
  salvavidas,
  onSaved,
}: RegistroFormProps) {
  const [registro, setRegistro] = useState<RegistroDiario | null>(null);
  const [historial, setHistorial] = useState<RegistroDiario[]>([]);
  const [fase, setFase] = useState<FaseOperacion>("inicio");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [errores, setErrores] = useState<ErrorValidacion[]>([]);
  const [motivoCorreccion, setMotivoCorreccion] = useState("");
  const [mostrarCorreccion, setMostrarCorreccion] = useState(false);
  const [paso, setPaso] = useState(0);
  const topRef = useRef<HTMLDivElement>(null);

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
    setRegistro(loaded);
    setHistorial(listRegistros(instalacion.id).filter((r) => r.fecha !== fecha));
    setFase(siguienteFaseDisponible(loaded, instalacion));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ver configKey
  }, [fecha, instalacion.id, instalacion.zonaHumedaId, configKey]);

  if (!registro) return <p className="p-4 text-sm text-[var(--muted)]">Cargando registro...</p>;

  const faltan = faltantesActivacion(instalacion);
  if (faltan.length && registro.estadoDia !== "cerrado") {
    return (
      <SectionCard title="Estanque sin activar" description="El administrador debe completar estos datos en Configuración.">
        <ul className="list-disc pl-5 text-sm">
          {faltan.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      </SectionCard>
    );
  }

  const cerrado = registro.estadoDia === "cerrado" || registro.bloqueado;
  const conPublico = diaConPublico(instalacion, registro);
  const final = faseFinal(registro, instalacion);
  const soloLectura = cerrado || (fase === "inicio" && registro.progreso.inicio);
  const ctx = {
    tipoEstructura: instalacion.tipoEstructura,
    categoria: instalacion.categoria,
    cubierta: esCubierta,
    aforo: instalacion.maximoBanistas,
  };
  const rangos = obtenerRangos(ctx, null, catalogoRangos);
  const alertas = evaluarRegistro(registro, ctx, catalogoRangos);
  const criticos = alertas.filter((a) => a.nivel === "critico");
  const invalidos = new Set(errores.map((e) => e.id));
  const periodicos = parametrosPeriodicosVisibles(fecha, historial, instalacion);
  const presion = registro.condiciones.presionTrabajo;
  const tocaLavarFiltro = presion !== null && op.presionNormalPsi !== null && presion >= op.presionNormalPsi + 10;
  const productos = [...op.productos].sort(
    (a, b) => Number(b.funcion === "desinfectante") - Number(a.funcion === "desinfectante"),
  );
  const laboresDelDia = LABORES_OPERACION.filter((l) => l.grupo !== "Semanales");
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
  const fueraDeFranja = !dentroDeFranja(instalacion, fecha, horaCierre);
  const franja = franjaDelDia(instalacion, fecha);

  const validar = (r: RegistroDiario) => validarFase(r, fase, historial, instalacion);

  const update = (partial: Partial<RegistroDiario>) => {
    if (soloLectura) return;
    const next = { ...registro, ...partial };
    setRegistro(next);
    setSaved(false);
    if (errores.length) setErrores(validar(next).filter((e) => invalidos.has(e.id)));
  };

  const setQuimica = (
    campo: "ph" | "cloroLibre" | "cloroTotal" | "potencialOxidacion",
    slot: Slot,
    value: number | null,
  ) => {
    const q = { ...registro.calidadQuimica, [campo]: { ...registro.calidadQuimica[campo], [slot]: value } };
    const libre = q.cloroLibre[slot];
    const total = q.cloroTotal[slot];
    // Cloro combinado = total − libre; lo calcula la app.
    q.cloroCombinado = {
      ...q.cloroCombinado,
      [slot]: libre !== null && total !== null && total >= libre ? Math.round((total - libre) * 100) / 100 : null,
    };
    update({ calidadQuimica: q });
  };

  const medida = (
    label: string,
    value: number | null,
    onChange: (v: number | null) => void,
    opts: { rango?: RangoLegal; limite?: string; id?: string; sugerencia?: string | null; hint?: string } = {},
  ) => (
    <Field label={label} invalid={opts.id ? invalidos.has(opts.id) : false} hint={opts.hint}>
      <MedidaInput
        value={value}
        onChange={onChange}
        rango={opts.rango}
        limite={opts.limite ? LIMITES_FISICOS[opts.limite] : undefined}
      />
      {opts.sugerencia ? (
        <span className="mt-1 block text-xs font-medium text-amber-600">Toca: {opts.sugerencia}</span>
      ) : null}
    </Field>
  );

  const mediciones = (slot: Slot) => {
    const q = registro.calidadQuimica;
    const c = registro.condiciones;
    const combinado = q.cloroCombinado[slot];
    const estadoComb =
      combinado !== null && rangos.cloroCombinado ? estadoValor(combinado, rangos.cloroCombinado) : null;
    return (
      <SectionCard
        title={slot === "inicio" ? "Primera medición" : "Segunda medición"}
        description="El rango se muestra debajo; fuera de rango hay que escribir el valor dos veces."
      >
        {medida("pH", q.ph[slot], (v) => setQuimica("ph", slot, v), {
          rango: rangos.ph,
          limite: "ph",
          id: `ph-${slot}`,
          sugerencia: sugerenciaAjuste("ph", q.ph[slot], rangos.ph, instalacion),
        })}
        {medida("Cloro residual libre (mg/L)", q.cloroLibre[slot], (v) => setQuimica("cloroLibre", slot, v), {
          rango: rangos.cloroLibre,
          limite: "cloroLibre",
          id: `cloroLibre-${slot}`,
          sugerencia: sugerenciaAjuste("cloroLibre", q.cloroLibre[slot], rangos.cloroLibre, instalacion),
        })}
        {medida("Cloro total (mg/L)", q.cloroTotal[slot], (v) => setQuimica("cloroTotal", slot, v), {
          limite: "cloroTotal",
          id: `cloroTotal-${slot}`,
        })}
        <p
          className={`text-sm ${estadoComb === "fuera" ? "font-semibold text-red-600" : estadoComb ? "text-emerald-600" : "text-[var(--muted)]"}`}
        >
          Cloro combinado (calculado): {combinado ?? "—"} mg/L
          {rangos.cloroCombinado ? ` · ${textoRango(rangos.cloroCombinado)}` : ""}
        </p>
        {slot === "inicio"
          ? medida("ORP (mV)", q.potencialOxidacion.inicio, (v) => setQuimica("potencialOxidacion", "inicio", v), {
              rango: rangos.orp,
              limite: "orp",
              id: "orp-inicio",
              hint: "Requiere medidor de ORP",
            })
          : null}
        {slot === "inicio" && esCubierta ? (
          <>
            {medida("Temperatura del agua (°C)", q.temperatura, (v) => update({ calidadQuimica: { ...q, temperatura: v } }), {
              rango: rangos.temperaturaAgua,
              limite: "temperaturaAgua",
              id: "temperatura",
            })}
            {medida("Temperatura del aire (°C)", c.temperaturaAire, (v) => update({ condiciones: { ...c, temperaturaAire: v } }), {
              limite: "temperaturaAire",
              id: "temperaturaAire",
              hint: "1 a 3 °C por encima del agua",
            })}
            {medida("Humedad relativa (%)", c.humedadRelativa, (v) => update({ condiciones: { ...c, humedadRelativa: v } }), {
              rango: rangos.humedadRelativa,
              limite: "humedadRelativa",
              id: "humedadRelativa",
            })}
            {medida("CO₂ (ppm)", c.co2, (v) => update({ condiciones: { ...c, co2: v } }), {
              rango: { min: 400, max: 600, unidad: "ppm", norma: "Res. 929/2026 tabla 3" },
              limite: "co2",
              id: "co2",
            })}
          </>
        ) : null}
      </SectionCard>
    );
  };

  const productosAplicados = (f: FaseOperacion) => {
    const cantidad = (id: string) =>
      registro.productosAplicados.find((p) => p.productoId === id && p.fase === f)?.cantidad ?? null;
    const setCantidad = (id: string, v: number | null) => {
      const resto = registro.productosAplicados.filter((p) => !(p.productoId === id && p.fase === f));
      update({
        productosAplicados: v === null || !(v > 0) ? resto : [...resto, { productoId: id, cantidad: v, fase: f }],
        noAplicoProductos: f === "inicio" && v ? false : registro.noAplicoProductos,
      });
    };
    const delInicio = registro.productosAplicados.filter((p) => p.fase === "inicio");
    return (
      <SectionCard
        title={f === "inicio" ? "Productos químicos aplicados" : "Productos aplicados después del inicio"}
        description="Toque el producto y escriba la cantidad (Res. 234, Art. 16)."
      >
        <div data-invalid={invalidos.has("productos") || undefined} className="space-y-3">
          {f === "cierre" && delInicio.length ? (
            <p className="text-xs text-[var(--muted)]">
              En el inicio:{" "}
              {delInicio
                .map((p) => {
                  const prod = op.productos.find((x) => x.id === p.productoId);
                  return `${prod?.nombre ?? "?"} ${p.cantidad} ${prod?.unidad ?? ""}`;
                })
                .join(" · ")}
            </p>
          ) : null}
          {productos.map((p) => (
            <Field key={p.id} label={`${p.nombre} (${p.unidad})`}>
              <NumberInput
                min={0}
                value={cantidad(p.id) ?? ""}
                onChange={(e) => setCantidad(p.id, e.target.value === "" ? null : Number(e.target.value))}
              />
            </Field>
          ))}
          {f === "inicio" ? (
            <ToggleRow
              label="No apliqué productos"
              checked={registro.noAplicoProductos}
              onChange={(v) =>
                update({
                  noAplicoProductos: v,
                  productosAplicados: v
                    ? registro.productosAplicados.filter((x) => x.fase !== "inicio")
                    : registro.productosAplicados,
                })
              }
            />
          ) : null}
          {invalidos.has("productos") ? (
            <p className="text-xs font-medium text-red-600">
              Registre los productos o marque &quot;No apliqué productos&quot;.
            </p>
          ) : null}
        </div>
      </SectionCard>
    );
  };

  const periodicosBloque = periodicos.length ? (
    <SectionCard title="Lo que toca esta semana" description="Aparece a los 7 días de la última vez que se registró.">
      {periodicos.map((c) => {
        if (c.id === "cloradorFuncionando") {
          return (
            <Field key={c.id} label={c.label} invalid={invalidos.has(`param-${c.id}`)}>
              <UnToque<boolean>
                value={registro.condiciones.cloradorFuncionando}
                onChange={(v) => update({ condiciones: { ...registro.condiciones, cloradorFuncionando: v } })}
                opciones={[
                  { valor: true, label: "Sí", cumple: true },
                  { valor: false, label: "No" },
                ]}
              />
            </Field>
          );
        }
        if (c.id === "presionTrabajo" || c.id === "caudalFlujometro") {
          const id = c.id;
          return (
            <div key={id}>
              {medida(c.label, registro.condiciones[id], (v) => update({ condiciones: { ...registro.condiciones, [id]: v } }), {
                limite: id === "presionTrabajo" ? "presion" : undefined,
                id: `param-${id}`,
              })}
            </div>
          );
        }
        const id = c.id as "temperatura" | "acidoCianurico" | "alcalinidadTotal" | "durezaCalcica";
        const clave = id === "temperatura" ? "temperaturaAgua" : id;
        return (
          <div key={id}>
            {medida(c.label, registro.calidadQuimica[id], (v) => update({ calidadQuimica: { ...registro.calidadQuimica, [id]: v } }), {
              rango: rangos[clave],
              limite: clave,
              id: `param-${id}`,
              sugerencia: sugerenciaAjuste(id, registro.calidadQuimica[id], rangos[clave], instalacion),
            })}
          </div>
        );
      })}
      {tocaLavarFiltro ? (
        <p className="rounded-xl bg-amber-500/10 px-3 py-2 text-sm font-semibold text-amber-700">
          Toca lavar el filtro (presión 10 psi o más sobre la normal).
        </p>
      ) : null}
    </SectionCard>
  ) : null;

  const horaLavadoFiltro = (id: string) =>
    id === "lavadoFiltro" && registro.labores.lavadoFiltro ? (
      <Field label="Hora del lavado del filtro">
        <TextInput type="time" value={registro.lavadoFiltroHora} onChange={(e) => update({ lavadoFiltroHora: e.target.value })} />
      </Field>
    ) : null;

  const checklist = (titulo: string, descripcion: string, items: CampoDefinicion[], esRevision = false) =>
    items.length ? (
      <SectionCard title={titulo} description={descripcion}>
        {items.map((l) => (
          <div key={l.id} className="space-y-2">
            <ToggleRow
              label={l.label}
              badge={FRECUENCIA_LABEL[l.frecuencia]}
              checked={(esRevision ? registro.mantenimiento : registro.labores)[l.id] ?? false}
              onChange={(v) =>
                update(
                  esRevision
                    ? { mantenimiento: { ...registro.mantenimiento, [l.id]: v } }
                    : { labores: { ...registro.labores, [l.id]: v } },
                )
              }
            />
            {esRevision && registro.mantenimiento[l.id] ? (
              <UnToque<"operador" | "proveedor">
                value={registro.mantenimientoPor[l.id] ?? null}
                onChange={(v) => update({ mantenimientoPor: { ...registro.mantenimientoPor, [l.id]: v } })}
                opciones={[
                  { valor: "operador", label: "Operador", cumple: true },
                  { valor: "proveedor", label: "Proveedor", cumple: true },
                ]}
              />
            ) : null}
          </div>
        ))}
      </SectionCard>
    ) : null;

  const bitacoraDiaria = (
    <SectionCard title="Bitácora de labores" description="No condiciona el cumplimiento ni impide firmar.">
      <button
        type="button"
        onClick={() =>
          update({
            labores: {
              ...registro.labores,
              ...Object.fromEntries(laboresDelDia.filter((l) => l.grupo === "Diarias").map((l) => [l.id, true])),
            },
          })
        }
        className="w-full rounded-xl border-2 border-emerald-500 py-2.5 text-sm font-semibold text-emerald-600"
      >
        Hice todas las diarias
      </button>
      {laboresDelDia.map((l) => (
        <div key={l.id} className="space-y-2">
          <ToggleRow
            label={l.label}
            badge={l.grupo === "Opcionales" ? "Opcional" : undefined}
            checked={registro.labores[l.id] ?? false}
            onChange={(v) => update({ labores: { ...registro.labores, [l.id]: v } })}
          />
          {horaLavadoFiltro(l.id)}
        </div>
      ))}
    </SectionCard>
  );

  const evaluacionYFirma = (
    <>
      <SectionCard
        title="Evaluación del estanque"
        description="La calcula la app con los factores críticos; nadie la pone en Apto a mano."
      >
        {criticos.length === 0 ? (
          <p className="rounded-xl bg-emerald-600 px-4 py-3 text-center text-lg font-bold text-white">Apto</p>
        ) : (
          <div className="rounded-xl bg-red-600 px-4 py-3 text-white">
            <p className="text-center text-lg font-bold">No apto · {conPublico ? "Desalojar" : "No abrir"}</p>
            <ul className="mt-1 list-disc pl-5 text-sm">
              {criticos.map((a) => (
                <li key={a.id}>{a.campo}</li>
              ))}
            </ul>
          </div>
        )}
      </SectionCard>
      {fase === final ? (
        <SectionCard
          title="Firma"
          description="Al firmar, el día queda completo y no se edita; una corrección crea una versión nueva."
        >
          <Field label="Observaciones (opcional)">
            <TextArea value={registro.observaciones} onChange={(e) => update({ observaciones: e.target.value })} />
          </Field>
          <div
            data-invalid={invalidos.has("firma") || undefined}
            className={invalidos.has("firma") ? "rounded-xl ring-2 ring-red-500" : undefined}
          >
            <SignaturePad
              value={registro.firmaOperador}
              onChange={(firma) => update({ firmaOperador: firma, firmaFecha: firma ? new Date().toISOString() : null })}
            />
          </div>
          {invalidos.has("firma") ? <p className="text-xs font-medium text-red-600">Falta la firma</p> : null}
        </SectionCard>
      ) : null}
    </>
  );

  const completarFase = () => {
    if (soloLectura) return;
    const hora = horaActual();
    const hoy = formatFechaHoy();
    let next: RegistroDiario = {
      ...registro,
      instalacionId: instalacion.id,
      horasFase: { ...registro.horasFase, [fase]: registro.horasFase[fase] || hora },
    };

    if (fase === "inicio") {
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

    const issues = validar(next);
    if (issues.length) {
      setErrores(issues);
      setRegistro(next);
      // Lleva al primer paso que tiene algo pendiente.
      const conError = pasos.findIndex((p) => issues.some((e) => p.propio(e.id)));
      if (conError >= 0 && conError !== pasoActual) setPaso(conError);
      requestAnimationFrame(() =>
        document.querySelector("[data-invalid]")?.scrollIntoView({ behavior: "smooth", block: "center" }),
      );
      return;
    }

    setSaving(true);
    if (fase === "cierre" && next.condiciones.numeroBanistas !== null) {
      setBanistasZona(instalacion.zonaHumedaId, fecha, next.condiciones.numeroBanistas);
    }
    const cierraDia = fase === final;
    next = {
      ...next,
      evaluacionEstanque: criticos.length === 0 ? "apto" : "no_apto",
      progreso: { ...next.progreso, [fase]: true },
      estadoDia: cierraDia ? "cerrado" : "en_progreso",
      bloqueado: cierraDia,
      firmaFecha: cierraDia ? next.firmaFecha || new Date().toISOString() : next.firmaFecha,
    };
    saveRegistro(next);
    setRegistro(next);
    setSaved(true);
    onSaved?.();
    setSaving(false);
    setErrores([]);
    if (!cierraDia) {
      setFase("cierre");
      setPaso(0);
    }
  };

  const registrarCorreccion = () => {
    if (!motivoCorreccion.trim()) return;
    const next = abrirCorreccion(registro, motivoCorreccion.trim());
    setRegistro(next);
    setFase(faseFinal(next, instalacion));
    setPaso(0);
    setMostrarCorreccion(false);
    setMotivoCorreccion("");
    setSaved(false);
    onSaved?.();
  };

  const nombreResponsable =
    operadores.find((o) => o.id === registro.operadorId)?.nombre ??
    salvavidas.find((s) => s.id === registro.salvavidasId)?.nombre;

  // Asistente paso a paso: una seccion a la vez; "Siguiente" solo avanza si el paso esta completo.
  type Paso = { id: string; titulo: string; contenido: ReactNode; propio: (errorId: string) => boolean };
  const empieza =
    (...prefijos: string[]) =>
    (id: string) =>
      prefijos.some((p) => id === p || id.startsWith(`${p}-`));
  const hayLabores = laboresSemanales.length > 0 || revisiones.length > 0 || !conPublico;

  const pasosInicio: (Paso | false)[] = [
    {
      id: "datos",
      titulo: "Inicio del día",
      propio: empieza("responsable"),
      contenido: (
        <SectionCard title="Inicio del día" description="Antes de abrir. Después de la hora de apertura queda marcado como tardío.">
          <Field label="Hora de inicio" hint="Automática">
            <TextInput type="time" value={registro.condiciones.horaInicio} readOnly />
          </Field>
          <Field
            label="Quién registra"
            invalid={invalidos.has("responsable")}
            hint="Cuando cada persona tenga su propio acceso, la app lo sabrá sola."
          >
            <SelectInput
              value={
                registro.operadorId
                  ? `op:${registro.operadorId}`
                  : registro.salvavidasId
                    ? `sv:${registro.salvavidasId}`
                    : ""
              }
              onChange={(e) => {
                const [rol, id] = e.target.value.split(":");
                update({ operadorId: rol === "op" ? id : "", salvavidasId: rol === "sv" ? id : "" });
              }}
            >
              <option value="">Seleccionar</option>
              {operadores.map((o) => (
                <option key={o.id} value={`op:${o.id}`}>
                  {o.nombre} · Piscinero
                </option>
              ))}
              {salvavidas.map((s) => (
                <option key={s.id} value={`sv:${s.id}`}>
                  {s.nombre} · Salvavidas
                </option>
              ))}
            </SelectInput>
          </Field>
        </SectionCard>
      ),
    },
    {
      id: "agua",
      titulo: "Estado del agua",
      propio: empieza("fisica"),
      contenido: (
        <SectionCard title="Estado del agua" description="Un toque; la opción en verde es la que cumple.">
          {(
            [
              ["color", "Color del agua", "Aceptable", "No aceptable"],
              ["olor", "Olor del agua", "Aceptable", "No aceptable"],
              ["materiaFlotante", "Materias flotantes, sedimentos, grasas o aceites", "Ausentes", "Presentes"],
              ["transparencia", "Transparencia", "Fondo visible", "Fondo no visible"],
            ] as const
          ).map(([key, label, si, no]) => (
            <Field key={key} label={label} invalid={invalidos.has(`fisica-${key}`)}>
              <UnToque<ValorAceptable>
                value={registro.calidadFisica[key]}
                onChange={(v) => update({ calidadFisica: { ...registro.calidadFisica, [key]: v } })}
                opciones={[
                  { valor: "aceptable", label: si, cumple: true },
                  { valor: "no_aceptable", label: no },
                ]}
              />
            </Field>
          ))}
        </SectionCard>
      ),
    },
    {
      id: "medicion",
      titulo: "Primera medición",
      propio: (id) =>
        id.endsWith("-inicio") || ["temperatura", "temperaturaAire", "humedadRelativa", "co2"].includes(id),
      contenido: mediciones("inicio"),
    },
    periodicos.length > 0 && {
      id: "semana",
      titulo: "Lo que toca esta semana",
      propio: empieza("param"),
      contenido: periodicosBloque,
    },
    {
      id: "productos",
      titulo: "Productos químicos",
      propio: empieza("productos"),
      contenido: productosAplicados("inicio"),
    },
    DISPOSITIVOS_SEGURIDAD.some((d) => d.id in registro.dispositivosSeguridad) && {
      id: "seguridad",
      titulo: "Dispositivos de seguridad",
      propio: empieza("seg"),
      contenido: (
        <Revision
          titulo="Dispositivos de seguridad"
          descripcion="Solo los instalados (Anexo A, sección 6)."
          items={DISPOSITIVOS_SEGURIDAD}
          valores={registro.dispositivosSeguridad}
          fallas={registro.fallas}
          prefijo="seg"
          invalidos={invalidos}
          onChange={(valores, fallas) => update({ dispositivosSeguridad: valores, fallas })}
        />
      ),
    },
    OTROS_ELEMENTOS.some((d) => d.id in registro.otrosElementos) && {
      id: "otros",
      titulo: "Otros elementos",
      propio: empieza("otro"),
      contenido: (
        <Revision
          titulo="Otros elementos"
          descripcion="Anexo A, sección 7."
          items={OTROS_ELEMENTOS}
          valores={registro.otrosElementos}
          fallas={registro.fallas}
          prefijo="otro"
          invalidos={invalidos}
          onChange={(valores, fallas) => update({ otrosElementos: valores, fallas })}
        />
      ),
    },
    hayLabores && {
      id: "labores",
      titulo: "Labores y revisiones",
      propio: () => false,
      contenido: (
        <div className="space-y-4">
          {checklist("Labores semanales", "Bitácora; no bloquean.", laboresSemanales)}
          {checklist("Revisiones de equipos", "Hecha por el operador o por un proveedor.", revisiones, true)}
          {!conPublico ? bitacoraDiaria : null}
        </div>
      ),
    },
    {
      id: "final",
      titulo: final === "inicio" ? "Evaluación y firma" : "Evaluación",
      propio: (id) => id === "firma",
      contenido: <div className="space-y-4">{evaluacionYFirma}</div>,
    },
  ];

  const pasosCierre: (Paso | false)[] = [
    {
      id: "medicion",
      titulo: "Segunda medición",
      propio: (id) => id === "orden" || id === "motivoFueraFranja" || id.endsWith("-cierre"),
      contenido: (
        <div className="space-y-4">
          <SectionCard
            title="Cierre"
            description={`Franja de máxima ocupación: ${franja.inicio || "—"} a ${franja.fin || "—"}.`}
          >
            {fueraDeFranja ? (
              <Field label="Motivo: el cierre está fuera de la franja" invalid={invalidos.has("motivoFueraFranja")}>
                <TextInput
                  value={registro.motivoFueraFranja}
                  onChange={(e) => update({ motivoFueraFranja: e.target.value })}
                />
              </Field>
            ) : (
              <p className="text-sm text-emerald-600">Dentro de la franja.</p>
            )}
          </SectionCard>
          {mediciones("cierre")}
        </div>
      ),
    },
    {
      id: "banistas",
      titulo: "Bañistas y agua de reposición",
      propio: empieza("banistas", "reposicion"),
      contenido: (
        <SectionCard title="Bañistas y agua de reposición">
          {medida(
            `Máximo de bañistas en la jornada (${zonaHumedaNombre})`,
            registro.condiciones.numeroBanistas,
            (v) => update({ condiciones: { ...registro.condiciones, numeroBanistas: v } }),
            {
              id: "banistas",
              rango: instalacion.maximoBanistas
                ? { max: instalacion.maximoBanistas, unidad: "bañistas (aforo)", norma: "Modelo IVC Antioquia" }
                : undefined,
              hint: "Una vez por zona húmeda; se copia a los demás estanques de la zona.",
            },
          )}
          <Field label="¿Se repuso agua hoy?" invalid={invalidos.has("reposicion")}>
            <UnToque<boolean>
              value={registro.reposicion.hubo}
              onChange={(v) =>
                update({ reposicion: { ...registro.reposicion, hubo: v, valor: v ? registro.reposicion.valor : null } })
              }
              opciones={[
                { valor: false, label: "No", cumple: true },
                { valor: true, label: "Sí", cumple: true },
              ]}
            />
          </Field>
          {registro.reposicion.hubo ? (
            <Field
              label={op.metodoReposicion ? REPOSICION_LABEL[op.metodoReposicion] : "Dato de reposición"}
              invalid={invalidos.has("reposicion")}
              hint="La app lo pasa a m³."
            >
              <NumberInput
                min={0}
                value={registro.reposicion.valor ?? ""}
                onChange={(e) =>
                  update({
                    reposicion: {
                      ...registro.reposicion,
                      valor: e.target.value === "" ? null : Number(e.target.value),
                    },
                  })
                }
              />
            </Field>
          ) : null}
        </SectionCard>
      ),
    },
    {
      id: "productos",
      titulo: "Productos aplicados",
      propio: () => false,
      contenido: productosAplicados("cierre"),
    },
    op.equipos.some((e) => e.registraHoras) && {
      id: "horas",
      titulo: "Horas de los equipos",
      propio: empieza("horas"),
      contenido: (
        <SectionCard
          title="Horas de operación de los equipos"
          description="Horas de funcionamiento (Art. 16); con ellas se calcula el volumen recirculado."
        >
          {op.equipos
            .filter((e) => e.registraHoras)
            .map((e) => (
              <div key={e.id}>
                {medida(
                  `${e.nombre} (horas)`,
                  registro.horasEquipos[e.id] ?? null,
                  (v) => update({ horasEquipos: { ...registro.horasEquipos, [e.id]: v } }),
                  { limite: "horas", id: `horas-${e.id}` },
                )}
              </div>
            ))}
        </SectionCard>
      ),
    },
    { id: "labores", titulo: "Bitácora de labores", propio: () => false, contenido: bitacoraDiaria },
    {
      id: "final",
      titulo: "Evaluación y firma",
      propio: (id) => id === "firma",
      contenido: <div className="space-y-4">{evaluacionYFirma}</div>,
    },
  ];

  const pasos = (fase === "inicio" ? pasosInicio : pasosCierre).filter((p): p is Paso => Boolean(p));
  const pasoActual = Math.min(paso, pasos.length - 1);
  const actual = pasos[pasoActual];
  const esUltimo = pasoActual === pasos.length - 1;

  const irA = (i: number) => {
    setPaso(i);
    requestAnimationFrame(() => topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const siguiente = () => {
    if (!soloLectura) {
      // El cierre se valida con la hora actual para saber ya si esta fuera de la franja.
      const prueba =
        fase === "cierre"
          ? {
              ...registro,
              condiciones: { ...registro.condiciones, horaFinal: registro.condiciones.horaFinal || horaActual() },
            }
          : registro;
      const delPaso = validar(prueba).filter((e) => actual.propio(e.id));
      if (delPaso.length) {
        setErrores(delPaso);
        requestAnimationFrame(() =>
          document.querySelector("[data-invalid]")?.scrollIntoView({ behavior: "smooth", block: "center" }),
        );
        return;
      }
    }
    setErrores([]);
    irA(pasoActual + 1);
  };

  return (
    <div className="space-y-4">
      <div
        className={`rounded-2xl border px-4 py-3 text-sm ${
          cerrado
            ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700"
            : "border-[var(--border)] bg-[var(--foam)] text-[var(--deep)]"
        }`}
      >
        <p className="font-semibold">
          {cerrado ? "Día completo y firmado" : "Día en progreso"} · {instalacion.nombre}
          {conPublico ? "" : " · Sin servicio al público"}
        </p>
        <p className="mt-0.5 text-xs opacity-80">
          {cerrado
            ? `Firmado${registro.firmaFecha ? ` · ${new Date(registro.firmaFecha).toLocaleString("es-CO")}` : ""}${nombreResponsable ? ` · ${nombreResponsable}` : ""}`
            : conPublico
              ? "Hoy abre al público: inicio y cierre."
              : "Hoy no abre al público: solo el inicio."}
          {registro.tardio.inicio || registro.tardio.cierre ? " · Registro tardío" : ""}
        </p>
        {!cerrado && !registro.progreso.inicio ? (
          <button
            type="button"
            onClick={() => update({ abiertoAlPublico: !conPublico })}
            className="mt-2 rounded-xl border border-current px-3 py-1.5 text-xs font-semibold"
          >
            {conPublico ? "Hoy no abrimos" : "Hoy sí abrimos"}
          </button>
        ) : null}
        {registro.correcciones.length > 0 ? (
          <p className="mt-1 text-xs opacity-80">Correcciones registradas: {registro.correcciones.length}</p>
        ) : null}
        {cerrado ? (
          <div className="mt-2 space-y-2">
            {!mostrarCorreccion ? (
              <button type="button" onClick={() => setMostrarCorreccion(true)} className="text-xs font-semibold underline">
                Registrar corrección (deja rastro de la versión firmada)
              </button>
            ) : (
              <div className="space-y-2 rounded-xl bg-[var(--surface)] p-3 text-[var(--foreground)]">
                <Field label="Motivo de la corrección">
                  <TextInput
                    value={motivoCorreccion}
                    onChange={(e) => setMotivoCorreccion(e.target.value)}
                    placeholder="Ej. error al digitar el pH del cierre"
                  />
                </Field>
                <button
                  type="button"
                  onClick={registrarCorreccion}
                  disabled={!motivoCorreccion.trim()}
                  className="rounded-xl bg-[var(--deep)] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                >
                  Abrir corrección
                </button>
              </div>
            )}
          </div>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-2">
        {ORDEN_FASES.map((f) => {
          const meta = FASE_LABEL[f];
          const done = registro.progreso[f];
          const unlocked = faseDesbloqueada(registro, f, instalacion);
          const active = fase === f;
          return (
            <button
              key={f}
              type="button"
              disabled={!unlocked}
              onClick={() => {
                setFase(f);
                setPaso(0);
                setErrores([]);
              }}
              className={`rounded-2xl border px-3 py-3 text-left transition ${
                active
                  ? "border-[var(--deep)] bg-[var(--deep)] text-white"
                  : done
                    ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700"
                    : unlocked
                      ? "border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)]"
                      : "border-[var(--border)] bg-[var(--foam)] text-[var(--muted)] opacity-60"
              }`}
            >
              <span className="block text-sm font-semibold">{meta.titulo}</span>
              <span className={`mt-0.5 block text-[11px] ${active ? "text-white/80" : "opacity-70"}`}>
                {done ? "Firmado" : f === "cierre" && !conPublico ? "No aplica hoy" : meta.subtitulo}
              </span>
            </button>
          );
        })}
      </div>

      {alertas.length > 0 ? <AlertasPanel alertas={alertas} compact /> : null}

      <div ref={topRef} className="scroll-mt-4">
        <div className="flex items-center justify-between gap-2 text-xs font-medium text-[var(--muted)]">
          <span>
            Paso {pasoActual + 1} de {pasos.length}
          </span>
          <span className="truncate">{actual.titulo}</span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[var(--border)]">
          <div
            className="h-full rounded-full bg-[var(--accent)] transition-all"
            style={{ width: `${((pasoActual + 1) / pasos.length) * 100}%` }}
          />
        </div>
      </div>

      <fieldset key={`${fase}-${actual.id}`} disabled={soloLectura} className="border-0 p-0 disabled:opacity-80">
        {actual.contenido}
      </fieldset>

      {errores.length > 0 ? (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-700">
          <p className="font-semibold">Complete este paso para seguir:</p>
          <ul className="mt-1 list-disc pl-5">
            {errores.map((e) => (
              <li key={e.id + e.mensaje}>{e.mensaje}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {saved && !errores.length ? (
        <p className="rounded-xl bg-emerald-500/10 px-3 py-2 text-center text-sm text-emerald-700">
          {cerrado ? "Día completo y firmado" : "Inicio guardado. Falta el cierre."}
        </p>
      ) : null}
      <div className="flex gap-2">
        {pasoActual > 0 ? (
          <button
            type="button"
            onClick={() => {
              setErrores([]);
              irA(pasoActual - 1);
            }}
            className="flex-1 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5 text-base font-semibold text-[var(--foreground)]"
          >
            Anterior
          </button>
        ) : null}
        <div className="flex-[2]">
          {!esUltimo ? (
            <SaveButton onClick={siguiente} label="Siguiente" />
          ) : !soloLectura ? (
            <SaveButton
              onClick={completarFase}
              saving={saving}
              label={fase === final ? "Firmar y completar el día" : "Guardar el inicio"}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
