import type { Book, Status } from '../../../src/client/library-client.js';

export const STATUS_LABELS: Record<Status, string> = { por_leer: 'Por leer', leyendo: 'Leyendo', leido: 'Leído' };

/** Libros de una saga en orden de lectura. */
export function booksOfSaga(books: Book[], sagaId: string): Book[] {
  return books.filter((b) => b.sagaId === sagaId).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

/** Siguiente orden libre: el entero siguiente al mayor orden de la saga, o 1 si está vacía. */
export function nextFreeOrder(booksInSaga: Book[]): number {
  return Math.floor(Math.max(0, ...booksInSaga.map((b) => b.order ?? 0))) + 1;
}

export function bookSummary(book: Book, sagaName?: string): string {
  const parts = [book.author];
  if (book.year !== null) parts.push(String(book.year));
  parts.push(book.rating !== null ? `${STATUS_LABELS[book.status]}, nota ${book.rating}/10` : STATUS_LABELS[book.status]);
  if (book.standalone) parts.push('Independiente');
  if (sagaName !== undefined && book.order !== null) parts.push(`Saga «${sagaName}», n.º ${book.order}`);
  return parts.join(' · ');
}

export function countBooks(n: number): string {
  return n === 1 ? '1 libro' : `${n} libros`;
}
