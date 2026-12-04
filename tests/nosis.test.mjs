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
  vm.runInNewContext(codigo, { module: modulo, exports: modulo.exports, require: (otro) => cargar(otro, cache), Date, Map, Set, console, Intl, Math, process: { env: {} } }, { filename: archivo });
  cache.set(nombre, modulo.exports);
  return modulo.exports;
}

const { datosNosis, semaforoBcra, semaforoScore, SITUACIONES_BCRA } = cargar("@/lib/solicitudes/nosis");
const { linkNosis, NOSIS_MANAGER } = cargar("@/lib/solicitudes/evaluacion");

test("el link de Nosis lleva a sac34 con el CUIT para el autocompletado", () => {
  assert.equal(NOSIS_MANAGER, "https://sac34.nosis.com/net/manager");
  assert.equal(linkNosis("30-71234567-8").url, "https://sac34.nosis.com/net/manager#cuit=30712345678");
  assert.equal(linkNosis("123"), null);
});

test("los datos de Nosis de ejemplo son estables por CUIT y estan marcados como ejemplo", () => {
  const uno = datosNosis("30-71234567-8", {}, "compras@empresa.com.ar");
  const otraVez = datosNosis("30712345678", {}, "compras@empresa.com.ar");
  assert.equal(JSON.stringify(uno), JSON.stringify(otraVez), "mismo CUIT, mismos datos (con o sin guiones)");
  assert.equal(uno.origen, "ejemplo");
  assert.equal(datosNosis("30-1", {}, ""), null, "sin CUIT valido no hay datos");
  assert.equal(datosNosis("", {}, ""), null);
});

test("los valores quedan en rangos coherentes", () => {
  for (let indice = 0; indice < 300; indice += 1) {
    const cuit = `30${String(70000000 + indice * 7919).padStart(8, "0")}${indice % 10}`;
    const datos = datosNosis(cuit, {}, "");
    assert.ok(datos.situacionBcra >= 1 && datos.situacionBcra <= 6 && SITUACIONES_BCRA[datos.situacionBcra]);
    assert.ok(datos.score >= 1 && datos.score <= 999, `score ${datos.score}`);
    assert.ok(datos.chequesRechazados.cantidad >= 0);
    assert.equal(datos.chequesRechazados.cantidad === 0, datos.chequesRechazados.monto === 0);
    assert.ok(datos.facturacionAnual > 0 && datos.facturacionAnual % 1_000_000 === 0);
    assert.ok(datos.empleados >= 1);
    assert.ok(datos.actividad);
  }
});

test("usa lo que cargo la empresa: telefono y empleados del formulario, web del dominio del mail", () => {
  const datos = datosNosis("30-71234567-8", { Teléfono: "11 4300-9090", "Cantidad de empleados": "42" }, "compras@metalrioplata.com.ar");
  assert.equal(datos.telefono, "11 4300-9090");
  assert.equal(datos.empleados, 42);
  assert.equal(datos.web, "www.metalrioplata.com.ar");
  assert.equal(datosNosis("30-71234567-8", {}, "juan.perez@gmail.com").web, "", "un mail personal no es la web de la empresa");
});

test("semaforos: BCRA 1 verde, 2 ambar, 3 o peor rojo; score 700+ verde, 400+ ambar", () => {
  assert.deepEqual([1, 2, 3, 5].map(semaforoBcra), ["verde", "ambar", "rojo", "rojo"]);
  assert.deepEqual([850, 700, 699, 400, 399].map(semaforoScore), ["verde", "verde", "ambar", "ambar", "rojo"]);
});

test("montos en corto, en millones", () => {
  const { montoCorto } = cargar("@/lib/solicitudes/nosis");
  assert.equal(montoCorto(4_515_000_000), "$ 4.515 M");
  assert.equal(montoCorto(235_000_000), "$ 235 M");
  assert.equal(montoCorto(4_596_015), "$ 4,6 M");
  assert.equal(montoCorto(850_000), "$ 850 mil");
  assert.equal(montoCorto(0), "$ 0");
});
