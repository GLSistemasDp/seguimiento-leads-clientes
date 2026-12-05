import { test } from "node:test";
import assert from "node:assert/strict";
import { randomInt } from "node:crypto";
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
const { VENDEDORES, EQUIPO_USUARIOS, vendedoresPara, errorAprobacion, usuarioWebDe, generarClave, LARGO_CLAVE, clienteDeSolicitud } = cargar("@/lib/solicitudes/aprobacion", cache);
const { mensajeAltaAprobada } = cargar("@/lib/notificaciones/mensajes", cache);

test("vendedores: Ventas 1 a 10; un cliente USUARIO solo al equipo USUARIOS", () => {
  assert.equal(VENDEDORES.length, 10);
  assert.equal(VENDEDORES[0], "Ventas 1");
  assert.equal(VENDEDORES[9], "Ventas 10");
  assert.deepEqual(Array.from(vendedoresPara(true)), [EQUIPO_USUARIOS]);
  assert.equal(vendedoresPara(false).length, 10);
});

test("la aprobacion valida las tres respuestas", () => {
  const cuit = "30-71234567-8";
  assert.equal(errorAprobacion({ esUsuario: false, vendedor: "Ventas 3", crearUsuarioWeb: true }, cuit), null);
  assert.equal(errorAprobacion({ esUsuario: true, vendedor: EQUIPO_USUARIOS, crearUsuarioWeb: false }, cuit), null);
  assert.match(errorAprobacion(undefined, cuit), /USUARIO/);
  assert.match(errorAprobacion({ esUsuario: false, vendedor: "", crearUsuarioWeb: true }, cuit), /vendedor/);
  assert.match(errorAprobacion({ esUsuario: false, vendedor: "Ventas 11", crearUsuarioWeb: true }, cuit), /vendedor/);
  assert.match(errorAprobacion({ esUsuario: true, vendedor: "Ventas 2", crearUsuarioWeb: true }, cuit), /Equipo Usuarios/, "un USUARIO no va a un vendedor comun");
  assert.match(errorAprobacion({ esUsuario: false, vendedor: EQUIPO_USUARIOS, crearUsuarioWeb: true }, cuit), /vendedor/, "el equipo USUARIOS es solo para USUARIOS");
  assert.match(errorAprobacion({ esUsuario: false, vendedor: "Ventas 1" }, cuit), /usuario web/);
  assert.match(errorAprobacion({ esUsuario: false, vendedor: "Ventas 1", crearUsuarioWeb: true }, "123"), /CUIT de 11/);
  assert.equal(errorAprobacion({ esUsuario: false, vendedor: "Ventas 1", crearUsuarioWeb: false }, ""), null, "sin CUIT se aprueba sin usuario web");
});

test("el usuario web es el CUIT sin guiones", () => {
  assert.equal(usuarioWebDe("30-71234567-8"), "30712345678");
  assert.equal(usuarioWebDe("20 28456789 8"), "20284567898");
  assert.equal(usuarioWebDe("3071"), null);
});

test("la contrasena es aleatoria, de 12 caracteres, con minuscula, mayuscula y numero, sin caracteres confusos", () => {
  const claves = Array.from({ length: 300 }, () => generarClave(randomInt));
  for (const clave of claves) {
    assert.equal(clave.length, LARGO_CLAVE);
    assert.match(clave, /[a-z]/);
    assert.match(clave, /[A-Z]/);
    assert.match(clave, /[2-9]/);
    assert.doesNotMatch(clave, /[0O1lI]/, clave);
  }
  assert.equal(new Set(claves).size, claves.length, "no se repiten");
});

test("los datos del cliente salen del formulario", () => {
  const cliente = clienteDeSolicitud({
    nombre: "El Tornillo S.A.",
    email: "compras@eltornillo.com.ar",
    datos: {
      "Razón social": "El Tornillo S.A.", "Nombre de fantasía": "El Tornillo", "Tipo de contribuyente": "Empresa (persona jurídica)",
      CUIT: "30-71234567-8", Teléfono: "1143001000", Responsable: "Juan Pérez", "Dirección legal": "Av. Siempreviva 742, Buenos Aires, Argentina",
      "Tipo de industria": "Metalúrgica", "Página web": "https://www.eltornillo.com.ar",
    },
  });
  assert.equal(cliente.cuit, "30-71234567-8");
  assert.equal(cliente.responsable, "Juan Pérez");
  assert.equal(cliente.actividad, "Metalúrgica");
  assert.equal(cliente.web, "https://www.eltornillo.com.ar");
  assert.equal(clienteDeSolicitud({ nombre: "X", email: "", datos: { "Página web": "No tiene" } }).web, "", "'No tiene' no es una web");
});

test("el aviso de Telegram lleva los datos, el vendedor y el usuario y la contrasena", () => {
  const cliente = { razonSocial: "El Tornillo S.A.", nombreFantasia: "El Tornillo", tipoContribuyente: "Empresa (persona jurídica)", cuit: "30-71234567-8", email: "compras@eltornillo.com.ar", telefono: "1143001000", responsable: "Juan Pérez", direccion: "Av. Siempreviva 742", actividad: "Metalúrgica", web: "" };
  const texto = mensajeAltaAprobada(cliente, { esUsuario: false, vendedor: "Ventas 3", usuarioWeb: "30712345678" }, "Ab3kPq9xZr2m", "https://crm.example", "s1");
  for (const parte of ["Alta de cliente aprobada", "*El Tornillo S.A.* (El Tornillo)", "CUIT: 30-71234567-8", "Responsable: Juan Pérez", "*Cliente USUARIO:* No", "*Vendedor asignado:* Ventas 3", "Usuario: `30712345678`", "Contraseña: `Ab3kPq9xZr2m`", "[Ver solicitud](https://crm.example/solicitudes/s1)"]) {
    assert.ok(texto.includes(parte), `falta: ${parte}`);
  }
  assert.ok(!texto.includes("Web:"), "sin web no se muestra la linea");
  const sinUsuario = mensajeAltaAprobada(cliente, { esUsuario: true, vendedor: "Equipo Usuarios", usuarioWeb: null }, null, "", "s1");
  assert.ok(sinUsuario.includes("Sin usuario web") && sinUsuario.includes("*Cliente USUARIO:* Sí") && !sinUsuario.includes("Contraseña"));
});

test("Telegram muestra usuario y contrasena en monoespaciado, faciles de copiar", () => {
  const { aHtmlTelegram } = cargar("@/lib/notificaciones/telegram", cache);
  assert.equal(aHtmlTelegram("Usuario: `30712345678`"), "Usuario: <code>30712345678</code>");
  assert.equal(aHtmlTelegram("*Hola* `a<b`"), "<b>Hola</b> <code>a&lt;b</code>", "se escapa antes de formatear");
});
