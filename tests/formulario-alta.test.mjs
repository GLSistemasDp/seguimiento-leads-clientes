import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

function cargar(nombre, cache = new Map()) {
  const mocks = { "server-only": {}, react: { cache: (funcion) => funcion } };
  if (mocks[nombre]) return mocks[nombre];
  if (cache.has(nombre)) return cache.get(nombre);
  const archivo = nombre.replace("@/", "src/") + ".ts";
  const codigo = ts.transpileModule(fs.readFileSync(archivo, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const modulo = { exports: {} };
  cache.set(nombre, modulo.exports);
  vm.runInNewContext(codigo, { module: modulo, exports: modulo.exports, require: (otro) => cargar(otro, cache), Date, Map, Set, console, Intl, URL, Error, process: { env: {} } }, { filename: archivo });
  cache.set(nombre, modulo.exports);
  return modulo.exports;
}

const cache = new Map();
const { validarAlta, documentosDe, normalizarWeb, tipoDeSolicitud, TIPOS_CONTRIBUYENTE } = cargar("@/lib/altas/formulario-alta", cache);
const { evaluarPorReglas } = cargar("@/lib/solicitudes/evaluacion", cache);

const transportista = { fantasia: "Expreso Sur", razonSocial: "", cuit: "", direccion: "", telefono: "11 4000-1000", destino: "Córdoba" };
function formulario(extra = {}) {
  return {
    canal: "Web",
    tipoContribuyente: "EMPRESA",
    nombreFantasia: "El Tornillo",
    razonSocial: "El Tornillo S.A.",
    cuit: "30-71234567-8",
    telefono: "1143001000",
    responsable: "Juan Pérez",
    email: "compras@eltornillo.com.ar",
    direcciones: { legal: { direccion: "Av. Siempreviva 742", provincia: "Buenos Aires" } },
    industria: "Metalúrgica",
    paginaWeb: "www.eltornillo.com.ar",
    sinPaginaWeb: false,
    retiraCliente: false,
    usaTransporte: true,
    transportistas: [transportista],
    referencias: [
      { empresa: "Proveedora Sur", email: "ventas@sur.com.ar", telefono: "" },
      { empresa: "Bulonera Oeste", email: "", telefono: "1140002000" },
      { empresa: "Distribuidora Norte", email: "ventas@norte.com.ar", telefono: "" },
    ],
    aceptaTerminos: true,
    ...extra,
  };
}
const validar = (extra) => validarAlta(formulario(extra), "2026-12-05");
const error = (extra) => {
  try {
    validar(extra);
  } catch (causa) {
    return causa.message;
  }
  return null;
};

// --- Cualquier CUIT: empresas y personas fisicas ---------------------------------------

test("acepta empresas, responsables inscriptos y monotributistas con su CUIT", () => {
  const monotributista = validar({ tipoContribuyente: "MONOTRIBUTISTA", razonSocial: "Juan Pérez", cuit: "20-28456789-8" });
  assert.equal(monotributista.tipo, "MONOTRIBUTISTA");
  assert.equal(monotributista.datos["Tipo de contribuyente"], "Monotributista");
  assert.equal(monotributista.datos.CUIT, "20-28456789-8");
  assert.equal(validar({ tipoContribuyente: "RESPONSABLE_INSCRIPTO", cuit: "27-12345678-0" }).datos["Tipo de contribuyente"], "Responsable inscripto (persona física)");
  assert.equal(validar({}).datos["Tipo de contribuyente"], "Empresa (persona jurídica)");
  assert.match(error({ tipoContribuyente: "" }), /tipo de contribuyente/);
  assert.match(error({ tipoContribuyente: "COOPERATIVA_LUNAR" }), /tipo de contribuyente/);
  assert.match(error({ cuit: "20-1234" }), /11 números/);
});

test("cada tipo pide sus documentos: la empresa los 8, el monotributista la constancia de CUIT", () => {
  const etiquetas = (lista) => Array.from(lista, (documento) => documento.etiqueta);
  assert.equal(documentosDe("EMPRESA").obligatorios.length, 8);
  assert.equal(documentosDe("EMPRESA").opcionales.length, 0);
  assert.deepEqual(etiquetas(documentosDe("MONOTRIBUTISTA").obligatorios), ["Constancia de CUIT"]);
  assert.deepEqual(etiquetas(documentosDe("MONOTRIBUTISTA").opcionales), ["Legajo impositivo", "Formulario CM05"]);
  assert.deepEqual(etiquetas(documentosDe("RESPONSABLE_INSCRIPTO").obligatorios).sort(), ["Constancia de CUIT", "Declaración jurada de IVA", "Legajo impositivo", "Última DDJJ de Ganancias"].sort());
  // Ningun tipo pide estatuto ni balance a una persona fisica.
  for (const tipo of ["MONOTRIBUTISTA", "RESPONSABLE_INSCRIPTO"]) {
    const todos = [...etiquetas(documentosDe(tipo).obligatorios), ...etiquetas(documentosDe(tipo).opcionales)];
    assert.ok(!todos.includes("Contrato social / Estatuto") && !todos.includes("Último balance"), tipo);
  }
  assert.equal(tipoDeSolicitud({ "Tipo de contribuyente": "Monotributista" }), "MONOTRIBUTISTA");
  assert.equal(tipoDeSolicitud({}), "EMPRESA", "las solicitudes de antes del cambio son empresas");
  assert.equal(Object.keys(TIPOS_CONTRIBUYENTE).length, 3);
});

test("la clasificacion cuenta solo los documentos que corresponden al tipo", () => {
  const datosMonotributista = { "Tipo de contribuyente": "Monotributista", "Constancia de CUIT": "/api/adjuntos/1", Firma: "/api/adjuntos/2" };
  const monotributista = evaluarPorReglas({ nombre: "Juan Pérez", email: "juan@perez.com.ar", datos: datosMonotributista });
  assert.ok(monotributista.fortalezas.includes("Documentación completa"), "con la constancia de CUIT tiene todo");
  const empresa = evaluarPorReglas({ nombre: "El Tornillo S.A.", email: "compras@eltornillo.com.ar", datos: { ...datosMonotributista, "Tipo de contribuyente": "Empresa (persona jurídica)" } });
  assert.ok(empresa.riesgos.some((riesgo) => /documentación \(1 de 8\)/i.test(riesgo)), "a una empresa le faltan 7");
});

// --- Pagina web --------------------------------------------------------------------------

test("pide la pagina web, salvo que marquen que no tienen", () => {
  assert.equal(validar({}).datos["Página web"], "https://www.eltornillo.com.ar");
  assert.equal(validar({ paginaWeb: "https://eltornillo.com.ar/contacto/" }).datos["Página web"], "https://eltornillo.com.ar/contacto");
  assert.equal(validar({ paginaWeb: "", sinPaginaWeb: true }).datos["Página web"], "No tiene");
  assert.match(error({ paginaWeb: "" }), /página web/i);
  assert.match(error({ paginaWeb: "mi empresa" }), /página web no es válida/);
  assert.match(error({ paginaWeb: "localhost" }), /página web no es válida/);
  assert.equal(normalizarWeb("ftp://algo.com"), null);
  assert.equal(normalizarWeb("Tornillo.COM.ar"), "https://tornillo.com.ar");
});

// --- Transportistas ------------------------------------------------------------------------

test("se pueden cargar varios transportistas", () => {
  const segundo = { ...transportista, fantasia: "Cruz del Sur", telefono: "11 4919-0000", destino: "Rosario" };
  const datos = validar({ transportistas: [transportista, segundo] }).datos;
  assert.match(datos.Transportista, /^Expreso Sur · Tel\. 11 4000-1000 · Destino: Córdoba$/);
  assert.match(datos["Transportista 2"], /^Cruz del Sur/);
  assert.equal(datos["Transportista 3"], undefined);
  // Los bloques vacios se ignoran; uno a medias no.
  assert.equal(validar({ transportistas: [transportista, { fantasia: "", telefono: "" }] }).datos["Transportista 2"], undefined);
  assert.match(error({ transportistas: [transportista, { ...segundo, telefono: "" }] }), /Transportista 2 · teléfono/);
  assert.match(error({ transportistas: [] }), /Transportista · nombre/);
  // Hasta cinco.
  const muchos = Array.from({ length: 8 }, (_, indice) => ({ ...transportista, fantasia: `T${indice}` }));
  assert.equal(Object.keys(validar({ transportistas: muchos }).datos).filter((clave) => clave.startsWith("Transportista")).length, 5);
  // Sin transporte no se guardan, y el formato anterior (un solo objeto) sigue andando.
  assert.equal(validar({ usaTransporte: false, retiraCliente: true }).datos.Transportista, undefined);
  const anterior = formulario({ transportista });
  delete anterior.transportistas;
  assert.match(validarAlta(anterior, "2026-12-05").datos.Transportista, /^Expreso Sur/);
});

test("la pagina web se muestra como dato, no como documento adjunto", () => {
  const { separarDocumentos } = cargar("@/lib/solicitudes/documentos", cache);
  const { documentos, textos } = separarDocumentos({ "Página web": "https://www.eltornillo.com.ar", "Constancia de CUIT": "/api/adjuntos/1" });
  assert.deepEqual(Array.from(documentos, (documento) => documento.campo), ["Constancia de CUIT"]);
  assert.deepEqual(Array.from(textos, (dato) => dato.campo), ["Página web"]);
});
