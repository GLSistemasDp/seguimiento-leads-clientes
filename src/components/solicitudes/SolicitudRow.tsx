"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { EstadoBadge } from "@/components/solicitudes/EstadoBadge";
import { BotonNosis } from "@/components/solicitudes/BotonNosis";
import type { Evaluacion } from "@/lib/solicitudes/evaluacion";
import { Icono } from "@/components/ui/Icono";
import { useToast } from "@/components/ui/Toast";
import { leerCampo, TEXTOS_SIN_INFORMAR_ALTA } from "@/lib/solicitudes/presentacion";
import { SITUACIONES_BCRA, montoCorto, semaforoBcra, semaforoScore } from "@/lib/solicitudes/nosis";
import type { DatosNosis, Semaforo, SituacionBcra } from "@/lib/solicitudes/nosis";
import type { Completitud } from "@/lib/solicitudes/presentacion";
import { formatearDiaCorto, formatearHora } from "@/lib/utils/dates";
import type { DatosSolicitud, Estado } from "@/types/solicitud";

export type FilaSolicitud = {
  id: string;
  nombre: string;
  email: string;
  estado: Estado;
  fechaImportacion: string | Date;
  cuit: string;
  cuitValido: boolean;
  rubro: string;
  situacionBcra: string;
  provincia: string;
  completitud: Completitud;
  /** Todo lo que cargo la empresa en el formulario, incluidos los links a adjuntos. */
  datos: DatosSolicitud;
  /** Cantidad de archivos adjuntos (links) en el formulario. */
  documentos: number;
  /** Puntaje de aptitud vigente (IA o reglas). */
  evaluacion: Evaluacion;
  /** Datos de Nosis (hoy de ejemplo); null si el CUIT no es valido. */
  nosis: DatosNosis | null;
  /** Cuando se decidio (null si esta pendiente). */
  fechaDecision: string | Date | null;
  /** Motivo elegido al rechazar (null si no se rechazo o fue antes del selector). */
  motivoRechazo: string | null;
  comentarioDecision: string;
  /** Si se aprobo con el popup: vendedor asignado, si es USUARIO y usuario web. */
  aprobacion: { esUsuario: boolean; vendedor: string; usuarioWeb: string | null } | null;
};

export type SolicitudRowProps = {
  solicitud: FilaSolicitud;
  /** true mientras hay una operacion en curso sobre esta fila. */
  guardando: boolean;
  seleccionada: boolean;
  onSeleccionar: (id: string) => void;
  onPedirCambio: (solicitud: FilaSolicitud, estado: Estado) => void;
  onVerDocumentacion: (solicitud: FilaSolicitud) => void;
};

const ACCION =
  "flex size-8 items-center justify-center rounded-lg border border-slate-200 bg-white transition-colors disabled:cursor-not-allowed disabled:border-slate-100 disabled:text-slate-300 disabled:hover:bg-white";

const COLOR: Record<Semaforo, string> = { verde: "text-emerald-700", ambar: "text-amber-700", rojo: "text-red-700" };

const entero = new Intl.NumberFormat("es-AR");

function urlPagina(pagina: string): string | null {
  if (!pagina) return null;
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(pagina) ? pagina : `https://${pagina.replace(/^\/\//, "")}`);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

/** Un dato chico con su etiqueta, para las columnas que juntan varios valores. */
function Linea({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <p className="flex items-baseline justify-between gap-2 text-xs">
      <span className="shrink-0 text-slate-500">{etiqueta}</span>
      <span className="min-w-0 truncate text-right">{children}</span>
    </p>
  );
}

