"use client";

import { useState } from "react";
import { cambiarEstado } from "@/components/solicitudes/cambiar-estado";
import { Button } from "@/components/ui/Button";
import { Icono } from "@/components/ui/Icono";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { EQUIPO_USUARIOS, usuarioWebDe, vendedoresPara } from "@/lib/solicitudes/aprobacion";
import type { ResultadoAprobacion } from "@/lib/solicitudes/aprobacion";
import type { Estado } from "@/types/solicitud";

/** Lo minimo de una solicitud para aprobarla. */
export type Aprobable = { id: string; nombre: string; cuit: string; estado: Estado };

type Resultado = { solicitud: Aprobable } & ({ ok: true; datos: ResultadoAprobacion } | { ok: false; error: string });

const campo =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500";

function Copiar({ texto, etiqueta }: { texto: string; etiqueta: string }) {
  const { mostrar } = useToast();
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(texto);
          mostrar(`${etiqueta} copiado.`, "exito");
        } catch {
          mostrar("No se pudo copiar al portapapeles.", "error");
        }
      }}
      aria-label={`Copiar ${etiqueta.toLowerCase()}`}
      title={`Copiar ${etiqueta.toLowerCase()}`}
      className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
    >
      <Icono nombre="copiar" className="size-3.5" />
    </button>
  );
}

/** Todo lo de un alta aprobada en texto, para pegar donde haga falta. */
function textoAlta({ cliente, aprobacion, clave }: ResultadoAprobacion): string {
  return [
    `Alta aprobada: ${cliente.razonSocial}`,
    cliente.cuit && `CUIT: ${cliente.cuit}`,
    cliente.tipoContribuyente && `Tipo: ${cliente.tipoContribuyente}`,
    cliente.email && `Email: ${cliente.email}`,
    cliente.telefono && `Teléfono: ${cliente.telefono}`,
    cliente.responsable && `Responsable: ${cliente.responsable}`,
    cliente.direccion && `Dirección: ${cliente.direccion}`,
    `Cliente USUARIO: ${aprobacion.esUsuario ? "Sí" : "No"}`,
    `Vendedor asignado: ${aprobacion.vendedor}`,
    aprobacion.usuarioWeb && clave ? `Plataforma de clientes · usuario: ${aprobacion.usuarioWeb} · contraseña: ${clave}` : "Sin usuario web",
  ]
    .filter(Boolean)
    .join("\n");
}

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  if (!valor) return null;
  return (
    <div className="flex gap-2 text-sm">
      <dt className="w-28 shrink-0 text-slate-500">{etiqueta}</dt>
      <dd className="min-w-0 break-words text-slate-900">{valor}</dd>
    </div>
  );
}

function TarjetaResultado({ resultado }: { resultado: Resultado }) {
  if (!resultado.ok) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
        <strong>{resultado.solicitud.nombre}:</strong> no se pudo aprobar. {resultado.error}
      </div>
    );
  }
  const { cliente, aprobacion, clave, telegram } = resultado.datos;
  return (
    <section className="overflow-hidden rounded-xl border border-emerald-200">
      <header className="flex items-center justify-between gap-2 bg-emerald-50 px-4 py-2.5">
        <p className="flex items-center gap-2 font-semibold text-emerald-900">
          <Icono nombre="check" className="size-4" />
          {cliente.razonSocial}
        </p>
        <Copiar texto={textoAlta(resultado.datos)} etiqueta="Resumen del alta" />
      </header>
      <div className="grid gap-4 p-4 md:grid-cols-2">
        <dl className="flex flex-col gap-1">
          <p className="mb-1 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">Datos del cliente</p>
          <Dato etiqueta="CUIT" valor={cliente.cuit} />
          <Dato etiqueta="Tipo" valor={cliente.tipoContribuyente} />
          <Dato etiqueta="Fantasía" valor={cliente.nombreFantasia !== cliente.razonSocial ? cliente.nombreFantasia : ""} />
          <Dato etiqueta="Actividad" valor={cliente.actividad} />
          <Dato etiqueta="Responsable" valor={cliente.responsable} />
          <Dato etiqueta="Email" valor={cliente.email} />
          <Dato etiqueta="Teléfono" valor={cliente.telefono} />
          <Dato etiqueta="Dirección" valor={cliente.direccion} />
          <Dato etiqueta="Web" valor={cliente.web} />
        </dl>
        <div className="flex flex-col gap-3">
          <dl className="flex flex-col gap-1">
            <p className="mb-1 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">Asignación</p>
            <Dato etiqueta="Cliente USUARIO" valor={aprobacion.esUsuario ? "Sí" : "No"} />
            <Dato etiqueta="Vendedor" valor={aprobacion.vendedor} />
          </dl>
          <div className="rounded-lg border border-blue-200 bg-blue-50/60 p-3">
            <p className="text-[11px] font-semibold tracking-wide text-blue-900 uppercase">Plataforma de clientes</p>
            {aprobacion.usuarioWeb && clave ? (
              <>
                <p className="mt-1.5 flex items-center justify-between gap-2 text-sm">
                  <span className="text-slate-600">Usuario</span>
                  <span className="flex items-center gap-1 font-mono font-semibold text-slate-900">
                    {aprobacion.usuarioWeb}
                    <Copiar texto={aprobacion.usuarioWeb} etiqueta="Usuario" />
                  </span>
                </p>
                <p className="flex items-center justify-between gap-2 text-sm">
                  <span className="text-slate-600">Contraseña</span>
                  <span className="flex items-center gap-1 font-mono font-semibold text-slate-900">
                    {clave}
                    <Copiar texto={clave} etiqueta="Contraseña" />
                  </span>
                </p>
                <p className="mt-1 text-[11px] text-blue-900/80">Se muestra solo ahora. Pedile al cliente que la cambie al ingresar.</p>
              </>
            ) : (
              <p className="mt-1 text-sm text-slate-600">No se creó usuario web.</p>
            )}
          </div>
          <p className={`flex items-start gap-1.5 text-xs ${telegram.ok ? "text-emerald-700" : "text-amber-800"}`}>
            <Icono nombre={telegram.ok ? "check" : "alerta"} className="mt-px size-3.5 shrink-0" />
            {telegram.ok ? telegram.detalle : `Telegram: no se pudo avisar (${telegram.detalle}). Pasá los datos a mano.`}
          </p>
        </div>
      </div>
    </section>
  );
}

