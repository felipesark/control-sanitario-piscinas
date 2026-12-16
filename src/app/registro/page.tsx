"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { RegistroForm, type Flujo } from "@/components/RegistroForm";
import { useAppData } from "@/hooks/useAppData";
import { getInstalacionActiva } from "@/lib/instalaciones";
import { formatFechaHoy } from "@/lib/storage";
import { personasQueFirman } from "@/lib/estado-estanque";

const FLUJOS: Flujo[] = ["inicio", "cierre", "verificacion"];

function RegistroContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const fecha = searchParams.get("fecha") || formatFechaHoy();
  const pedido = searchParams.get("fase") as Flujo | null;
  const { data } = useAppData();

  if (!data) {
    return <div className="p-6 text-sm text-[var(--muted)]">Cargando...</div>;
  }

  const instalacion =
    data.instalaciones.find((i) => i.id === searchParams.get("estanque")) ?? getInstalacionActiva(data);

  return (
    <RegistroForm
      key={`${instalacion.id}-${fecha}-${pedido ?? ""}`}
      fecha={fecha}
      instalacion={instalacion}
      catalogoRangos={data.rangosCatalogo}
      personas={personasQueFirman(data.establecimiento)}
      flujoPedido={pedido && FLUJOS.includes(pedido) ? pedido : undefined}
      onSalir={() => router.push("/")}
    />
  );
}

export default function RegistroPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm">Cargando...</div>}>
      <RegistroContent />
    </Suspense>
  );
}