export function SolicitudRow({
  solicitud,
  guardando,
  seleccionada,
  onSeleccionar,
  onPedirCambio,
  onVerDocumentacion,
}: SolicitudRowProps) {
  const router = useRouter();
  const { mostrar } = useToast();
  const descartada = solicitud.estado === "RECHAZADO";
  const { nosis } = solicitud;
  const sinDato = <span className="text-slate-400">—</span>;
  const telefono = leerCampo(solicitud.datos, "telefono") || nosis?.telefono || "";
  const pagina = leerCampo(solicitud.datos, "web") || nosis?.web || "";
  const enlacePagina = urlPagina(pagina);
  const numeroBcra = Number(solicitud.situacionBcra.match(/^([1-6])(?:\s*[·-].*)?$/)?.[1]);
  const colorBcra = Object.hasOwn(SITUACIONES_BCRA, numeroBcra)
    ? COLOR[semaforoBcra(numeroBcra as SituacionBcra)]
    : "text-slate-500";

  async function copiarTelefono() {
    try {
      await navigator.clipboard.writeText(telefono);
      mostrar("Teléfono copiado.", "exito");
    } catch {
      window.prompt("Copiá el teléfono:", telefono);
    }
  }

  return (
    <tr
      className={`cursor-pointer border-b border-slate-100 align-top transition-colors last:border-0 ${
        seleccionada ? "bg-blue-50/60" : "hover:bg-slate-50"
      }`}
      onClick={() => router.push(`/solicitudes/${solicitud.id}`)}
    >
      <td className="py-3.5 pr-2 pl-5" onClick={(evento) => evento.stopPropagation()}>
        <input
          type="checkbox"
          checked={seleccionada}
          onChange={() => onSeleccionar(solicitud.id)}
          aria-label={`Seleccionar ${solicitud.nombre}`}
          className="mt-0.5 size-4 cursor-pointer rounded border-slate-300 accent-blue-700"
        />
      </td>

      {/* Razon social, CUIT y acceso a Nosis */}
      <td className="px-3 py-3.5">
        <p className={`text-sm font-semibold ${descartada ? "text-red-600 line-through" : "text-slate-900"}`}>{solicitud.nombre}</p>
        <p className={`text-xs tabular-nums ${solicitud.cuitValido ? "text-slate-600" : "text-amber-700"}`}>
          {solicitud.cuitValido ? `CUIT ${solicitud.cuit}` : solicitud.cuit ? `CUIT inválido · ${solicitud.cuit}` : "Sin CUIT válido"}
        </p>
        {solicitud.cuitValido ? (
          <span className="mt-1 inline-flex" onClick={(evento) => evento.stopPropagation()}>
            <BotonNosis cuit={solicitud.cuit} compacto />
          </span>
        ) : null}
      </td>

      {/* Contacto */}
      <td className="px-3 py-3.5 text-xs" onClick={(evento) => evento.stopPropagation()}>
        <div className="flex flex-col items-start gap-1.5">
          {telefono ? (
            <button
              type="button"
              title={`Copiar teléfono: ${telefono}`}
              aria-label={`Copiar teléfono ${telefono}`}
              onClick={() => void copiarTelefono()}
              className="inline-flex max-w-full items-center gap-1.5 text-left text-blue-700 hover:underline"
            >
              <Icono nombre="copiar" className="size-3.5" />
              <span className="truncate">{telefono}</span>
            </button>
          ) : <span className="text-slate-400">Teléfono sin informar</span>}
          {solicitud.email ? (
            <a href={`mailto:${solicitud.email}`} title={`Enviar mail a ${solicitud.email}`} className="inline-flex max-w-full items-center gap-1.5 text-blue-700 hover:underline">
              <Icono nombre="mail" className="size-3.5" />
              <span className="truncate">{solicitud.email}</span>
            </a>
          ) : <span className="text-slate-400">Mail sin informar</span>}
          {enlacePagina ? (
            <a href={enlacePagina} target="_blank" rel="noopener noreferrer" title={`Abrir página web: ${pagina}`} className="inline-flex max-w-full items-center gap-1.5 text-blue-700 hover:underline">
              <Icono nombre="externo" className="size-3.5" />
              <span className="truncate">{pagina}</span>
            </a>
          ) : <span className="max-w-full truncate text-slate-400" title={pagina || undefined}>{pagina || "Página web sin informar"}</span>}
        </div>
      </td>

      {/* Riesgo crediticio (Nosis) */}
      <td className="px-3 py-3.5">
        <div className="mb-0.5">
          <Linea etiqueta="BCRA">
            <span className={`font-semibold ${colorBcra}`} title={solicitud.situacionBcra}>{solicitud.situacionBcra}</span>
          </Linea>
        </div>
        {nosis ? (
          <div className="flex flex-col gap-0.5">
            <Linea etiqueta="Facturación">
              <span className="text-slate-900 tabular-nums">{montoCorto(nosis.facturacionAnual)}</span>
            </Linea>
            <Linea etiqueta="Ch. rechazados">
              {nosis.chequesRechazados.cantidad > 0 ? (
                <span className="font-semibold text-red-700 tabular-nums" title={`Por ${montoCorto(nosis.chequesRechazados.monto)}`}>
                  {nosis.chequesRechazados.cantidad} · {montoCorto(nosis.chequesRechazados.monto)}
                </span>
              ) : (
                <span className="text-emerald-700">Sin cheques</span>
              )}
            </Linea>
            <Linea etiqueta="Score">
              <span className={`font-semibold tabular-nums ${COLOR[semaforoScore(nosis.score)]}`}>{nosis.score}</span>
            </Linea>
          </div>
        ) : (
          <p className="text-xs text-slate-400">Sin datos de Nosis: el CUIT no es válido.</p>
        )}
      </td>

      {/* Actividad y empleados */}
      <td className="px-3 py-3.5 text-xs">
        <p className={`line-clamp-2 ${solicitud.rubro === TEXTOS_SIN_INFORMAR_ALTA.rubro ? "text-slate-400" : "text-slate-800"}`} title={solicitud.rubro}>{solicitud.rubro}</p>
        <p className="mt-0.5 text-slate-500">Ubicación: {solicitud.provincia || "Provincia sin informar"}</p>
        <p className="mt-0.5 text-slate-500">{nosis ? `${entero.format(nosis.empleados)} empleados` : sinDato}</p>
      </td>

      {/* Estado y fecha */}
      <td className="px-3 py-3.5">
        <EstadoBadge estado={solicitud.estado} />
        {solicitud.fechaDecision ? (
          <>
            <p className="mt-1 text-xs text-slate-500">Decidida el {formatearDiaCorto(solicitud.fechaDecision)}</p>
            {solicitud.aprobacion ? (
              <p className="mt-0.5 text-xs text-emerald-800" title={solicitud.aprobacion.usuarioWeb ? `Usuario web: ${solicitud.aprobacion.usuarioWeb}` : "Sin usuario web"}>
                {solicitud.aprobacion.vendedor}
                {solicitud.aprobacion.esUsuario ? " · USUARIO" : ""}
              </p>
            ) : null}
            {solicitud.motivoRechazo ? (
              <p className="mt-0.5 line-clamp-2 text-xs font-medium text-red-700" title={solicitud.comentarioDecision || solicitud.motivoRechazo}>
                {solicitud.motivoRechazo}
              </p>
            ) : solicitud.estado === "RECHAZADO" ? (
              <p className="mt-0.5 text-xs text-slate-400">Sin motivo registrado</p>
            ) : null}
          </>
        ) : (
          <p className="mt-1 text-xs text-slate-500">
            {formatearDiaCorto(solicitud.fechaImportacion)} · {formatearHora(solicitud.fechaImportacion)}
          </p>
        )}
      </td>

      <td className="py-3.5 pr-5 pl-3" onClick={(evento) => evento.stopPropagation()}>
        <div className="flex items-center gap-1">
          <button
            type="button"
            title={`Ver documentación (${solicitud.documentos} adjunto${solicitud.documentos === 1 ? "" : "s"})`}
            aria-label={`Ver documentación de ${solicitud.nombre}`}
            onClick={() => onVerDocumentacion(solicitud)}
            className={`${ACCION} text-slate-700 hover:bg-slate-100`}
          >
            <Icono nombre="ojo" />
          </button>
          <button
            type="button"
            title="Aprobar"
            aria-label={`Aprobar ${solicitud.nombre}`}
            disabled={guardando || solicitud.estado === "APROBADO"}
            onClick={() => onPedirCambio(solicitud, "APROBADO")}
            className={`${ACCION} text-emerald-700 hover:bg-emerald-50`}
          >
            <Icono nombre="check" />
          </button>
          <button
            type="button"
            title="Rechazar"
            aria-label={`Rechazar ${solicitud.nombre}`}
            disabled={guardando || solicitud.estado === "RECHAZADO"}
            onClick={() => onPedirCambio(solicitud, "RECHAZADO")}
            className={`${ACCION} text-red-600 hover:bg-red-50`}
          >
            <Icono nombre="cruz" />
          </button>
        </div>
      </td>
    </tr>
  );
}
