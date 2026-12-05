import { randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { guardarUsuarioWeb, registrarDecision } from "@/lib/db/decisiones-alta";
import { getById, updateEstado } from "@/lib/db/solicitudes";
import { notificarAltaAprobada, urlBase } from "@/lib/notificaciones/envios";
import { clienteDeSolicitud, errorAprobacion, generarClave, usuarioWebDe } from "@/lib/solicitudes/aprobacion";
import type { AprobacionAlta, PedidoAprobacion, ResultadoAprobacion } from "@/lib/solicitudes/aprobacion";
import { leerCampo } from "@/lib/solicitudes/presentacion";
import { esEstado, esMotivoRechazo } from "@/types/solicitud";

export const runtime = "nodejs";

type Contexto = { params: Promise<{ id: string }> };

/** GET /api/solicitudes/:id */
export const GET = async (_request: Request, contexto: Contexto) => {
  const { id } = await contexto.params;
  const solicitud = await getById(id);

  if (!solicitud) {
    return NextResponse.json({ error: "Solicitud no encontrada" }, { status: 404 });
  }
  return NextResponse.json({ solicitud });
};

/**
 * PATCH /api/solicitudes/:id — cambia el estado.
 * Cuerpo: { estado, motivo?, comentario?, aprobacion? }. Para rechazar el
 * motivo es obligatorio (y el comentario, si el motivo es "Otro"). Para
 * aprobar, `aprobacion` (es USUARIO, vendedor y si se crea el usuario web):
 * la respuesta trae los datos generados, con la contrasena por unica vez, y
 * se avisa al grupo de Telegram de altas.
 */
export const PATCH = async (request: Request, contexto: Contexto) => {
  const { id } = await contexto.params;

  let cuerpo: unknown;
  try {
    cuerpo = await request.json();
  } catch {
    return NextResponse.json({ error: "Cuerpo invalido" }, { status: 400 });
  }

  const { estado, motivo, comentario, aprobacion } = (cuerpo ?? {}) as {
    estado?: unknown;
    motivo?: unknown;
    comentario?: unknown;
    aprobacion?: unknown;
  };
  const nota = typeof comentario === "string" ? comentario.trim() : "";
  if (!esEstado(estado)) {
    return NextResponse.json(
      { error: "Estado invalido: esperaba PENDIENTE, APROBADO o RECHAZADO" },
      { status: 400 },
    );
  }

  if (estado === "RECHAZADO" && !esMotivoRechazo(motivo)) {
    return NextResponse.json({ error: "Elegí el motivo del rechazo." }, { status: 400 });
  }
  if (estado === "RECHAZADO" && motivo === "Otro" && !nota) {
    return NextResponse.json({ error: "Contá el motivo del rechazo en el comentario." }, { status: 400 });
  }

  const existente = await getById(id);
  if (!existente) {
    return NextResponse.json({ error: "Solicitud no encontrada" }, { status: 404 });
  }

  if (estado === "APROBADO") {
    const cuit = leerCampo(existente.datos, "cuit");
    const error = errorAprobacion(aprobacion, cuit);
    if (error) return NextResponse.json({ error }, { status: 400 });
    const pedido = aprobacion as PedidoAprobacion;
    const usuarioWeb = pedido.crearUsuarioWeb ? usuarioWebDe(cuit) : null;
    const clave = usuarioWeb ? generarClave(randomInt) : null;
    const datosAprobacion: AprobacionAlta = { esUsuario: pedido.esUsuario, vendedor: pedido.vendedor, usuarioWeb };

    const solicitud = await updateEstado(id, estado);
    if (usuarioWeb && clave) await guardarUsuarioWeb(id, usuarioWeb, clave);
    const decision = await registrarDecision(id, estado, null, nota, datosAprobacion);
    const cliente = clienteDeSolicitud(existente);
    const envio = await notificarAltaAprobada(id, cliente, datosAprobacion, clave, urlBase(request));
    const resultado: ResultadoAprobacion = {
      cliente,
      aprobacion: datosAprobacion,
      clave,
      telegram: envio.ok ? { ok: true, detalle: "Aviso enviado al grupo de altas." } : { ok: false, detalle: envio.error },
    };
    return NextResponse.json({ solicitud, decision, resultado });
  }

  const solicitud = await updateEstado(id, estado);
  const decision = await registrarDecision(id, estado, esMotivoRechazo(motivo) ? motivo : null, nota);
  return NextResponse.json({ solicitud, decision });
};
