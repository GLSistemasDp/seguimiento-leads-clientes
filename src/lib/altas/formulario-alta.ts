import { cuitValido } from "@/lib/solicitudes/presentacion";
import type { DatosSolicitud } from "@/types/solicitud";

/**
 * Formulario de Alta de Clientes que completa el cliente desde
 * /formularios/alta (mismo formulario que pedidos-web-dp, en 4 pasos, mas la
 * documentacion y la firma). Solo clientes de Argentina, con cualquier CUIT:
 * empresas, responsables inscriptos o monotributistas. Valida lo que llega y lo convierte
 * en una solicitud de alta de la intranet.
 */

export class ErrorAlta extends Error {}

/**
 * Documentos de "Informacion adicional": todos obligatorios (solo operamos en
 * Argentina). Las etiquetas son las que usa la clasificacion
 * (lib/solicitudes/evaluacion.ts).
 */
export const DOCUMENTOS_ALTA = [
  { campo: "doc_legajo", etiqueta: "Legajo impositivo" },
  { campo: "doc_cm05", etiqueta: "Formulario CM05" },
  { campo: "doc_cuit", etiqueta: "Constancia de CUIT" },
  { campo: "doc_iva", etiqueta: "Declaración jurada de IVA" },
  { campo: "doc_cargas", etiqueta: "Última DDJJ de cargas sociales" },
  { campo: "doc_ganancias", etiqueta: "Última DDJJ de Ganancias" },
  { campo: "doc_estatuto", etiqueta: "Contrato social / Estatuto" },
  { campo: "doc_balance", etiqueta: "Último balance" },
] as const;

export type CampoDocumento = (typeof DOCUMENTOS_ALTA)[number]["campo"];

/**
 * Quien pide el alta puede ser una empresa o una persona fisica
 * (monotributista o responsable inscripto): cualquier CUIT. Cada tipo pide
 * los documentos que le corresponden; los que no aplican no se muestran.
 */
export const TIPOS_CONTRIBUYENTE = {
  EMPRESA: {
    etiqueta: "Empresa (persona jurídica)",
    obligatorios: ["doc_legajo", "doc_cm05", "doc_cuit", "doc_iva", "doc_cargas", "doc_ganancias", "doc_estatuto", "doc_balance"],
    opcionales: [],
  },
  RESPONSABLE_INSCRIPTO: {
    etiqueta: "Responsable inscripto (persona física)",
    obligatorios: ["doc_cuit", "doc_legajo", "doc_iva", "doc_ganancias"],
    opcionales: ["doc_cm05", "doc_cargas"],
  },
  MONOTRIBUTISTA: {
    etiqueta: "Monotributista",
    obligatorios: ["doc_cuit"],
    opcionales: ["doc_legajo", "doc_cm05"],
  },
} as const satisfies Record<string, { etiqueta: string; obligatorios: readonly CampoDocumento[]; opcionales: readonly CampoDocumento[] }>;
export type TipoContribuyente = keyof typeof TIPOS_CONTRIBUYENTE;

export function esTipoContribuyente(valor: unknown): valor is TipoContribuyente {
  return typeof valor === "string" && Object.hasOwn(TIPOS_CONTRIBUYENTE, valor);
}

/** Documentos de un tipo: los obligatorios y los que puede sumar si los tiene. */
export function documentosDe(tipo: TipoContribuyente) {
  const { obligatorios, opcionales } = TIPOS_CONTRIBUYENTE[tipo];
  const deCampos = (campos: readonly CampoDocumento[]) => DOCUMENTOS_ALTA.filter((documento) => campos.includes(documento.campo));
  return { obligatorios: deCampos(obligatorios), opcionales: deCampos(opcionales) };
}

/**
 * Tipo de contribuyente de una solicitud ya guardada (por la etiqueta en sus
 * datos). Las que no lo tienen son de antes del cambio: empresas.
 */
export function tipoDeSolicitud(datos: DatosSolicitud): TipoContribuyente {
  const etiqueta = String(datos["Tipo de contribuyente"] ?? "").trim();
  const tipo = (Object.keys(TIPOS_CONTRIBUYENTE) as TipoContribuyente[]).find((clave) => TIPOS_CONTRIBUYENTE[clave].etiqueta === etiqueta);
  return tipo ?? "EMPRESA";
}

/** Hasta cuantos transportistas se cargan. */
export const MAX_TRANSPORTISTAS = 5;

