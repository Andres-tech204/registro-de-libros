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
}

export interface Saga {
  id: string;
  name: string;
  author: string;
}
