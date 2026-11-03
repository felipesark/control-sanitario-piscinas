"use client";

import { Field, NumberInput, SectionCard, SelectInput, TextInput, ToggleRow } from "@/components/ui";
import { DISPOSITIVOS_SEGURIDAD } from "@/lib/fields";
import {
  DESINFECTANTE_LABEL,
  FILTRO_LABEL,
  FUNCION_PRODUCTO_LABEL,
  REPOSICION_LABEL,
  REVISION_SUGERIDA,
  TIPO_EQUIPO_LABEL,
  nuevoEquipo,
  DIAS_SEMANA,
} from "@/lib/operacion";
import type {
  Equipo,
  FranjaOcupacion,
  FuncionProducto,
  OperacionEstanque,
  ProductoQuimico,
  RevisionEquipo,
  TipoEquipo,
  UnidadProducto,
} from "@/lib/types";

function parseNum(value: string): number | null {
  if (value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

const BOTON_AGREGAR =
  "w-full rounded-xl border border-dashed border-[var(--accent)] py-2 text-sm font-medium text-[var(--accent)]";

function Opciones<T extends string>({ labels }: { labels: Record<T, string> }) {
  return (
    <>
      <option value="">Seleccionar</option>
      {(Object.keys(labels) as T[]).map((k) => (
        <option key={k} value={k}>
          {labels[k]}
        </option>
      ))}
    </>
  );
}

export function OperacionEstanqueForm({
  value,
  onChange,
}: {
  value: OperacionEstanque;
  onChange: (op: OperacionEstanque) => void;
}) {
  const set = (partial: Partial<OperacionEstanque>) => onChange({ ...value, ...partial });

  const setProducto = (id: string, partial: Partial<ProductoQuimico>) =>
    set({ productos: value.productos.map((p) => (p.id === id ? { ...p, ...partial } : p)) });
  const setEquipo = (id: string, partial: Partial<Equipo>) =>
    set({ equipos: value.equipos.map((e) => (e.id === id ? { ...e, ...partial } : e)) });

  const franja = (key: "franjaSemana" | "franjaFinDeSemana", label: string) => (
    <Field label={label}>
      <div className="grid grid-cols-2 gap-2">
        {(["inicio", "fin"] as (keyof FranjaOcupacion)[]).map((k) => (
          <TextInput
            key={k}
            type="time"
            aria-label={`${label} ${k}`}
            value={value[key][k]}
            onChange={(e) => set({ [key]: { ...value[key], [k]: e.target.value } })}
          />
        ))}
      </div>
    </Field>
  );

  return (
    <>
      <SectionCard
        title="Operación del estanque"
        description="Se llena una vez por estanque. Sin estos datos el estanque no se activa."
      >
        <Field label="Desinfectante">
          <SelectInput
            value={value.desinfectante ?? ""}
            onChange={(e) => set({ desinfectante: (e.target.value || null) as OperacionEstanque["desinfectante"] })}
          >
            <Opciones labels={DESINFECTANTE_LABEL} />
          </SelectInput>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Tipo de filtro">
            <SelectInput
              value={value.tipoFiltro ?? ""}
              onChange={(e) => set({ tipoFiltro: (e.target.value || null) as OperacionEstanque["tipoFiltro"] })}
            >
              <Opciones labels={FILTRO_LABEL} />
            </SelectInput>
          </Field>
          <Field label="Presión normal del filtro (psi)" hint="Se avisa lavar el filtro a +10 psi">
            <NumberInput
              value={value.presionNormalPsi ?? ""}
              onChange={(e) => set({ presionNormalPsi: parseNum(e.target.value) })}
            />
          </Field>
          <Field label="Caudal de recirculación (L/min)">
            <NumberInput value={value.caudalLmin ?? ""} onChange={(e) => set({ caudalLmin: parseNum(e.target.value) })} />
          </Field>
          <Field label="Agua de reposición">
            <SelectInput
              value={value.metodoReposicion ?? ""}
              onChange={(e) =>
                set({ metodoReposicion: (e.target.value || null) as OperacionEstanque["metodoReposicion"] })
              }
            >
              <Opciones labels={REPOSICION_LABEL} />
            </SelectInput>
          </Field>
        </div>
        <div className="grid grid-cols-3 gap-3">
          {(
            [
              ["profundidadMin", "Prof. mínima (m)"],
              ["profundidadMedia", "Prof. media (m)"],
              ["profundidadMax", "Prof. máxima (m)"],
            ] as const
          ).map(([key, label]) => (
            <Field key={key} label={label}>
              <NumberInput value={value[key] ?? ""} onChange={(e) => set({ [key]: parseNum(e.target.value) })} />
            </Field>
          ))}
        </div>
        <p className="text-sm font-medium">Horario al público (lo maneja el operador)</p>
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
          {DIAS_SEMANA.map((dia, i) => {
            const abierto = value.diasAbiertos[i];
            return (
              <button
                key={dia}
                type="button"
                aria-pressed={abierto}
                onClick={() => set({ diasAbiertos: value.diasAbiertos.map((v, j) => (j === i ? !v : v)) })}
                className={`rounded-xl border px-2 py-2 text-xs font-semibold ${abierto ? "border-[var(--accent)] bg-[var(--accent)] text-white" : "border-[var(--border)] text-[var(--muted)]"}`}
              >
                {dia.slice(0, 3)}
                <span className="block font-normal">{abierto ? "Abre" : "Cerrado"}</span>
              </button>
            );
          })}
        </div>
        <Field label="Hora de apertura al público" hint="El inicio guardado después de esta hora queda marcado como tardío.">
          <TextInput type="time" value={value.horaApertura} onChange={(e) => set({ horaApertura: e.target.value })} />
        </Field>
        <p className="text-sm font-medium">Franja de máxima ocupación (ventana del cierre)</p>
        {franja("franjaSemana", "Lunes a viernes")}
        {franja("franjaFinDeSemana", "Fines de semana y festivos")}
        <ToggleRow label="Tiene lavapiés" checked={value.tieneLavapies} onChange={(v) => set({ tieneLavapies: v })} />
        <ToggleRow
          label="Tiene atracciones acuáticas"
          checked={value.tieneAtracciones}
          onChange={(v) => set({ tieneAtracciones: v })}
        />
      </SectionCard>

      <SectionCard
        title="Dispositivos de seguridad instalados"
        description="Solo los marcados salen en la revisión diaria."
      >
        {DISPOSITIVOS_SEGURIDAD.map((d) => (
          <ToggleRow
            key={d.id}
            label={d.label}
            checked={value.dispositivosInstalados.includes(d.id)}
            onChange={(v) =>
              set({
                dispositivosInstalados: v
                  ? [...value.dispositivosInstalados, d.id]
                  : value.dispositivosInstalados.filter((id) => id !== d.id),
              })
            }
          />
        ))}
      </SectionCard>

      <SectionCard
        title="Productos químicos"
        description="Lista del operador para registrar lo aplicado. El desinfectante aparece primero."
      >
        {value.productos.map((p) => (
          <div key={p.id} className="space-y-2 rounded-xl border border-[var(--border)] p-3">
            <Field label="Nombre">
              <TextInput value={p.nombre} onChange={(e) => setProducto(p.id, { nombre: e.target.value })} />
            </Field>
            <div className="grid grid-cols-3 gap-2">
              <Field label="Función">
                <SelectInput
                  value={p.funcion}
                  onChange={(e) => setProducto(p.id, { funcion: e.target.value as FuncionProducto })}
                >
                  {(Object.keys(FUNCION_PRODUCTO_LABEL) as FuncionProducto[]).map((f) => (
                    <option key={f} value={f}>
                      {FUNCION_PRODUCTO_LABEL[f]}
                    </option>
                  ))}
                </SelectInput>
              </Field>
              <Field label="Unidad">
                <SelectInput
                  value={p.unidad}
                  onChange={(e) => setProducto(p.id, { unidad: e.target.value as UnidadProducto })}
                >
                  {(["kg", "g", "L", "mL", "pastillas"] as UnidadProducto[]).map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </SelectInput>
              </Field>
              <Field label="Concentración (%)">
                <NumberInput
                  value={p.concentracion ?? ""}
                  onChange={(e) => setProducto(p.id, { concentracion: parseNum(e.target.value) })}
                />
              </Field>
            </div>
            <button
              type="button"
              className="text-sm text-[var(--alert)]"
              onClick={() => set({ productos: value.productos.filter((x) => x.id !== p.id) })}
            >
              Eliminar producto
            </button>
          </div>
        ))}
        <button
          type="button"
          className={BOTON_AGREGAR}
          onClick={() =>
            set({
              productos: [
                ...value.productos,
                {
                  id: crypto.randomUUID(),
                  nombre: "",
                  funcion: value.productos.some((p) => p.funcion === "desinfectante") ? "otro" : "desinfectante",
                  unidad: "kg",
                  concentracion: null,
                },
              ],
            })
          }
        >
          + Agregar producto
        </button>
      </SectionCard>

      <SectionCard
        title="Equipos del estanque"
        description="La revisión periódica viene sugerida por tipo y se puede cambiar."
      >
        {value.equipos.map((eq) => (
          <div key={eq.id} className="space-y-2 rounded-xl border border-[var(--border)] p-3">
            <div className="grid grid-cols-2 gap-2">
              <Field label="Tipo">
                <SelectInput
                  value={eq.tipo}
                  onChange={(e) => {
                    const tipo = e.target.value as TipoEquipo;
                    setEquipo(eq.id, { tipo, revision: REVISION_SUGERIDA[tipo] });
                  }}
                >
                  {(Object.keys(TIPO_EQUIPO_LABEL) as TipoEquipo[]).map((t) => (
                    <option key={t} value={t}>
                      {TIPO_EQUIPO_LABEL[t]}
                    </option>
                  ))}
                </SelectInput>
              </Field>
              <Field label="Nombre o descripción">
                <TextInput value={eq.nombre} onChange={(e) => setEquipo(eq.id, { nombre: e.target.value })} />
              </Field>
              <Field label="Marca y modelo (opcional)">
                <TextInput
                  value={eq.marcaModelo}
                  onChange={(e) => setEquipo(eq.id, { marcaModelo: e.target.value })}
                />
              </Field>
              <Field label="Potencia">
                <div className="flex gap-2">
                  <NumberInput
                    value={eq.potencia ?? ""}
                    onChange={(e) => setEquipo(eq.id, { potencia: parseNum(e.target.value) })}
                  />
                  <SelectInput
                    className="w-24"
                    aria-label="Unidad de potencia"
                    value={eq.potenciaUnidad}
                    onChange={(e) => setEquipo(eq.id, { potenciaUnidad: e.target.value as Equipo["potenciaUnidad"] })}
                  >
                    <option value="HP">HP</option>
                    <option value="kW">kW</option>
                  </SelectInput>
                </div>
              </Field>
              <Field label="Revisión periódica">
                <SelectInput
                  value={eq.revision}
                  onChange={(e) => setEquipo(eq.id, { revision: e.target.value as RevisionEquipo })}
                >
                  <option value="semanal">Semanal</option>
                  <option value="mensual">Mensual</option>
                  <option value="trimestral">Trimestral</option>
                  <option value="ninguna">Ninguna</option>
                </SelectInput>
              </Field>
            </div>
            <ToggleRow
              label="Registra horas de operación (el cierre las pide)"
              checked={eq.registraHoras}
              onChange={(v) => setEquipo(eq.id, { registraHoras: v })}
            />
            <button
              type="button"
              className="text-sm text-[var(--alert)]"
              onClick={() => set({ equipos: value.equipos.filter((x) => x.id !== eq.id) })}
            >
              Eliminar equipo
            </button>
          </div>
        ))}
        <button
          type="button"
          className={BOTON_AGREGAR}
          onClick={() => set({ equipos: [...value.equipos, nuevoEquipo("otro", "")] })}
        >
          + Agregar equipo
        </button>
      </SectionCard>
    </>
  );
}