const CANALES = [
  "Facebook", "Instagram", "YouTube", "Web", "Publicidad", "Nuestras capacitaciones",
  "Cámara Argentina de Seguridad (CAS)", "La chica HyS (Laura Yaya)", "Rescue Training",
  "Referencia de otro cliente", "Otro",
];

export const PROVINCIAS = [
  "Buenos Aires", "CABA", "Catamarca", "Chaco", "Chubut", "Córdoba", "Corrientes", "Entre Ríos", "Formosa",
  "Jujuy", "La Pampa", "La Rioja", "Mendoza", "Misiones", "Neuquén", "Río Negro", "Salta", "San Juan",
  "San Luis", "Santa Cruz", "Santa Fe", "Santiago del Estero", "Tierra del Fuego", "Tucumán",
];

const INDUSTRIAS = [
  "Seguridad industrial", "Petrolera", "Construcción", "Marítima", "Retail / Distribuidora", "Salud", "Agro",
  "Metalúrgica", "Siderúrgica", "Química", "Logística", "Automotor", "Aeronáutica", "Gastronomía", "Gráfica",
  "Servicio de mantenimiento", "Turística", "Otros",
];
const PUNTOS_VENTA = ["Comercio digital", "Comercio físico", "Ambos"];
const TIPOS_COMPRA = ["Compras semanales", "Compras mensuales", "Compras anuales", "Por licitación", "Por contrato"];

type Direccion = { direccion: string; provincia: string; lat: string; lng: string };

function texto(valor: unknown, maximo = 200): string {
  return typeof valor === "string" ? valor.trim().slice(0, maximo) : typeof valor === "number" ? String(valor) : "";
}

function objeto(valor: unknown): Record<string, unknown> {
  return valor && typeof valor === "object" && !Array.isArray(valor) ? (valor as Record<string, unknown>) : {};
}

function obligatorio(valor: string, etiqueta: string): string {
  if (!valor) throw new ErrorAlta(`Completá: ${etiqueta}.`);
  return valor;
}

function deLista(valor: string, lista: readonly string[], etiqueta: string, requerido: boolean): string {
  if (!valor) {
    if (requerido) throw new ErrorAlta(`Elegí una opción en: ${etiqueta}.`);
    return "";
  }
  if (!lista.includes(valor)) throw new ErrorAlta(`Opción inválida en: ${etiqueta}.`);
  return valor;
}

function direccion(valor: unknown): Direccion {
  const datos = objeto(valor);
  const coordenada = (dato: unknown) => {
    const numero = Number(texto(dato, 30));
    return Number.isFinite(numero) && texto(dato, 30) ? numero.toFixed(6) : "";
  };
  return {
    direccion: texto(datos.direccion, 300),
    provincia: PROVINCIAS.includes(texto(datos.provincia, 60)) ? texto(datos.provincia, 60) : "",
    lat: coordenada(datos.lat),
    lng: coordenada(datos.lng),
  };
}

function formatoDireccion(dir: Direccion): string {
  if (!dir.direccion) return "";
  const conProvincia =
    dir.provincia && !dir.direccion.toLowerCase().includes(dir.provincia.toLowerCase())
      ? `${dir.direccion}, ${dir.provincia}`
      : dir.direccion;
  return /argentina/i.test(conProvincia) ? conProvincia : `${conProvincia}, Argentina`;
}

/** Cantidad entera razonable (antiguedad, empleados); vacio si no la cargo. */
function entero(valor: unknown, maximo: number, etiqueta: string): string {
  const crudo = texto(valor, 10);
  if (!crudo) return "";
  const numero = Number(crudo);
  if (!Number.isInteger(numero) || numero < 0 || numero > maximo) throw new ErrorAlta(`${etiqueta} no es válido.`);
  return String(numero);
}

const TELEFONO = /^\+?[0-9 ()-]{7,20}$/;

/**
 * Pagina web: se acepta con o sin "https://" y se guarda completa. Tiene que
 * ser un dominio (con un punto); vacio si no tiene.
 */
export function normalizarWeb(valor: string): string | null {
  const texto = valor.trim();
  if (!texto) return "";
  const conProtocolo = /^https?:\/\//i.test(texto) ? texto : `https://${texto}`;
  try {
    const url = new URL(conProtocolo);
    if (!/^https?:$/.test(url.protocol) || !url.hostname.includes(".") || /\s/.test(texto)) return null;
    return url.toString().replace(/\/$/, "");
  } catch {
    return null;
  }
}

