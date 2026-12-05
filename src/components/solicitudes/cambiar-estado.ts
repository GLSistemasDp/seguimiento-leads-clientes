"use client";

import type { PedidoAprobacion, ResultadoAprobacion } from "@/lib/solicitudes/aprobacion";
import type { Estado, MotivoRechazo } from "@/types/solicitud";

/** Lo que se pide al rechazar. */
export type DatosRechazo = { motivo: MotivoRechazo; comentario: string };

export type ResultadoCambio = { ok: true; aprobacion?: ResultadoAprobacion } | { ok: false; error: string };

/**
 * Llama al endpoint que cambia el estado de una solicitud.
 * Vive del lado del cliente: los componentes de /solicitudes lo usan tanto
 * desde la tabla como desde el detalle.
 */
export async function cambiarEstado(
  id: string,
  estado: Estado,
  rechazo?: DatosRechazo,
  aprobacion?: PedidoAprobacion,
): Promise<ResultadoCambio> {
  try {
    const respuesta = await fetch(`/api/solicitudes/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ estado, ...rechazo, ...(aprobacion ? { aprobacion } : {}) }),
    });

    const cuerpo = (await respuesta.json().catch(() => null)) as { error?: string; resultado?: ResultadoAprobacion } | null;
    if (!respuesta.ok) return { ok: false, error: cuerpo?.error ?? `Error ${respuesta.status}` };
    return { ok: true, aprobacion: cuerpo?.resultado };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
