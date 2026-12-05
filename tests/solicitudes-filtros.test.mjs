import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

function cargador(mocks = {}) {
  const cache = new Map();
  function cargar(nombre) {
    if (Object.hasOwn(mocks, nombre)) return mocks[nombre];
    if (!nombre.startsWith("@/")) return require(nombre);
    if (cache.has(nombre)) return cache.get(nombre);
    const base = nombre.replace("@/", "src/");
    const archivo = fs.existsSync(`${base}.ts`) ? `${base}.ts` : `${base}.tsx`;
    const codigo = ts.transpileModule(fs.readFileSync(archivo, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
    }).outputText;
    const modulo = { exports: {} };
    vm.runInNewContext(codigo, {
      module: modulo, exports: modulo.exports, require: cargar,
      Date, Map, Set, Intl, URLSearchParams, console,
    }, { filename: archivo });
    cache.set(nombre, modulo.exports);
    return modulo.exports;
  }
  return cargar;
}

const cargar = cargador();
const { filtrarAltas, opcionesFiltrosAltas, SIN_INFORMAR } = cargar("@/lib/solicitudes/filtros");
const { leerCampo, TEXTOS_SIN_INFORMAR_ALTA } = cargar("@/lib/solicitudes/presentacion");
const sinFiltros = { actividad: "", situacionBcra: "", estado: "" };
const solicitud = (id, estado, datos) => ({
  id, nombre: `Empresa ${id}`, email: `${id}@empresa.com`, estado, datos,
  fechaImportacion: new Date("2026-12-04T12:00:00Z"), fechaDecision: null, usuarioDecisor: null,
});
const solicitudes = [
  solicitud("pendiente", "PENDIENTE", { Actividad: "Construcción", "Situación BCRA": 1, Provincia: "Córdoba" }),
  solicitud("aprobada", "APROBADO", { Rubro: "CONSTRUCCION", BCRA: "1" }),
  solicitud("rechazada", "RECHAZADO", { "Tipo de industria": "Construcción", situacion_bcra: 2 }),
  solicitud("naval", "PENDIENTE", { Actividad: "Construcción naval", situacionBcra: 1 }),
  solicitud("incompleta", "PENDIENTE", { "Situación de BCRA": null }),
];
const filas = solicitudes.map((solicitud) => ({
  ...solicitud,
  rubro: leerCampo(solicitud.datos, "rubro") || TEXTOS_SIN_INFORMAR_ALTA.rubro,
  situacionBcra: leerCampo(solicitud.datos, "situacionBcra") || TEXTOS_SIN_INFORMAR_ALTA.situacionBcra,
}));
const ids = (filas) => Array.from(filas, (fila) => fila.id);

test("actividad, BCRA y estado se combinan sin confundir actividades parciales ni modificar los datos", () => {
  const antes = structuredClone(filas);
  assert.deepEqual(ids(filtrarAltas(filas, {
    actividad: "construccion", situacionBcra: "1", estado: "APROBADO",
  })), ["aprobada"]);
  assert.deepEqual(ids(filtrarAltas(filas, {
    actividad: "construccion", situacionBcra: "1", estado: "",
  })), ["pendiente", "aprobada"]);
  assert.deepEqual(filas, antes);
});

test("sin informar distingue solicitudes sin BCRA de una situación numérica registrada", () => {
  assert.deepEqual(ids(filtrarAltas(filas, { ...sinFiltros, situacionBcra: SIN_INFORMAR })), ["incompleta"]);
  assert.deepEqual(ids(filtrarAltas(filas, { ...sinFiltros, actividad: SIN_INFORMAR })), ["incompleta"]);
  assert.deepEqual(ids(filtrarAltas(filas, { ...sinFiltros, situacionBcra: "1" })), ["pendiente", "aprobada", "naval"]);
  assert.deepEqual(ids(filtrarAltas(filas, { ...sinFiltros, estado: "RECHAZADO" })), ["rechazada"]);
  assert.deepEqual(ids(filtrarAltas(filas, { ...sinFiltros, situacionBcra: "5" })), []);
});

