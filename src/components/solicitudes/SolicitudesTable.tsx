"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { cambiarEstado } from "@/components/solicitudes/cambiar-estado";
import type { DatosRechazo } from "@/components/solicitudes/cambiar-estado";
import { ModalDecision, requiereConfirmacion } from "@/components/solicitudes/ModalDecision";
import { DocumentacionAlta } from "@/components/solicitudes/DocumentacionAlta";
import { etiquetaEstado } from "@/components/solicitudes/EstadoBadge";
import { SolicitudRow } from "@/components/solicitudes/SolicitudRow";
import type { FilaSolicitud } from "@/components/solicitudes/SolicitudRow";
import { Button } from "@/components/ui/Button";
import { Icono } from "@/components/ui/Icono";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import type { Vista } from "@/lib/solicitudes/presentacion";
import { SITUACIONES_BCRA } from "@/lib/solicitudes/nosis";
import { formatearFechaHora } from "@/lib/utils/dates";
import type { Estado } from "@/types/solicitud";

type Pendiente = {
  solicitud: FilaSolicitud;
  nuevoEstado: Estado;
};

const COLUMNAS = [
  ["Razón social", "CUIT · Nosis"],
  ["Email", "Teléfono · web"],
  ["Situación BCRA", "Facturación · cheques · score"],
  ["Actividad", "Empleados"],
  ["Estado", "Fecha"],
  ["Acciones", ""],
] as const;

