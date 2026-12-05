import "server-only";
import { randomBytes, scrypt } from "node:crypto";
import { promisify } from "node:util";
import { leer, modificar } from "@/lib/db/local/almacen";
import type { DecisionAlta, Estado, MotivoRechazo } from "@/types/solicitud";

/**
 * Historial de decisiones de cada solicitud de alta (aprobar, rechazar con
 * su motivo, volver a pendiente). Vive en el almacen (Postgres o .data/), asi
 * funciona igual con la planilla, la demo o Postgres como origen de las altas.
 */

const COLECCION = "solicitudes-decisiones";
/** Usuarios de la plataforma web creados al aprobar: solo el hash de la contrasena. */
const USUARIOS_WEB = "solicitudes-usuarios-web";

const derivar = promisify(scrypt) as (clave: string, sal: Buffer, largo: number) => Promise<Buffer>;

/** "scrypt$<sal>$<hash>": nunca se guarda la contrasena en claro. */
async function hashClave(clave: string): Promise<string> {
  const sal = randomBytes(16);
  return `scrypt$${sal.toString("hex")}$${(await derivar(clave, sal, 32)).toString("hex")}`;
}

type UsuarioWeb = { usuario: string; claveHash: string; creadoEn: string };

/** Guarda (o reemplaza) el usuario web de una solicitud aprobada. */
export async function guardarUsuarioWeb(id: string, usuario: string, clave: string): Promise<void> {
  const registro: UsuarioWeb = { usuario, claveHash: await hashClave(clave), creadoEn: new Date().toISOString() };
  await modificar<UsuarioWeb, void>(USUARIOS_WEB, (datos) => {
    datos[id] = registro;
  });
}

type Registro = { historial: DecisionAlta[] };

export async function registrarDecision(
  id: string,
  estado: Estado,
  motivo: MotivoRechazo | null,
  comentario: string,
  aprobacion: DecisionAlta["aprobacion"] = null,
): Promise<DecisionAlta> {
  const decision: DecisionAlta = {
    estado,
    motivo: estado === "RECHAZADO" ? motivo : null,
    comentario: comentario.trim().slice(0, 1000),
    aprobacion: estado === "APROBADO" ? aprobacion : null,
    fecha: new Date().toISOString(),
  };
  await modificar<Registro, void>(COLECCION, (datos) => {
    datos[id] = { historial: [...(datos[id]?.historial ?? []), decision] };
  });
  return decision;
}

/** Todas las decisiones por solicitud, de la mas vieja a la mas nueva. */
export async function getDecisiones(): Promise<Record<string, DecisionAlta[]>> {
  const datos = await leer<Registro>(COLECCION);
  return Object.fromEntries(Object.entries(datos).map(([id, registro]) => [id, registro.historial ?? []]));
}

/** La ultima decision de cada solicitud (la vigente). */
export async function ultimasDecisiones(): Promise<Record<string, DecisionAlta>> {
  const todas = await getDecisiones();
  return Object.fromEntries(
    Object.entries(todas).flatMap(([id, historial]) => (historial.length ? [[id, historial[historial.length - 1]]] : [])),
  );
}