/**
 * Aprobar una o varias solicitudes: primero las preguntas (es USUARIO,
 * vendedor asignado y usuario web) y despues, los datos que se generaron.
 */
export function ModalAprobacion({
  solicitudes,
  onCancelar,
  onTerminado,
}: {
  /** null = cerrado. */
  solicitudes: readonly Aprobable[] | null;
  onCancelar: () => void;
  /** Al cerrar el resultado (con al menos una aprobada): hay que refrescar. */
  onTerminado: () => void;
}) {
  const [esUsuario, setEsUsuario] = useState<boolean | null>(null);
  const [vendedor, setVendedor] = useState("");
  const [crearUsuarioWeb, setCrearUsuarioWeb] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [resultados, setResultados] = useState<Resultado[] | null>(null);
  const [previas, setPrevias] = useState(solicitudes);

  // Cada apertura arranca de cero.
  if (solicitudes !== previas) {
    setPrevias(solicitudes);
    setEsUsuario(null);
    setVendedor("");
    setCrearUsuarioWeb(true);
    setResultados(null);
  }
  if (!solicitudes || solicitudes.length === 0) return null;

  const varias = solicitudes.length > 1;
  const sinCuit = solicitudes.filter((solicitud) => !usuarioWebDe(solicitud.cuit));
  const rechazadas = solicitudes.filter((solicitud) => solicitud.estado === "RECHAZADO");
  const listo = esUsuario !== null && vendedor !== "" && !enviando;

  function elegirUsuario(valor: boolean) {
    setEsUsuario(valor);
    // Un USUARIO lo atiende el equipo completo: queda elegido solo.
    setVendedor(valor ? EQUIPO_USUARIOS : vendedor === EQUIPO_USUARIOS ? "" : vendedor);
  }

  async function confirmar() {
    if (esUsuario === null || !solicitudes) return;
    setEnviando(true);
    const salida: Resultado[] = [];
    // De a una: cada alta genera su propia contrasena y su aviso.
    for (const solicitud of solicitudes) {
      const respuesta = await cambiarEstado(solicitud.id, "APROBADO", undefined, {
        esUsuario,
        vendedor,
        crearUsuarioWeb: crearUsuarioWeb && Boolean(usuarioWebDe(solicitud.cuit)),
      });
      salida.push(
        respuesta.ok && respuesta.aprobacion
          ? { solicitud, ok: true, datos: respuesta.aprobacion }
          : { solicitud, ok: false, error: respuesta.ok ? "La respuesta vino incompleta." : respuesta.error },
      );
    }
    setEnviando(false);
    setResultados(salida);
  }

  if (resultados) {
    const aprobadas = resultados.filter((resultado) => resultado.ok).length;
    const cerrar = () => (aprobadas > 0 ? onTerminado() : onCancelar());
    return (
      <Modal
        abierto
        ancho="xl"
        titulo={aprobadas === resultados.length ? (varias ? `${aprobadas} altas aprobadas` : "Alta aprobada") : `Se aprobaron ${aprobadas} de ${resultados.length}`}
        onCerrar={cerrar}
        acciones={<Button onClick={cerrar}>Listo</Button>}
      >
        <div className="flex flex-col gap-4">
          {resultados.map((resultado) => (
            <TarjetaResultado key={resultado.solicitud.id} resultado={resultado} />
          ))}
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      abierto
      ancho="lg"
      titulo={varias ? `Aprobar ${solicitudes.length} solicitudes` : `Aprobar alta · ${solicitudes[0].nombre}`}
      onCerrar={enviando ? () => undefined : onCancelar}
      acciones={
        <>
          <Button variante="secundario" onClick={onCancelar} disabled={enviando}>
            Cancelar
          </Button>
          <Button onClick={() => void confirmar()} disabled={!listo}>
            <Icono nombre="check" className="size-3.5" />
            {enviando ? "Aprobando…" : varias ? `Aprobar ${solicitudes.length}` : "Confirmar aprobación"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        {varias ? (
          <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
            Las respuestas se aplican a las {solicitudes.length} solicitudes: {solicitudes.map((solicitud) => solicitud.nombre).join(", ")}.
          </p>
        ) : null}
        {rechazadas.length > 0 ? (
          <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            <Icono nombre="alerta" className="mt-0.5 size-4 shrink-0" />
            {varias ? `${rechazadas.length} de ellas estaban rechazadas.` : "Esta solicitud estaba rechazada."} Al aprobarla cambia la decisión.
          </p>
        ) : null}

        <fieldset>
          <legend className="text-sm font-medium text-slate-800">¿El cliente es USUARIO?</legend>
          <p className="text-xs text-slate-500">Grandes empresas que atiende el equipo completo.</p>
          <div className="mt-2 grid grid-cols-2 gap-2" role="radiogroup">
            {[true, false].map((valor) => (
              <button
                key={String(valor)}
                type="button"
                role="radio"
                aria-checked={esUsuario === valor}
                onClick={() => elegirUsuario(valor)}
                className={`rounded-lg border px-3 py-2 text-sm font-medium ${
                  esUsuario === valor ? "border-blue-600 bg-blue-50 text-blue-900" : "border-slate-200 text-slate-700 hover:bg-slate-50"
                }`}
              >
                {valor ? "Sí, es USUARIO" : "No"}
              </button>
            ))}
          </div>
        </fieldset>

        <label className="flex flex-col gap-1 text-sm font-medium text-slate-800">
          Vendedor asignado
          <select
            value={vendedor}
            onChange={(evento) => setVendedor(evento.target.value)}
            disabled={esUsuario === null}
            className={`${campo} disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400`}
          >
            <option value="">{esUsuario === null ? "Primero respondé si es USUARIO" : "Elegí el vendedor…"}</option>
            {vendedoresPara(esUsuario ?? false).map((nombre) => (
              <option key={nombre} value={nombre}>
                {nombre}
              </option>
            ))}
          </select>
          {esUsuario ? <span className="text-xs font-normal text-slate-500">Los clientes USUARIO los atiende el {EQUIPO_USUARIOS}.</span> : null}
        </label>

        <div className="rounded-lg border border-slate-200 p-3">
          <label className="flex cursor-pointer items-start gap-2 text-sm">
            <input type="checkbox" checked={crearUsuarioWeb} onChange={(evento) => setCrearUsuarioWeb(evento.target.checked)} className="mt-0.5 size-4 accent-blue-700" />
            <span>
              <span className="font-medium text-slate-800">Crear usuario web</span>
              <span className="block text-xs text-slate-500">
                Para la plataforma de clientes. El usuario es el CUIT y la contraseña la genera el sistema al confirmar.
                {!varias && usuarioWebDe(solicitudes[0].cuit) ? ` Usuario: ${usuarioWebDe(solicitudes[0].cuit)}.` : ""}
              </span>
            </span>
          </label>
          {crearUsuarioWeb && sinCuit.length > 0 ? (
            <p className="mt-2 text-xs text-amber-800">
              {varias ? `${sinCuit.map((solicitud) => solicitud.nombre).join(", ")}: sin CUIT válido, se aprueban sin usuario web.` : "Sin un CUIT de 11 números no se puede crear el usuario web: se aprueba sin él."}
            </p>
          ) : null}
          <p className="mt-2 text-[11px] text-slate-400">Propuesta genérica: todavía no está conectado al ERP.</p>
        </div>

        <p className="text-xs text-slate-500">Al confirmar se muestran los datos generados y se avisa al grupo de Telegram de altas, con el usuario y la contraseña.</p>
      </div>
    </Modal>
  );
}
