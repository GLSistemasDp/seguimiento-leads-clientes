"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { cambiarEstado } from "@/components/solicitudes/cambiar-estado";
import type { DatosRechazo } from "@/components/solicitudes/cambiar-estado";
import { ModalAprobacion } from "@/components/solicitudes/ModalAprobacion";
import type { Aprobable } from "@/components/solicitudes/ModalAprobacion";
import { ModalDecision, requiereConfirmacion } from "@/components/solicitudes/ModalDecision";
import { DocumentacionAlta } from "@/components/solicitudes/DocumentacionAlta";
import { etiquetaEstado } from "@/components/solicitudes/EstadoBadge";
import { SolicitudRow } from "@/components/solicitudes/SolicitudRow";
import type { FilaSolicitud } from "@/components/solicitudes/SolicitudRow";
import { Icono } from "@/components/ui/Icono";
import { useToast } from "@/components/ui/Toast";
import type { Vista } from "@/lib/solicitudes/presentacion";
import type { Estado } from "@/types/solicitud";

type Pendiente = {
  solicitud: FilaSolicitud;
  nuevoEstado: Estado;
};

const COLUMNAS = ["Solicitante", "Contacto", "Nosis", "Actividad", "Estado", "Acciones"] as const;

export function SolicitudesTable({ solicitudes, vista, filtrando = false }: {
  solicitudes: readonly FilaSolicitud[];
  vista: Vista;
  filtrando?: boolean;
}) {
  const router = useRouter();
  const { mostrar } = useToast();
  const [pendiente, setPendiente] = useState<Pendiente | null>(null);
  const [guardandoId, setGuardandoId] = useState<string | null>(null);
  const [seleccion, setSeleccion] = useState<ReadonlySet<string>>(new Set());
  /** Las que se estan por aprobar (popup con las preguntas); null = cerrado. */
  const [aprobando, setAprobando] = useState<readonly Aprobable[] | null>(null);
  const aprobandoLote = aprobando !== null;
  /** Por id, para que el visor muestre el estado nuevo despues de aprobar o rechazar. */
  const [viendoId, setViendoId] = useState<string | null>(null);
  const viendo = solicitudes.find((solicitud) => solicitud.id === viendoId) ?? null;
  const [, startTransition] = useTransition();
  const casillaTodas = useRef<HTMLInputElement>(null);

  const seleccionadas = solicitudes.filter((solicitud) => seleccion.has(solicitud.id));
  const todasMarcadas = solicitudes.length > 0 && seleccionadas.length === solicitudes.length;
  const aAprobar = seleccionadas.filter((solicitud) => solicitud.estado !== "APROBADO");

  useEffect(() => {
    if (casillaTodas.current) {
      casillaTodas.current.indeterminate = seleccionadas.length > 0 && !todasMarcadas;
    }
  }, [seleccionadas.length, todasMarcadas]);

  function alternar(id: string) {
    setSeleccion((previa) => {
      const nueva = new Set(previa);
      if (nueva.has(id)) nueva.delete(id);
      else nueva.add(id);
      return nueva;
    });
  }

  function alternarTodas() {
    setSeleccion(todasMarcadas ? new Set() : new Set(solicitudes.map((solicitud) => solicitud.id)));
  }

  async function aplicar(solicitud: FilaSolicitud, nuevoEstado: Estado, rechazo?: DatosRechazo) {
    setGuardandoId(solicitud.id);
    const resultado = await cambiarEstado(solicitud.id, nuevoEstado, rechazo);
    setGuardandoId(null);

    if (!resultado.ok) {
      mostrar(`No se pudo actualizar: ${resultado.error}`, "error");
      return;
    }
    mostrar(`${solicitud.nombre} quedo como ${etiquetaEstado(nuevoEstado).toLowerCase()}.`, "exito");
    startTransition(() => router.refresh());
  }

  /** Despues de aprobar (una o varias): se limpia la seleccion y se recarga la lista. */
  function terminarAprobacion() {
    setAprobando(null);
    setSeleccion(new Set());
    startTransition(() => router.refresh());
  }

  /**
   * Aprobar abre el popup de aprobacion (USUARIO, vendedor y usuario web).
   * Rechazar siempre pide el motivo, y pisar una decision ya tomada pide
   * confirmacion; volver a pendiente una decidida tambien.
   */
  function pedirCambio(solicitud: FilaSolicitud, nuevoEstado: Estado) {
    if (nuevoEstado === "APROBADO") {
      setViendoId(null);
      setAprobando([solicitud]);
      return;
    }
    if (!requiereConfirmacion(solicitud.estado, nuevoEstado)) {
      void aplicar(solicitud, nuevoEstado);
      return;
    }
    setPendiente({ solicitud, nuevoEstado });
  }

  if (solicitudes.length === 0) {
    return (
      <div className="p-12 text-center">
        <p className="text-sm text-slate-600">
          {filtrando
            ? "No hay solicitudes que coincidan con los filtros."
            : vista === "pendientes"
              ? "No hay solicitudes pendientes: está todo al día."
              : vista === "historial"
                ? "Todavía no se decidió ninguna solicitud."
                : "Todavía no hay solicitudes de alta."}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          {filtrando
            ? "Probá con otra combinación o limpiá los filtros."
            : vista === "historial"
              ? "Las aprobadas y rechazadas aparecen acá, con la fecha y el motivo."
              : "Las nuevas llegan desde el formulario de alta o importando un Excel."}
        </p>
      </div>
    );
  }

  return (
    <>
      {solicitudes.some((solicitud) => solicitud.nosis?.origen === "ejemplo") ? (
        <p className="flex items-center gap-2 border-b border-amber-200 bg-amber-50 px-5 py-2 text-xs text-amber-900">
          <Icono nombre="alerta" className="size-3.5 shrink-0" />
          <span>
            <strong>Datos de Nosis de ejemplo:</strong> los valores sin una referencia guardada son ficticios hasta conectar la API.
            Verificá la información en Nosis Manager antes de decidir.
          </span>
        </p>
      ) : null}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1120px] table-fixed border-collapse">
          <colgroup>
            <col className="w-12" />
            <col className="w-[19%]" />
            <col className="w-[18%]" />
            <col className="w-[21%]" />
            <col />
            <col className="w-36" />
            <col className="w-36" />
          </colgroup>
          <thead>
            <tr className="border-b border-slate-200 bg-blue-50/50 text-left">
              <th className="py-3 pr-2 pl-5">
                <input
                  ref={casillaTodas}
                  type="checkbox"
                  checked={todasMarcadas}
                  onChange={alternarTodas}
                  aria-label="Seleccionar todas las de esta pagina"
                  className="size-4 cursor-pointer rounded border-slate-300 accent-blue-700"
                />
              </th>
              {COLUMNAS.map((columna) => (
                <th
                  key={columna}
                  className="px-3 py-3 text-xs font-semibold tracking-wide text-slate-600 uppercase last:pr-5"
                >
                  {columna}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {solicitudes.map((solicitud) => (
              <SolicitudRow
                key={solicitud.id}
                solicitud={solicitud}
                guardando={guardandoId === solicitud.id || aprobandoLote}
                seleccionada={seleccion.has(solicitud.id)}
                onSeleccionar={alternar}
                onPedirCambio={pedirCambio}
                onVerDocumentacion={(fila) => setViendoId(fila.id)}
              />
            ))}
          </tbody>
        </table>
      </div>

      <DocumentacionAlta
        solicitud={viendo}
        guardando={guardandoId === viendoId || aprobandoLote}
        onCerrar={() => setViendoId(null)}
        onPedirCambio={pedirCambio}
      />

      {seleccionadas.length > 0 ? (
        <div className="fixed bottom-6 left-1/2 z-40 w-[min(56rem,calc(100%-2rem))] -translate-x-1/2">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-slate-800 px-5 py-4 text-white shadow-2xl">
            <div className="flex items-center gap-3">
              <span className="flex size-9 items-center justify-center rounded-full bg-blue-700">
                <Icono nombre="lista" className="size-4" />
              </span>
              <div className="text-sm leading-snug">
                <p className="font-medium">
                  {seleccionadas.length}{" "}
                  {seleccionadas.length === 1 ? "solicitud seleccionada" : "solicitudes seleccionadas"}
                </p>
                <p className="text-slate-300">
                  {aAprobar.length > 0
                    ? `${aAprobar.length} lista${aAprobar.length === 1 ? "" : "s"} para aprobar`
                    : "Todas ya estan aprobadas"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSeleccion(new Set())}
                className="rounded-lg p-2 text-slate-300 hover:bg-slate-700 hover:text-white"
                aria-label="Limpiar seleccion"
              >
                <Icono nombre="cerrar" />
              </button>
              <button
                type="button"
                disabled={aAprobar.length === 0 || aprobandoLote}
                onClick={() => setAprobando(aAprobar)}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium hover:bg-blue-600 disabled:cursor-not-allowed disabled:bg-slate-600 disabled:text-slate-300"
              >
                {aprobandoLote ? "Aprobando…" : "Aprobar seleccion"}
                <Icono nombre="flecha" />
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <ModalAprobacion solicitudes={aprobando} onCancelar={() => setAprobando(null)} onTerminado={terminarAprobacion} />

      <ModalDecision
        cambio={
          pendiente
            ? { nombre: pendiente.solicitud.nombre, estadoActual: pendiente.solicitud.estado, nuevoEstado: pendiente.nuevoEstado }
            : null
        }
        onCancelar={() => setPendiente(null)}
        onConfirmar={(rechazo) => {
          if (!pendiente) return;
          const { solicitud, nuevoEstado } = pendiente;
          setPendiente(null);
          void aplicar(solicitud, nuevoEstado, rechazo);
        }}
      />
    </>
  );
}