/** Escapa un valor para CSV con `;`, que es lo que Excel en es-AR abre directo. */
function celdaCsv(valor: string): string {
  return /[";\n]/.test(valor) ? `"${valor.replace(/"/g, '""')}"` : valor;
}

function exportarCsv(filas: readonly FilaSolicitud[]) {
  const encabezados = [
    "Fecha", "Razon social", "CUIT", "Email", "Telefono", "Pagina web", "Situacion BCRA", "Facturacion anual", "Cheques rechazados",
    "Score", "Actividad", "Empleados", "Puntaje", "Aptitud", "Estado", "Fecha decision", "Motivo de rechazo", "Datos de Nosis",
  ];
  const lineas = filas.map((fila) =>
    [
      formatearFechaHora(fila.fechaImportacion),
      fila.nombre,
      fila.cuit,
      fila.email,
      fila.nosis?.telefono ?? "",
      fila.nosis?.web ?? "",
      fila.nosis ? `${fila.nosis.situacionBcra} - ${SITUACIONES_BCRA[fila.nosis.situacionBcra]}` : "",
      fila.nosis ? String(fila.nosis.facturacionAnual) : "",
      fila.nosis ? String(fila.nosis.chequesRechazados.cantidad) : "",
      fila.nosis ? String(fila.nosis.score) : "",
      fila.nosis?.actividad ?? fila.rubro,
      fila.nosis ? String(fila.nosis.empleados) : "",
      String(fila.evaluacion.puntaje),
      fila.evaluacion.resumen,
      etiquetaEstado(fila.estado),
      fila.fechaDecision ? formatearFechaHora(fila.fechaDecision) : "",
      fila.motivoRechazo ?? "",
      fila.nosis ? (fila.nosis.origen === "ejemplo" ? "Ejemplo (sin conexion a Nosis)" : "Nosis") : "",
    ]
      .map(celdaCsv)
      .join(";"),
  );
  // El BOM hace que Excel lea los acentos como UTF-8.
  const contenido = "﻿" + [encabezados.join(";"), ...lineas].join("\r\n");
  const url = URL.createObjectURL(new Blob([contenido], { type: "text/csv;charset=utf-8" }));
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = `lote-solicitudes-${new Date().toISOString().slice(0, 10)}.csv`;
  enlace.click();
  URL.revokeObjectURL(url);
}

export function SolicitudesTable({ solicitudes, vista }: { solicitudes: readonly FilaSolicitud[]; vista: Vista }) {
  const router = useRouter();
  const { mostrar } = useToast();
  const [pendiente, setPendiente] = useState<Pendiente | null>(null);
  const [guardandoId, setGuardandoId] = useState<string | null>(null);
  const [seleccion, setSeleccion] = useState<ReadonlySet<string>>(new Set());
  const [confirmarLote, setConfirmarLote] = useState(false);
  const [aprobandoLote, setAprobandoLote] = useState(false);
  /** Por id, para que el visor muestre el estado nuevo despues de aprobar o rechazar. */
  const [viendoId, setViendoId] = useState<string | null>(null);
  const viendo = solicitudes.find((solicitud) => solicitud.id === viendoId) ?? null;
  const [, startTransition] = useTransition();
  const casillaTodas = useRef<HTMLInputElement>(null);

  const seleccionadas = solicitudes.filter((solicitud) => seleccion.has(solicitud.id));
  const todasMarcadas = solicitudes.length > 0 && seleccionadas.length === solicitudes.length;
  const aAprobar = seleccionadas.filter((solicitud) => solicitud.estado !== "APROBADO");
  const yaRechazadas = aAprobar.filter((solicitud) => solicitud.estado === "RECHAZADO").length;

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

  /**
   * Aprueba una por una: Sheets no tiene escritura en lote y asi un error en
   * una fila no frena al resto.
   */
  async function aprobarSeleccion() {
    setAprobandoLote(true);
    let fallidas = 0;
    for (const solicitud of aAprobar) {
      const resultado = await cambiarEstado(solicitud.id, "APROBADO");
      if (!resultado.ok) fallidas += 1;
    }
    setAprobandoLote(false);
    setSeleccion(new Set());

    const aprobadas = aAprobar.length - fallidas;
    if (fallidas > 0) {
      mostrar(`Se aprobaron ${aprobadas}; ${fallidas} no se pudieron actualizar.`, "error");
    } else {
      mostrar(`Se aprobaron ${aprobadas} solicitudes.`, "exito");
    }
    startTransition(() => router.refresh());
  }

  /**
   * Rechazar siempre pide el motivo, y pisar una decision ya tomada pide
   * confirmacion; aprobar una pendiente se aplica directo.
   */
  function pedirCambio(solicitud: FilaSolicitud, nuevoEstado: Estado) {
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
          {vista === "pendientes" ? "No hay solicitudes pendientes: está todo al día." : "Todavía no se decidió ninguna solicitud."}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          {vista === "pendientes"
            ? "Las nuevas llegan desde el formulario de alta o importando un Excel."
            : "Las aprobadas y rechazadas aparecen acá, con la fecha y el motivo."}
        </p>
      </div>
    );
  }

  const deEjemplo = solicitudes.some((solicitud) => solicitud.nosis?.origen === "ejemplo");
  return (
    <>
      {deEjemplo ? (
        <p className="flex items-center gap-2 border-b border-amber-200 bg-amber-50 px-5 py-2 text-xs text-amber-900">
          <Icono nombre="alerta" className="size-3.5 shrink-0" />
          <span>
            <strong>Datos de Nosis de ejemplo:</strong> situación BCRA, facturación, cheques, score, actividad, empleados y web son ficticios hasta
            conectar la API. No los uses para decidir: verificá en Nosis Manager.
          </span>
        </p>
      ) : null}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[68rem] table-fixed border-collapse">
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
              {COLUMNAS.map(([principal, secundaria]) => (
                <th key={principal} className="px-3 py-3 align-bottom last:pr-5">
                  <span className="block text-xs font-semibold tracking-wide text-slate-600 uppercase">{principal}</span>
                  {secundaria ? <span className="block text-[11px] font-normal text-slate-500">{secundaria}</span> : null}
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
                onClick={() => exportarCsv(seleccionadas)}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-500 px-4 py-2 text-sm font-medium hover:bg-slate-700"
              >
                <Icono nombre="descargar" />
                Exportar lote
              </button>
              <button
                type="button"
                disabled={aAprobar.length === 0 || aprobandoLote}
                onClick={() => setConfirmarLote(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium hover:bg-blue-600 disabled:cursor-not-allowed disabled:bg-slate-600 disabled:text-slate-300"
              >
                {aprobandoLote ? "Aprobando…" : "Aprobar seleccion"}
                <Icono nombre="flecha" />
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <Modal
        abierto={confirmarLote}
        titulo="Aprobar seleccion"
        onCerrar={() => setConfirmarLote(false)}
        acciones={
          <>
            <Button variante="secundario" onClick={() => setConfirmarLote(false)}>
              Cancelar
            </Button>
            <Button
              onClick={() => {
                setConfirmarLote(false);
                void aprobarSeleccion();
              }}
            >
              Si, aprobar {aAprobar.length}
            </Button>
          </>
        }
      >
        <p>
          Se van a aprobar <strong>{aAprobar.length}</strong> solicitudes.
          {yaRechazadas > 0
            ? ` ${yaRechazadas} de ellas figuraban como rechazadas y van a cambiar de estado.`
            : null}
        </p>
      </Modal>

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
