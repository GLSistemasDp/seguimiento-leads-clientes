import { leerCampo, leerDato } from "@/lib/solicitudes/presentacion";
import type { DatosSolicitud } from "@/types/solicitud";

/**
 * Lo que se define al aprobar un alta: si es cliente USUARIO, que vendedor
 * lo atiende y si se le crea el usuario de la plataforma web de clientes.
 *
 * El usuario web es una PROPUESTA generica hasta conectar el ERP: el usuario
 * es el CUIT (solo numeros) y la contrasena la genera el sistema. La
 * contrasena se muestra una sola vez (y va al grupo de Telegram); se guarda
 * solo su hash.
 */

/** Vendedores para clientes comunes. */
export const VENDEDORES = Array.from({ length: 10 }, (_, indice) => `Ventas ${indice + 1}`);
/** Las grandes empresas (USUARIOS) las atiende el equipo completo. */
export const EQUIPO_USUARIOS = "Equipo Usuarios";

export function vendedoresPara(esUsuario: boolean): string[] {
  return esUsuario ? [EQUIPO_USUARIOS] : VENDEDORES;
}

export type PedidoAprobacion = {
  esUsuario: boolean;
  vendedor: string;
  crearUsuarioWeb: boolean;
};

/** Lo que queda guardado de la aprobacion (sin la contrasena). */
export type AprobacionAlta = {
  esUsuario: boolean;
  vendedor: string;
  /** Usuario de la plataforma web (el CUIT), o null si no se creo. */
  usuarioWeb: string | null;
};

/** Valida el pedido que manda el popup. Devuelve el mensaje de error o null. */
export function errorAprobacion(valor: unknown, cuit: string): string | null {
  const pedido = (valor ?? {}) as Partial<Record<keyof PedidoAprobacion, unknown>>;
  if (typeof pedido.esUsuario !== "boolean") return "Indicá si el cliente es USUARIO.";
  if (typeof pedido.vendedor !== "string" || !vendedoresPara(pedido.esUsuario).includes(pedido.vendedor)) {
    return pedido.esUsuario ? `Un cliente USUARIO se asigna a ${EQUIPO_USUARIOS}.` : "Elegí el vendedor asignado.";
  }
  if (typeof pedido.crearUsuarioWeb !== "boolean") return "Indicá si se crea el usuario web.";
  if (pedido.crearUsuarioWeb && !usuarioWebDe(cuit)) return "Para crear el usuario web hace falta un CUIT de 11 números.";
  return null;
}

/** El usuario de la plataforma: el CUIT sin guiones (null si no tiene 11 numeros). */
export function usuarioWebDe(cuit: string): string | null {
  const digitos = cuit.replace(/\D/g, "");
  return digitos.length === 11 ? digitos : null;
}

/** Sin caracteres que se confunden al dictarla o copiarla a mano (0/O, 1/l/I). */
const MINUSCULAS = "abcdefghjkmnpqrstuvwxyz";
const MAYUSCULAS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const NUMEROS = "23456789";
export const LARGO_CLAVE = 12;

/**
 * Contrasena aleatoria de LARGO_CLAVE caracteres, con al menos una
 * minuscula, una mayuscula y un numero. `azar(n)` devuelve un entero de 0 a
 * n-1 (en el servidor, crypto.randomInt).
 */
export function generarClave(azar: (maximo: number) => number): string {
  const todos = MINUSCULAS + MAYUSCULAS + NUMEROS;
  const caracteres = [
    MINUSCULAS[azar(MINUSCULAS.length)],
    MAYUSCULAS[azar(MAYUSCULAS.length)],
    NUMEROS[azar(NUMEROS.length)],
    ...Array.from({ length: LARGO_CLAVE - 3 }, () => todos[azar(todos.length)]),
  ];
  // Mezcla (Fisher-Yates) para que las obligatorias no queden siempre al principio.
  for (let indice = caracteres.length - 1; indice > 0; indice -= 1) {
    const otro = azar(indice + 1);
    [caracteres[indice], caracteres[otro]] = [caracteres[otro], caracteres[indice]];
  }
  return caracteres.join("");
}

/** Los datos del cliente que se muestran al aprobar y van en el aviso de Telegram. */
export type ClienteAprobado = {
  razonSocial: string;
  nombreFantasia: string;
  tipoContribuyente: string;
  cuit: string;
  email: string;
  telefono: string;
  responsable: string;
  direccion: string;
  actividad: string;
  web: string;
};

export function clienteDeSolicitud(solicitud: { nombre: string; email: string; datos: DatosSolicitud }): ClienteAprobado {
  const dato = (nombre: string) => leerDato(solicitud.datos, nombre);
  const web = dato("Página web");
  return {
    razonSocial: dato("Razón social") || solicitud.nombre,
    nombreFantasia: dato("Nombre de fantasía"),
    tipoContribuyente: dato("Tipo de contribuyente"),
    cuit: leerCampo(solicitud.datos, "cuit"),
    email: solicitud.email,
    telefono: leerCampo(solicitud.datos, "telefono"),
    responsable: dato("Responsable"),
    direccion: dato("Dirección legal") || leerCampo(solicitud.datos, "provincia"),
    actividad: dato("Tipo de industria") || leerCampo(solicitud.datos, "rubro"),
    web: /^no tiene$/i.test(web) ? "" : web,
  };
}

/** Lo que devuelve la API al aprobar: se muestra en el popup una sola vez. */
export type ResultadoAprobacion = {
  cliente: ClienteAprobado;
  aprobacion: AprobacionAlta;
  /** Contrasena en claro: solo en esta respuesta. */
  clave: string | null;
  telegram: { ok: boolean; detalle: string };
};
