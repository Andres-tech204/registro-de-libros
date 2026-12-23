import type { InMemoryStore } from '../store/in-memory-store.js';
import { newId } from './ids.js';
import { ConflictError, type ErrorDetail, NotFoundError, ValidationError } from './errors.js';
import { sortReadings, summarize } from './readings.js';
import type { Book, Reading } from './types.js';

/** Datos de una lectura nueva, ya validados en forma por los esquemas. */
export interface NewReading {
  startedAt?: string | null;
  finishedAt?: string | null;
  finished?: boolean;
  rating?: number | null;
  review?: string | null;
}

export interface ReadingChanges {
  startedAt?: string | null;
  finishedAt?: string | null;
  finished?: boolean;
  rating?: number | null;
  review?: string | null;
}

/**
 * Historial de lecturas de un libro. Cada operación construye el resultado,
 * comprueba las reglas y solo entonces guarda el libro con el historial
 * reordenado y su estado y nota actual recalculados.
 */
export class ReadingService {
  constructor(private readonly store: InMemoryStore) {}

  add(bookId: string, input: NewReading): Book {
    const book = this.getBook(bookId);
    if (input.finished === false && input.finishedAt != null) {
      throw new ValidationError('Una lectura con fecha de fin está terminada', [
        { field: 'finished', message: 'No puede ser false si se envía finishedAt' },
      ]);
    }
    const reading: Reading = {
      id: newId(),
      startedAt: input.startedAt ?? null,
      finishedAt: input.finishedAt ?? null,
      finished: input.finished === true || input.finishedAt != null,
      rating: input.rating ?? null,
      review: input.review ?? null,
    };
    assertReadingValid(reading);
    if (!reading.finished && book.readings.some((r) => !r.finished)) {
      throw new ConflictError(
        'READING_IN_PROGRESS',
        'El libro ya tiene una lectura en curso: termínala o bórrala antes de empezar otra',
      );
    }
    // Las nuevas van delante: a igualdad de fecha, la registrada más tarde queda primero.
    return this.save(book, [reading, ...book.readings]);
  }

  update(bookId: string, readingId: string, changes: ReadingChanges): Book {
    const book = this.getBook(bookId);
    const current = findReading(book, readingId);
    if (changes.finished === false && current.finished) {
      throw new ValidationError('Una lectura terminada no se puede reabrir: empieza una nueva', [
        { field: 'finished', message: 'Solo se admite true' },
      ]);
    }
    const next: Reading = { ...current };
    if (changes.startedAt !== undefined) next.startedAt = changes.startedAt;
    if (changes.finishedAt !== undefined) next.finishedAt = changes.finishedAt;
    if (changes.rating !== undefined) next.rating = changes.rating;
    if (changes.review !== undefined) next.review = changes.review;
    if (changes.finished === true || (changes.finishedAt !== undefined && changes.finishedAt !== null)) {
      next.finished = true;
    }
    assertReadingValid(next);
    return this.save(
      book,
      book.readings.map((r) => (r.id === readingId ? next : r)),
    );
  }

  remove(bookId: string, readingId: string): Book {
    const book = this.getBook(bookId);
    findReading(book, readingId);
    return this.save(
      book,
      book.readings.filter((r) => r.id !== readingId),
    );
  }

  private getBook(id: string): Book {
    const book = this.store.getBook(id);
    if (!book) throw new NotFoundError(`No existe ningún libro con id ${id}`);
    return book;
  }

  private save(book: Book, readings: Reading[]): Book {
    const sorted = sortReadings(readings);
    const next: Book = { ...book, readings: sorted, ...summarize(sorted) };
    this.store.saveBook(next);
    return next;
  }
}

function findReading(book: Book, readingId: string): Reading {
  const reading = book.readings.find((r) => r.id === readingId);
  if (!reading) throw new NotFoundError(`No existe ninguna lectura con id ${readingId} en ese libro`);
  return reading;
}

/** Reglas que dependen de la lectura completa (en un PATCH, ya combinada). */
function assertReadingValid(reading: Reading): void {
  const details: ErrorDetail[] = [];
  if (!reading.finished) {
    if (reading.rating !== null) details.push({ field: 'rating', message: 'Solo se admite nota en una lectura terminada' });
    if (reading.review !== null) details.push({ field: 'review', message: 'Solo se admite reseña en una lectura terminada' });
  }
  if (reading.startedAt !== null && reading.finishedAt !== null && reading.finishedAt < reading.startedAt) {
    details.push({ field: 'finishedAt', message: 'La fecha de fin no puede ser anterior a la de inicio' });
  }
  if (details.length > 0) {
    throw new ValidationError(details.map((d) => d.message).join('. '), details);
  }
}