test("las opciones agrupan variantes de actividad e incluyen estados decididos y datos sin informar", () => {
  const opciones = opcionesFiltrosAltas(filas);
  assert.deepEqual(Object.keys(opciones.actividad), ["", "construccion", "construccion naval", SIN_INFORMAR]);
  assert.equal(opciones.situacionBcra["1"], "1");
  assert.equal(opciones.situacionBcra["2"], "2");
  assert.equal(opciones.situacionBcra[SIN_INFORMAR], "Sin informar");
  assert.equal(opciones.actividad[SIN_INFORMAR], filas.at(-1).rubro);
});

test("los filtros y sus opciones usan los valores mostrados por la fila aunque difieran del dato de origen", () => {
  const mostrada = { ...filas[0], rubro: "Comercio", situacionBcra: "3", estado: "RECHAZADO" };
  const filtros = { actividad: "comercio", situacionBcra: "3", estado: "RECHAZADO" };
  assert.deepEqual(ids(filtrarAltas([mostrada], filtros)), ["pendiente"]);
  assert.deepEqual(ids(filtrarAltas([mostrada], { ...sinFiltros, situacionBcra: "1" })), []);
  assert.deepEqual(ids(filtrarAltas([mostrada], { ...sinFiltros, actividad: "construccion" })), []);
  const opciones = opcionesFiltrosAltas([mostrada]);
  assert.equal(opciones.actividad.comercio, mostrada.rubro);
  assert.equal(opciones.situacionBcra["3"], mostrada.situacionBcra);
  assert.equal(Object.hasOwn(opciones.situacionBcra, "1"), false);
  assert.equal(Object.hasOwn(opciones.situacionBcra, SIN_INFORMAR), false);

  const cargarFila = cargador({
    "next/link": { default: () => null, __esModule: true },
    "next/navigation": { useRouter: () => ({ push() {} }) },
    "@/components/ui/Toast": { useToast: () => ({ mostrar() {} }) },
    "@/components/solicitudes/BotonNosis": { BotonNosis: () => null },
    "@/components/solicitudes/Evaluacion": { InsigniaAptitud: () => null },
  });
  const { SolicitudRow } = cargarFila("@/components/solicitudes/SolicitudRow");
  const fila = SolicitudRow({ solicitud: { ...mostrada, documentos: 0 } });
  const columnas = fila.props.children;
  const datoBcra = columnas[3].props.children[0].props.children;
  assert.equal(datoBcra.props.etiqueta, "BCRA");
  assert.equal(datoBcra.props.children.props.children, mostrada.situacionBcra);
  assert.equal(columnas[4].props.children[0].props.children, mostrada.rubro);
  assert.equal(columnas[5].props.children[0].props.estado, mostrada.estado);
});

