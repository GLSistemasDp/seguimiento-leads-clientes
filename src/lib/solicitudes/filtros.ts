import { TEXTOS_SIN_INFORMAR_ALTA } from "@/lib/solicitudes/presentacion";
import { normalizarEncabezado } from "@/lib/utils/strings";
import type { Estado } from "@/types/solicitud";

export const SIN_INFORMAR = "__sin_informar__";

export type FiltrosAltas = {
  actividad: string;
  situacionBcra: string;
  estado: Estado | "";
};

/** Valores ya preparados para mostrar en cada fila de la tabla. */
type DatosFiltrablesAlta = {
  rubro: string;
  situacionBcra: string;
  estado: Estado;
};

type CampoFiltrable = "rubro" | "situacionBcra";

function claveCampo(valor: string, campo: CampoFiltrable): string {
  if (campo === "situacionBcra") {
    const numero = valor.trim().match(/^([1-6])(?:\s*[·-].*)?$/)?.[1];
    if (numero) return numero;
  }
  const normalizado = normalizarEncabezado(valor);
  return !normalizado || normalizado === normalizarEncabezado(TEXTOS_SIN_INFORMAR_ALTA[campo])
    ? SIN_INFORMAR
    : normalizado;
}

function coincide(valor: string, filtro: string, campo: CampoFiltrable): boolean {
  return !filtro || claveCampo(valor, campo) === (filtro === SIN_INFORMAR ? filtro : claveCampo(filtro, campo));
}

export function filtrarAltas<Fila extends DatosFiltrablesAlta>(filas: readonly Fila[], filtros: FiltrosAltas): Fila[] {
  return filas.filter((fila) =>
    (!filtros.estado || fila.estado === filtros.estado) &&
    coincide(fila.rubro, filtros.actividad, "rubro") &&
    coincide(fila.situacionBcra, filtros.situacionBcra, "situacionBcra"),
  );
}

function opcionesCampo(filas: readonly DatosFiltrablesAlta[], campo: CampoFiltrable, todas: string): Record<string, string> {
  const valores = new Map<string, string>();
  for (const fila of filas) {
    const valor = fila[campo].trim() || TEXTOS_SIN_INFORMAR_ALTA[campo];
    valores.set(claveCampo(valor, campo), valor);
  }
  return Object.fromEntries([
    ["", todas],
    ...[...valores].sort((a, b) => a[1].localeCompare(b[1], "es", { numeric: true })),
  ]);
}

export function opcionesFiltrosAltas(filas: readonly DatosFiltrablesAlta[]) {
  return {
    actividad: opcionesCampo(filas, "rubro", "Todas las actividades"),
    situacionBcra: opcionesCampo(filas, "situacionBcra", "Todas las situaciones BCRA"),
  };
}