type Transportista = { fantasia: string; razonSocial: string; cuit: string; direccion: string; telefono: string; destino: string };

function transportistaDe(valor: unknown): Transportista {
  const t = objeto(valor);
  return {
    fantasia: texto(t.fantasia),
    razonSocial: texto(t.razonSocial),
    cuit: texto(t.cuit, 20),
    direccion: texto(t.direccion),
    telefono: texto(t.telefono, 30),
    destino: texto(t.destino),
  };
}

function formatoTransportista(transportista: Transportista): string {
  return [
    transportista.fantasia || transportista.razonSocial,
    transportista.fantasia && transportista.razonSocial ? transportista.razonSocial : "",
    transportista.cuit && `CUIT ${transportista.cuit}`,
    transportista.direccion && `Bs. As.: ${transportista.direccion}`,
    transportista.telefono && `Tel. ${transportista.telefono}`,
    transportista.destino && `Destino: ${transportista.destino}`,
  ]
    .filter(Boolean)
    .join(" · ");
}
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type AltaValidada = { nombre: string; email: string; tipo: TipoContribuyente; datos: DatosSolicitud };

/**
 * Valida el JSON del formulario. Los adjuntos y la firma se agregan despues,
 * cuando ya estan guardados (sus links van en `datos`).
 */