test("la página filtra todo el listado antes de paginar y conserva los filtros en los enlaces", async () => {
  const anteriores = Array.from({ length: 12 }, (_, i) => solicitud(`otra-${i}`, "PENDIENTE", { Actividad: "Industria", BCRA: 2 }));
  const datos = [...anteriores, ...solicitudes];
  const componentes = {};
  const nombres = ["EncabezadoAltas", "FiltrosAltas", "InformeAltas", "MetricasAlta", "Paginacion", "SolicitudesTable"];
  for (const nombre of nombres) componentes[`@/components/solicitudes/${nombre}`] = { [nombre]: () => null };
  for (const nombre of ["ProblemaDatos", "BotonTelegram", "CopiarLink", "Icono"]) {
    componentes[`@/components/ui/${nombre}`] = { [nombre]: () => null };
  }
  const cargarPagina = cargador({
    ...componentes,
    "next/link": { default: () => null, __esModule: true },
    "@/lib/db/lectura": { leerDatos: async () => ({ datos, error: null }) },
    "@/lib/db/solicitudes": { getAll: async () => datos },
    "@/lib/db/decisiones-alta": { ultimasDecisiones: async () => ({}) },
    "@/lib/notificaciones/telegram": { telegramConfigurado: () => false },
    "@/lib/solicitudes/evaluacion": { evaluarPorReglas: () => ({ puntaje: 50 }) },
    "@/lib/solicitudes/informe": { calcularInformeAltas: () => ({}), esPeriodoInformeAltas: () => false },
  });
  const pagina = cargarPagina("@/app/(dashboard)/solicitudes/page").default;
  const params = { actividad: "construccion", situacionBcra: "1", estado: "APROBADO", pagina: "20" };
  const resultado = await pagina({ searchParams: Promise.resolve(params) });
  const hijos = resultado.props.children.filter(Boolean);
  const panel = hijos.find((hijo) => hijo.props.children?.some?.((elemento) => elemento.type === componentes["@/components/solicitudes/SolicitudesTable"].SolicitudesTable));
  const [tabla, paginacion] = panel.props.children;
  assert.deepEqual(ids(tabla.props.solicitudes), ["aprobada"]);
  assert.equal(tabla.props.solicitudes[0].situacionBcra, "1 · Normal");
  const controles = hijos.find((hijo) => hijo.type === componentes["@/components/solicitudes/FiltrosAltas"].FiltrosAltas);
  assert.equal(controles.props.opciones.situacionBcra["1"], tabla.props.solicitudes[0].situacionBcra);
  assert.equal(tabla.props.vista, "historial", "un estado decidido se busca en el historial (ya no hay vista Todas)");
  assert.equal(paginacion.props.filtradas, 1);
  assert.equal(paginacion.props.pagina, 1);
  assert.deepEqual({ ...paginacion.props.params }, params);
  const navegacion = hijos.find((hijo) => hijo.type === "nav");
  const pestañaPendientes = navegacion.props.children.find((hijo) => hijo.props.children[0] === "Pendientes");
  assert.equal(pestañaPendientes.props.children[2], 1);
  const enlace = new URL(pestañaPendientes.props.href, "http://localhost");
  assert.equal(enlace.searchParams.get("actividad"), params.actividad);
  assert.equal(enlace.searchParams.get("situacionBcra"), params.situacionBcra);
  assert.equal(enlace.searchParams.has("estado"), false);
  assert.equal(enlace.searchParams.has("pagina"), false);

  // El dato guardado de BCRA prevalece sobre el ejemplo de Nosis. La actividad
  // del filtro coincide con la actividad de Nosis que muestra la tabla.
  const conNosis = solicitud("con-nosis", "APROBADO", { CUIT: "30-71234567-8", Actividad: "Actividad original", "Situación BCRA": 6 });
  datos.push(conNosis);
  const { datosNosis } = cargarPagina("@/lib/solicitudes/nosis");
  const { normalizarEncabezado } = cargarPagina("@/lib/utils/strings");
  const nosis = datosNosis(conNosis.datos.CUIT, conNosis.datos, conNosis.email);
  const nuevosParams = { actividad: normalizarEncabezado(nosis.actividad), situacionBcra: "6", estado: "APROBADO" };
  const nuevaPagina = await pagina({ searchParams: Promise.resolve(nuevosParams) });
  const nuevoPanel = nuevaPagina.props.children.find((hijo) => hijo.props.children?.some?.((elemento) => elemento.type === componentes["@/components/solicitudes/SolicitudesTable"].SolicitudesTable));
  const nuevaTabla = nuevoPanel.props.children[0];
  assert.deepEqual(ids(nuevaTabla.props.solicitudes), ["con-nosis"]);
  assert.equal(nuevaTabla.props.solicitudes[0].rubro, nosis.actividad);
  assert.equal(nuevaTabla.props.solicitudes[0].situacionBcra, "6 · Irrecuperable por disposición técnica");
});
