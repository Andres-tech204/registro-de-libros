import type { Reading, Status } from './types.js';

/** 0 = en curso, 1 = terminada con fecha, 2 = terminada sin fecha. */
function group(reading: Reading): number {
  if (!reading.finished) return 0;
  return dateOf(reading) === null ? 2 : 1;
}

function dateOf(reading: Reading): string | null {
  return reading.finishedAt ?? reading.startedAt;
}

/**
 * Ordena el historial de la más reciente a la más antigua: la lectura en curso
 * primero, después las terminadas por fecha descendente y al final las que no
 * tienen fecha. La ordenación es estable: a igualdad se conserva el orden de
 * entrada (las lecturas nuevas se insertan al principio antes de ordenar).
 * Las fechas `YYYY-MM-DD` se comparan como texto, que equivale a compararlas como fechas.
 */
export function sortReadings(readings: Reading[]): Reading[] {
  return [...readings].sort((a, b) => {
    const byGroup = group(a) - group(b);
    if (byGroup !== 0 || group(a) !== 1) return byGroup;
    const da = dateOf(a) as string;
    const db = dateOf(b) as string;
    return da === db ? 0 : da < db ? 1 : -1;
  });
}

/**
 * Estado y nota actual de un libro a partir de su historial ya ordenado:
 * sin lecturas → `por_leer`; con una en curso → `leyendo`; si no → `leido`.
 * La nota es la de la primera lectura terminada con nota (la más reciente).
 */
export function summarize(readings: Reading[]): { status: Status; rating: number | null } {
  const status: Status =
    readings.length === 0 ? 'por_leer' : readings.some((r) => !r.finished) ? 'leyendo' : 'leido';
  const rated = readings.find((r) => r.finished && r.rating !== null);
  return { status, rating: rated?.rating ?? null };
}
