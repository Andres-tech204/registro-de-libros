export const STATUSES = ['leido', 'leyendo', 'por_leer'] as const;

export type Status = (typeof STATUSES)[number];

export interface Book {
  id: string;
  title: string;
  author: string;
  year: number | null;
  status: Status;
  rating: number | null;
  standalone: boolean;
  sagaId: string | null;
  order: number | null;
  /** Historial de lecturas, de la más reciente a la más antigua (ver `sortReadings`). */
  readings: Reading[];
}

/** Una lectura de un libro. Las fechas son `YYYY-MM-DD` o `null` (sin fecha exacta). */
export interface Reading {
  id: string;
  startedAt: string | null;
  finishedAt: string | null;
  finished: boolean;
  rating: number | null;
  review: string | null;
}

export interface Saga {
  id: string;
  name: string;
  author: string;
}
