import type { Book, Reading, Status } from '../../../src/client/library-client.js';

export const STATUS_LABELS: Record<Status, string> = { por_leer: 'Por leer', leyendo: 'Leyendo', leido: 'Leído' };

/** Libros de una saga en orden de lectura. */
export function booksOfSaga(books: Book[], sagaId: string): Book[] {
  return books.filter((b) => b.sagaId === sagaId).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

/** Siguiente orden libre: el entero siguiente al mayor orden de la saga, o 1 si está vacía. */
export function nextFreeOrder(booksInSaga: Book[]): number {
  return Math.floor(Math.max(0, ...booksInSaga.map((b) => b.order ?? 0))) + 1;
}

/** Orden de la lista de libros: Leyendo, Por leer y Leído; dentro de cada grupo, el de creación. */
const STATUS_ORDER: Record<Status, number> = { leyendo: 0, por_leer: 1, leido: 2 };

export function booksForList(books: Book[]): Book[] {
  return [...books].sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status]);
}

/** Fecha de hoy en la zona horaria del dispositivo, con formato AAAA-MM-DD. */
export function todayLocal(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** AAAA-MM-DD → DD/MM/AAAA. */
export function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

/** Descripción breve de una lectura, para el historial y las confirmaciones. */
export function readingLabel(reading: Reading): string {
  if (!reading.finished) {
    return reading.startedAt ? `En curso desde el ${formatDate(reading.startedAt)}` : 'En curso';
  }
  const { startedAt, finishedAt } = reading;
  if (startedAt && finishedAt) return `Del ${formatDate(startedAt)} al ${formatDate(finishedAt)}`;
  if (finishedAt) return `Terminada el ${formatDate(finishedAt)}`;
  if (startedAt) return `Empezada el ${formatDate(startedAt)}, terminada sin fecha`;
  return 'Terminada, sin fecha';
}

export function timesRead(book: Book): number {
  return book.readings.filter((r) => r.finished).length;
}

export function bookSummary(book: Book, sagaName?: string): string {
  const parts = [book.author];
  if (book.year !== null) parts.push(String(book.year));
  parts.push(book.rating !== null ? `${STATUS_LABELS[book.status]}, nota ${book.rating}/10` : STATUS_LABELS[book.status]);
  const times = timesRead(book);
  if (times > 1) parts.push(`Leído ${times} veces`);
  if (book.standalone) parts.push('Independiente');
  if (sagaName !== undefined && book.order !== null) parts.push(`Saga «${sagaName}», n.º ${book.order}`);
  return parts.join(' · ');
}

export function countBooks(n: number): string {
  return n === 1 ? '1 libro' : `${n} libros`;
}
