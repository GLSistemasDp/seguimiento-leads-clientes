"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { Icono } from "@/components/ui/Icono";
import { Selector } from "@/components/ui/Selector";
import type { FiltrosAltas as ValoresFiltros } from "@/lib/solicitudes/filtros";
import type { Vista } from "@/lib/solicitudes/presentacion";

export function FiltrosAltas({ filtros, opciones, vista }: {
  filtros: ValoresFiltros;
  opciones: { actividad: Record<string, string>; situacionBcra: Record<string, string> };
  vista: Vista;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [navegando, startTransition] = useTransition();

  function navegar(cambios: Partial<Record<keyof ValoresFiltros, string>>) {
    const params = new URLSearchParams(searchParams.toString());
    for (const [clave, valor] of Object.entries(cambios)) {
      if (valor) params.set(clave, valor);
      else params.delete(clave);
    }
    // Pendiente es la vista de entrada; aprobado o rechazado, el historial filtrado.
    if ("estado" in cambios) {
      if (cambios.estado === "PENDIENTE" || cambios.estado === "") params.delete("estado");
      params.set("vista", cambios.estado === "PENDIENTE" || (cambios.estado === "" && vista === "pendientes") ? "pendientes" : "historial");
    }
    params.delete("pagina");
    const query = params.toString();
    startTransition(() => router.push(query ? `${pathname}?${query}` : pathname, { scroll: false }));
  }

  return (
    <section aria-label="Filtros de solicitudes" aria-busy={navegando} className="rounded-2xl border border-slate-200 bg-white p-4">
      <fieldset disabled={navegando} className="flex min-w-0 flex-wrap items-end gap-3 disabled:opacity-60">
        <legend className="mb-3 text-sm font-semibold text-slate-900">Filtrar solicitudes</legend>
        <div className="grid min-w-0 flex-1 gap-3 md:grid-cols-3">
          <div className="space-y-1">
            <p aria-hidden="true" className="text-xs font-medium text-slate-600">Actividad</p>
            <Selector
              icono="lista"
              etiqueta="Actividad"
              valor={filtros.actividad}
              opciones={opciones.actividad}
              onCambiar={(valor) => navegar({ actividad: valor })}
            />
          </div>
          <div className="space-y-1">
            <p aria-hidden="true" className="text-xs font-medium text-slate-600">Situación BCRA</p>
            <Selector
              icono="escudo"
              etiqueta="Situación BCRA"
              valor={filtros.situacionBcra}
              opciones={opciones.situacionBcra}
              onCambiar={(valor) => navegar({ situacionBcra: valor })}
            />
          </div>
          <div className="space-y-1">
            <p aria-hidden="true" className="text-xs font-medium text-slate-600">Estado</p>
            <Selector
              icono="orden"
              etiqueta="Estado"
              valor={vista === "pendientes" ? "PENDIENTE" : filtros.estado === "APROBADO" || filtros.estado === "RECHAZADO" ? filtros.estado : ""}
              opciones={{
                PENDIENTE: "Pendientes",
                "": "Historial: aprobadas y rechazadas",
                APROBADO: "Aprobadas",
                RECHAZADO: "Rechazadas",
              }}
              onCambiar={(valor) => navegar({ estado: valor })}
            />
          </div>
        </div>
        <button
          type="button"
          onClick={() => navegar({ actividad: "", situacionBcra: "", estado: "PENDIENTE" })}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50"
        >
          <Icono nombre="restablecer" />
          Limpiar filtros
        </button>
      </fieldset>
    </section>
  );
}