export function validarAlta(valor: unknown, fecha: string): AltaValidada {
  const datos = objeto(valor);

  // Paso 1: datos del cliente
  let canal = deLista(texto(datos.canal, 80), CANALES, "¿Cómo nos conociste?", true);
  if (canal === "Otro" && texto(datos.canalOtro)) canal = `Otro: ${texto(datos.canalOtro)}`;

  const tipoCrudo = texto(datos.tipoContribuyente, 40);
  if (!esTipoContribuyente(tipoCrudo)) throw new ErrorAlta("Elegí el tipo de contribuyente: empresa, responsable inscripto o monotributista.");
  const tipo = tipoCrudo;

  const nombreFantasia = obligatorio(texto(datos.nombreFantasia), "Nombre de fantasía");
  const razonSocial = obligatorio(texto(datos.razonSocial), tipo === "EMPRESA" ? "Razón social" : "Razón social o nombre y apellido");
  const cuit = obligatorio(texto(datos.cuit, 20), "CUIT");
  if (cuit.replace(/\D/g, "").length !== 11) throw new ErrorAlta("El CUIT tiene que tener 11 números.");
  // Un digito verificador que no coincide no frena el alta: queda marcado para revisar.
  const cuitARevisar = !cuitValido(cuit);

  const telefono = obligatorio(texto(datos.telefono, 30), "Teléfono");
  if (!TELEFONO.test(telefono)) throw new ErrorAlta("El teléfono debe tener entre 7 y 15 números (podés empezar con +).");
  const responsable = obligatorio(texto(datos.responsable, 120), "Nombre del responsable");
  const email = obligatorio(texto(datos.email).toLowerCase(), "Email");
  if (!EMAIL.test(email)) throw new ErrorAlta("El email no es válido.");

  const crudas = objeto(datos.direcciones);
  const legal = direccion(crudas.legal);
  obligatorio(legal.direccion, "Dirección legal");
  obligatorio(legal.provincia, "Provincia de la dirección legal");
  const sucursal = direccion(crudas.sucursal);
  const comercial = direccion(crudas.comercial);

  // Paso 2: empresa
  const industria = deLista(texto(datos.industria, 60), INDUSTRIAS, "Tipo de industria", true);
  const industriaFinal = industria === "Otros" && texto(datos.industriaOtra) ? `Otros: ${texto(datos.industriaOtra)}` : industria;
  const puntosVenta = deLista(texto(datos.puntosVenta, 40), PUNTOS_VENTA, "Puntos de venta", industria === "Retail / Distribuidora");
  const antiguedad = entero(datos.antiguedad, 200, "La antigüedad");
  const empleados = entero(datos.empleados, 1_000_000, "La cantidad de empleados");
  const tipoCompra = deLista(texto(datos.tipoCompra, 40), TIPOS_COMPRA, "Tipo de compra", false);
  const sinPaginaWeb = datos.sinPaginaWeb === true;
  const paginaWeb = sinPaginaWeb ? "" : normalizarWeb(texto(datos.paginaWeb, 200));
  if (paginaWeb === null) throw new ErrorAlta("La página web no es válida (por ejemplo: www.tuempresa.com.ar).");
  if (!sinPaginaWeb && !paginaWeb) throw new ErrorAlta("Completá la página web, o marcá que no tienen.");

  // Paso 3: envio
  const retira = datos.retiraCliente === true;
  const usaTransporte = datos.usaTransporte === true;
  if (!retira && !usaTransporte) throw new ErrorAlta("Indicá si retirás vos o si usás transporte.");
  // Uno o varios transportistas (antes llegaba uno solo, en `transportista`).
  const crudos = Array.isArray(datos.transportistas) ? datos.transportistas : [datos.transportista];
  const transportistas = crudos
    .slice(0, MAX_TRANSPORTISTAS)
    .map(transportistaDe)
    .filter((transportista) => Object.values(transportista).some(Boolean));
  if (usaTransporte) {
    if (transportistas.length === 0) throw new ErrorAlta("Completá: Transportista · nombre o razón social.");
    transportistas.forEach((transportista, indice) => {
      const cual = transportistas.length > 1 ? `Transportista ${indice + 1}` : "Transportista";
      obligatorio(transportista.fantasia || transportista.razonSocial, `${cual} · nombre o razón social`);
      obligatorio(transportista.telefono, `${cual} · teléfono`);
    });
  }

  // Paso 4: referencias (tres)
  const referencias = (Array.isArray(datos.referencias) ? datos.referencias : []).slice(0, 3).map((fila) => {
    const item = objeto(fila);
    return { empresa: texto(item.empresa), email: texto(item.email), telefono: texto(item.telefono, 30) };
  });
  if (referencias.length < 3 || referencias.some((ref) => !ref.empresa)) {
    throw new ErrorAlta("Completá las tres referencias comerciales.");
  }
  if (referencias.some((ref) => !ref.email && !ref.telefono)) {
    throw new ErrorAlta("Cada referencia comercial necesita un email o un teléfono.");
  }
  if (referencias.some((ref) => ref.email && !EMAIL.test(ref.email))) throw new ErrorAlta("Hay un email de referencia inválido.");
  if (datos.aceptaTerminos !== true) throw new ErrorAlta("Para enviar tenés que aceptar los términos y condiciones.");

  const ubicacion = (dir: Direccion) => (dir.lat && dir.lng ? `${dir.lat}, ${dir.lng}` : "");
  const salida: DatosSolicitud = {
    Origen: "Formulario web del cliente",
    "Fecha del formulario": fecha,
    "Cómo nos conoció": canal,
    "Nombre de fantasía": nombreFantasia,
    "Razón social": razonSocial,
    "Tipo de contribuyente": TIPOS_CONTRIBUYENTE[tipo].etiqueta,
    CUIT: cuit,
    ...(cuitARevisar ? { "CUIT a verificar": "El dígito verificador no coincide" } : {}),
    Responsable: responsable,
    Teléfono: telefono,
    "Dirección legal": formatoDireccion(legal),
    Provincia: legal.provincia,
    "Ubicación legal (lat, lng)": ubicacion(legal),
    "Dirección de sucursal": formatoDireccion(sucursal),
    "Dirección comercial": formatoDireccion(comercial),
    "Tipo de industria": industriaFinal,
    "Puntos de venta": puntosVenta,
    "Antigüedad (años)": antiguedad,
    "Cantidad de empleados": empleados,
    "Tipo de compra": tipoCompra,
    "Página web": paginaWeb || "No tiene",
    Envío: [retira ? "Retira cliente" : "", usaTransporte ? "Envío por transporte" : ""].filter(Boolean).join(" y "),
    // "Transportista", "Transportista 2", ... (la clasificacion y la exportacion leen el primero).
    ...Object.fromEntries(
      (usaTransporte ? transportistas : []).map((transportista, indice) => [
        indice === 0 ? "Transportista" : `Transportista ${indice + 1}`,
        formatoTransportista(transportista),
      ]),
    ),
    "Referencias comerciales": referencias.map((ref) => [ref.empresa, ref.email, ref.telefono].filter(Boolean).join(" · ")).join(" | "),
    "Aceptó términos y condiciones": "Sí",
  };
  // Sin campos vacios: la clasificacion cuenta lo que se completo.
  for (const [clave, valorCampo] of Object.entries(salida)) if (valorCampo === "") delete salida[clave];

  return { nombre: razonSocial, email, tipo, datos: salida };
}
