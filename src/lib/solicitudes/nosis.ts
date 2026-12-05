import { leerCampo, leerDato } from "@/lib/solicitudes/presentacion";
import { TEXTOS_SIN_INFORMAR_ALTA } from "@/lib/solicitudes/presentacion";
import type { DatosSolicitud } from "@/types/solicitud";

/**
 * Datos de Nosis de cada empresa que pide el alta: situacion en el BCRA,
 * facturacion, cheques rechazados, score, actividad, empleados y contacto.
 *
 * HOY SON FICTICIOS: no hay conexion con la API de Nosis. Se generan a partir
 * del CUIT, siempre iguales para el mismo CUIT, y van marcados con
 * `origen: "ejemplo"` para que la pantalla lo avise. Al conectar la API, solo
 * cambia `datosNosis` (y su origen pasa a "nosis"); la tabla no cambia.
 */

export type SituacionBcra = 1 | 2 | 3 | 4 | 5 | 6;

/** Clasificacion de deudores del BCRA (Central de Deudores). */
export const SITUACIONES_BCRA: Record<SituacionBcra, string> = {
  1: "Normal",
  2: "Riesgo bajo",
  3: "Riesgo medio",
  4: "Riesgo alto",
  5: "Irrecuperable",
  6: "Irrecuperable por disposición técnica",
};

/** La misma etiqueta se usa en la tabla y en las opciones del filtro. */
export function textoSituacionBcra(valor: string | number | undefined): string {
  const texto = String(valor ?? "").trim();
  if (!texto) return TEXTOS_SIN_INFORMAR_ALTA.situacionBcra;
  const numero = Number(texto);
  return Object.hasOwn(SITUACIONES_BCRA, numero)
    ? `${numero} · ${SITUACIONES_BCRA[numero as SituacionBcra]}`
    : texto;
}

export type DatosNosis = {
  origen: "ejemplo" | "nosis";
  situacionBcra: SituacionBcra;
  /** Facturacion anual estimada, en pesos. */
  facturacionAnual: number;
  chequesRechazados: { cantidad: number; monto: number };
  /** Score Nosis, de 1 a 999 (mas alto, menos riesgo). */
  score: number;
  actividad: string;
  empleados: number;
  telefono: string;
  web: string;
};

/** Umbrales para colorear la tabla: verde, ambar o rojo. */
export const UMBRALES_NOSIS = { scoreBueno: 700, scoreRegular: 400 } as const;

export type Semaforo = "verde" | "ambar" | "rojo";

export function semaforoBcra(situacion: SituacionBcra): Semaforo {
  return situacion === 1 ? "verde" : situacion === 2 ? "ambar" : "rojo";
}

export function semaforoScore(score: number): Semaforo {
  return score >= UMBRALES_NOSIS.scoreBueno ? "verde" : score >= UMBRALES_NOSIS.scoreRegular ? "ambar" : "rojo";
}

const ACTIVIDADES = [
  "Fabricación de productos metálicos",
  "Construcción de obras de ingeniería civil",
  "Venta al por mayor de artículos de seguridad",
  "Elaboración de productos alimenticios",
  "Extracción de petróleo crudo y gas natural",
  "Transporte de carga por carretera",
  "Servicios de mantenimiento industrial",
  "Fabricación de productos de plástico",
];

const CORREOS_PERSONALES = /@(gmail|hotmail|outlook|yahoo|live|icloud)\./i;

/** "https://www.empresa.com.ar" -> "www.empresa.com.ar"; vacio si no la cargo o dijo que no tiene. */
function webDelFormulario(datos: DatosSolicitud): string {
  const web = leerDato(datos, "Página web");
  return !web || /^no tiene$/i.test(web) ? "" : web.replace(/^https?:\/\//i, "").replace(/\/$/, "");
}

/** Numero pseudoaleatorio estable entre 0 y 1 a partir del CUIT y una "semilla". */
function azar(digitos: string, semilla: number): number {
  let hash = 2166136261 ^ semilla;
  for (const caracter of digitos) {
    hash ^= caracter.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 0x5bd1e995);
  hash ^= hash >>> 15;
  return (hash >>> 0) / 4294967296;
}

/** Datos de ejemplo de Nosis para un CUIT valido (null si el CUIT no tiene 11 digitos). */
export function datosNosis(cuit: string, datos: DatosSolicitud, email: string): DatosNosis | null {
  const digitos = cuit.replace(/\D/g, "");
  if (digitos.length !== 11) return null;
  const valor = (semilla: number) => azar(digitos, semilla);

  // La mayoria en situacion normal; algunas con riesgo, pocas irrecuperables.
  const sorteo = valor(1);
  const situacionBcra: SituacionBcra = sorteo < 0.72 ? 1 : sorteo < 0.86 ? 2 : sorteo < 0.94 ? 3 : sorteo < 0.98 ? 4 : 5;
  const cheques = situacionBcra === 1 ? (valor(2) < 0.12 ? 1 : 0) : Math.floor(valor(2) * (situacionBcra + 2));
  // El score acompana la situacion: peor situacion, score mas bajo.
  const base = [0, 760, 560, 400, 260, 120, 80][situacionBcra];
  const score = Math.max(1, Math.min(999, Math.round(base + valor(3) * 220 - cheques * 25)));

  const empleadosFormulario = Number.parseInt(leerDato(datos, "Cantidad de empleados"), 10);
  const empleados = Number.isFinite(empleadosFormulario) && empleadosFormulario > 0 ? empleadosFormulario : 5 + Math.floor(valor(4) * 240);
  // Facturacion de unos 15 a 60 millones por empleado al anio, redondeada al millon.
  const facturacionAnual = Math.round(empleados * (15 + valor(5) * 45)) * 1_000_000;

  const dominio = CORREOS_PERSONALES.test(email) ? "" : email.split("@")[1]?.trim().toLowerCase() ?? "";
  const telefonoFormulario = leerCampo(datos, "telefono");
  return {
    origen: "ejemplo",
    situacionBcra,
    facturacionAnual,
    chequesRechazados: { cantidad: cheques, monto: cheques * Math.round(200_000 + valor(6) * 1_800_000) },
    score,
    actividad: ACTIVIDADES[Math.floor(valor(7) * ACTIVIDADES.length)],
    empleados,
    telefono: telefonoFormulario || `11 ${4000 + Math.floor(valor(8) * 5999)}-${String(Math.floor(valor(9) * 9999)).padStart(4, "0")}`,
    // La que cargo la empresa en el formulario; si no, la del dominio del mail.
    web: webDelFormulario(datos) || (dominio ? `www.${dominio}` : ""),
  };
}

const ENTERO = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });
const UN_DECIMAL = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 });

/** Pesos en corto, en millones: "$ 4.515 M", "$ 4,6 M", "$ 850 mil". */
export function montoCorto(pesos: number): string {
  if (pesos >= 10_000_000) return `$ ${ENTERO.format(Math.round(pesos / 1_000_000))} M`;
  if (pesos >= 1_000_000) return `$ ${UN_DECIMAL.format(pesos / 1_000_000)} M`;
  if (pesos >= 1_000) return `$ ${ENTERO.format(Math.round(pesos / 1_000))} mil`;
  return `$ ${ENTERO.format(pesos)}`;
}
