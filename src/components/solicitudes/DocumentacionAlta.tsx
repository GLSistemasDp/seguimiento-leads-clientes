"use client";

import { useMemo, useState } from "react";
import { EstadoBadge } from "@/components/solicitudes/EstadoBadge";
import { DescargasAlta } from "@/components/solicitudes/DescargasAlta";
import { PanelEvaluacion } from "@/components/solicitudes/Evaluacion";
import type { FilaSolicitud } from "@/components/solicitudes/SolicitudRow";
import { Button } from "@/components/ui/Button";
import { Icono } from "@/components/ui/Icono";
import { Modal } from "@/components/ui/Modal";
import { separarDocumentos } from "@/lib/solicitudes/documentos";
import { formatearFechaHora } from "@/lib/utils/dates";
import type { Estado } from "@/types/solicitud";

export type DocumentacionAltaProps = {
  solicitud: FilaSolicitud | null;
  guardando: boolean;
  onCerrar: () => void;
  onPedirCambio: (solicitud: FilaSolicitud, estado: Estado) => void;
};

/**
 * Todo lo que cargo la empresa en el formulario de alta: datos y archivos
 * adjuntos con vista previa, y los botones para decidir sin salir del visor.
 */
export function DocumentacionAlta({ solicitud, guardando, onCerrar, onPedirCambio }: DocumentacionAltaProps) {
  const [seleccionado, setSeleccionado] = useState(0);
  const [idPrevio, setIdPrevio] = useState<string | null>(null);
  const { documentos, textos } = useMemo(
    () => separarDocumentos(solicitud?.datos ?? {}),
    [solicitud],
  );

  // Al abrir otra solicitud se vuelve al primer documento.
  if ((solicitud?.id ?? null) !== idPrevio) {
    setIdPrevio(solicitud?.id ?? null);
    setSeleccionado(0);
  }

  if (!solicitud) return null;
  const actual = documentos[seleccionado];

  return (
    <Modal
      abierto
      ancho="xl"
      titulo={`Documentacion del alta · ${solicitud.nombre}`}
      onCerrar={onCerrar}
      acciones={
        <>
          <Button variante="secundario" onClick={onCerrar}>
            Cerrar
          </Button>
          <DescargasAlta id={solicitud.id} />
          <Button
            variante="peligro"
            disabled={guardando || solicitud.estado === "RECHAZADO"}
            onClick={() => onPedirCambio(solicitud, "RECHAZADO")}
          >
            <Icono nombre="cruz" className="size-3.5" />
            Rechazar
          </Button>
          <Button
            disabled={guardando || solicitud.estado === "APROBADO"}
            onClick={() => onPedirCambio(solicitud, "APROBADO")}
          >
            <Icono nombre="check" className="size-3.5" />
            Aprobar
          </Button>
        </>
      }
    >
      <div className="grid gap-5 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <aside className="flex flex-col gap-4">
          <PanelEvaluacion evaluacion={solicitud.evaluacion} cuit={solicitud.cuit} />
          <div className="rounded-lg border border-slate-200 p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Solicitud</p>
              <EstadoBadge estado={solicitud.estado} />
            </div>
            <dl className="mt-2 flex flex-col gap-1.5 text-sm">
              <div>
                <dt className="text-xs text-slate-500">Mail</dt>
                <dd className="font-mono text-xs break-all text-blue-700">{solicitud.email}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Ingreso</dt>
                <dd className="text-slate-900">{formatearFechaHora(solicitud.fechaImportacion)}</dd>
              </div>
              {solicitud.motivoRechazo ? (
                <div>
                  <dt className="text-xs text-slate-500">Motivo de rechazo</dt>
                  <dd className="font-medium text-red-700">{solicitud.motivoRechazo}</dd>
                </div>
              ) : null}
              {textos.map((dato) => (
                <div key={dato.campo}>
                  <dt className="text-xs text-slate-500">{dato.campo}</dt>
                  <dd className="break-words text-slate-900">{dato.valor}</dd>
                </div>
              ))}
            </dl>
          </div>

        </aside>

        <section className="flex min-h-[28rem] flex-col overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
          {actual ? (
            <>
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2">
                {/* Desplegable con toda la documentacion adjunta. */}
                <label className="relative flex min-w-0 items-center">
                  <span className="sr-only">Documento a ver</span>
                  <Icono nombre="documento" className="pointer-events-none absolute left-2.5 size-4 text-blue-700" />
                  <select
                    value={seleccionado}
                    onChange={(evento) => setSeleccionado(Number(evento.target.value))}
                    className="min-w-0 cursor-pointer appearance-none rounded-lg border border-slate-300 bg-white py-1.5 pr-8 pl-8 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 sm:w-80"
                  >
                    {documentos.map((documento, indice) => (
                      <option key={`${documento.campo}-${documento.url}`} value={indice}>
                        {documento.campo} ({indice + 1} de {documentos.length})
                      </option>
                    ))}
                  </select>
                  <Icono nombre="abajo" className="pointer-events-none absolute right-2.5 size-4 text-slate-500" />
                </label>
                <a
                  href={actual.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50"
                >
                  Abrir en otra pestaña
                  <Icono nombre="externo" className="size-3.5" />
                </a>
              </div>
              {actual.vistaPrevia === null ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-sm text-slate-600">
                  <Icono nombre="documento" className="size-8 text-slate-400" />
                  Este archivo no tiene vista previa. Abrilo en otra pestaña para revisarlo.
                </div>
              ) : actual.tipo === "imagen" ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={actual.vistaPrevia} alt={actual.nombre} className="m-auto max-h-[60vh] object-contain" />
              ) : (
                <iframe
                  key={actual.url}
                  src={actual.vistaPrevia}
                  title={actual.nombre}
                  className="min-h-[28rem] w-full flex-1 bg-white"
                />
              )}
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-sm text-red-700">
              <Icono nombre="documento" className="size-8 text-red-300" />
              La empresa no adjuntó documentación.
            </div>
          )}
        </section>
      </div>
    </Modal>
  );
}
