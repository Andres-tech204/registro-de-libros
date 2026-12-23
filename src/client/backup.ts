import * as z from 'zod';
import { sortReadings, summarize } from '../domain/readings.js';
import type { Book, Reading, Saga } from '../domain/types.js';
import { date, order, personText, rating, review, sagaId, standalone, titleText, year } from '../http/schemas.js';
import type { StoreData } from '../store/in-memory-store.js';
import { FORMAT_VERSION, MIGRATIONS, type Migration } from './stored-data.js';

/** Marca que identifica un fichero de copia de esta app. */
export const BACKUP_APP = 'mis-libros';

/** Problemas que se muestran como mucho al rechazar una copia; el resto se resume en «y N más». */
export const MAX_PROBLEMS = 5;

/** Exportar y reemplazar todos los datos. Lo implementa el cliente local; la interfaz solo conoce esto. */
export interface LibraryBackup {
  exportData(): Promise<StoreData>;
  replaceData(data: StoreData): Promise<void>;
}

/** Copia rechazada: `message` explica el motivo y `problems` lista los datos que fallan, si los hay. */
export class BackupError extends Error {
  constructor(
    message: string,
    readonly problems: string[] = [],
  ) {
    super(message);
    this.name = 'BackupError';
  }
}

export const BACKUP_MESSAGES = {
  notBackup: 'El fichero no es una copia de Mis libros.',
  badVersion: 'La copia está dañada: su versión del formato no es válida.',
  tooNew: 'Esta copia es de una versión más nueva de la app. Actualiza la app para importarla.',
  invalid: 'La copia tiene datos que no son válidos. No se ha cambiado nada.',
} as const;

const pad = (n: number) => String(n).padStart(2, '0');
const localDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** `mis-libros-AAAA-MM-DD.json`, con la fecha local. */
export const backupFileName = (now: Date) => `mis-libros-${localDate(now)}.json`;

/**
 * `mis-libros-respaldo-AAAA-MM-DD-HHMMSS.json`, con la fecha y hora locales. Lleva segundos para que dos
 * importaciones seguidas no den el mismo nombre: algunos navegadores sobrescriben el fichero anterior.
 */
export const safetyBackupFileName = (now: Date) =>
  `mis-libros-respaldo-${localDate(now)}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.json`;

/** Contenido del fichero de copia: legible, con la versión del formato y la fecha de la copia. */
export function serializeBackup(data: StoreData, now: Date): string {
  const file = {
    app: BACKUP_APP,
    formatVersion: FORMAT_VERSION,
    exportedAt: now.toISOString(),
    books: data.books,
    sagas: data.sagas,
  };
  return `${JSON.stringify(file, null, 2)}\n`;
}

// --- Validación -------------------------------------------------------------------------------

const id = z.string({ error: 'id debe ser texto' }).min(1, { error: 'id no puede estar vacío' });

const readingSchema = z.strictObject({
  id,
  startedAt: date('startedAt').nullable(),
  finishedAt: date('finishedAt').nullable(),
  finished: z.boolean({ error: 'finished debe ser true o false' }),
  rating: rating.nullable(),
  review: review.nullable(),
});

const bookSchema = z.strictObject({
  id,
  title: titleText('title'),
  author: personText('author'),
  year: year.nullable(),
  // Estado y nota actual se recalculan a partir de las lecturas: no se validan.
  status: z.unknown().optional(),
  rating: z.unknown().optional(),
  standalone,
  sagaId: sagaId.nullable(),
  order: order.nullable(),
  readings: z.array(readingSchema, { error: 'readings debe ser una lista' }),
});

const sagaSchema = z.strictObject({
  id,
  name: titleText('name'),
  author: personText('author'),
});

const dataSchema = z.object({
  books: z.array(bookSchema, { error: 'books debe ser una lista' }),
  sagas: z.array(sagaSchema, { error: 'sagas debe ser una lista' }),
});

const FIELD_LABELS: Record<string, string> = {
  id: 'identificador',
  title: 'título',
  author: 'autor',
  year: 'año',
  standalone: 'independiente',
  sagaId: 'saga',
  order: 'orden',
  readings: 'lecturas',
  name: 'nombre',
  startedAt: 'fecha de inicio',
  finishedAt: 'fecha de fin',
  finished: 'terminada',
  rating: 'nota',
  review: 'reseña',
  books: 'libros',
  sagas: 'sagas',
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** «Libro 3 («Dune»)», «Saga 1 («Mistborn»)», «Libro 2 («Emma»), lectura 1». */
function locate(raw: Record<string, unknown>, path: PropertyKey[]): { where: string; rest: PropertyKey[] } {
  const [list, index, ...rest] = path;
  if ((list !== 'books' && list !== 'sagas') || typeof index !== 'number') return { where: '', rest: path };
  const item = (raw[list] as unknown[])[index];
  const label = isRecord(item) ? (list === 'books' ? item.title : item.name) : undefined;
  let where = `${list === 'books' ? 'Libro' : 'Saga'} ${index + 1}${typeof label === 'string' && label.trim() !== '' ? ` («${label.trim()}»)` : ''}`;
  if (rest[0] === 'readings' && typeof rest[1] === 'number') {
    where += `, lectura ${rest[1] + 1}`;
    return { where, rest: rest.slice(2) };
  }
  return { where, rest };
}

/** Mensaje de un campo sin su nombre técnico delante: «author no puede…» → «no puede…». */
function withoutField(field: string, message: string): string {
  const text = message.startsWith(`${field} `) ? message.slice(field.length + 1) : message;
  return text.charAt(0).toLowerCase() + text.slice(1);
}

function problem(where: string, field: string | undefined, message: string): string {
  const head = [where, field ? (FIELD_LABELS[field] ?? field) : ''].filter(Boolean).join(', ');
  const text = field ? withoutField(field, message) : message;
  const joined = head ? `${head}: ${text}` : text;
  const sentence = joined.charAt(0).toUpperCase() + joined.slice(1);
  return /[.!?]$/.test(sentence) ? sentence : `${sentence}.`;
}

function zodProblems(raw: Record<string, unknown>, error: z.ZodError): string[] {
  return error.issues.flatMap((issue) => {
    const { where, rest } = locate(raw, issue.path);
    if (issue.code === 'unrecognized_keys') {
      return issue.keys.map((key) => problem(where, undefined, `el campo «${key}» no se reconoce`));
    }
    const field = rest.length > 0 ? String(rest[rest.length - 1]) : undefined;
    return [problem(where, field, issue.message)];
  });
}

type ParsedBook = z.infer<typeof bookSchema>;
type ParsedSaga = z.infer<typeof sagaSchema>;

const bookWhere = (book: ParsedBook, i: number) => `Libro ${i + 1} («${book.title}»)`;

/** Reglas que relacionan unos datos con otros: identificadores, sagas, órdenes y lecturas. */
function crossProblems(books: ParsedBook[], sagas: ParsedSaga[]): string[] {
  const problems: string[] = [];
  const sagaIds = new Set<string>();
  sagas.forEach((saga, i) => {
    if (sagaIds.has(saga.id)) problems.push(`Saga ${i + 1} («${saga.name}»): su identificador está repetido.`);
    sagaIds.add(saga.id);
  });

  const bookIds = new Set<string>();
  const positions = new Map<string, number>();
  books.forEach((book, i) => {
    const where = bookWhere(book, i);
    if (bookIds.has(book.id)) problems.push(`${where}: su identificador está repetido.`);
    bookIds.add(book.id);

    if ((book.sagaId === null) !== (book.order === null)) {
      problems.push(`${where}: la saga y el orden deben ir juntos.`);
    } else if (book.sagaId !== null && book.order !== null) {
      if (book.standalone) problems.push(`${where}: un libro independiente no puede estar en una saga.`);
      if (!sagaIds.has(book.sagaId)) problems.push(`${where}: su saga no está en la copia.`);
      const key = `${book.sagaId}\u0000${book.order}`;
      const other = positions.get(key);
      if (other !== undefined) {
        problems.push(`${where}: tiene el mismo orden (${book.order}) que el libro ${other + 1} en la misma saga.`);
      } else {
        positions.set(key, i);
      }
    }

    const readingIds = new Set<string>();
    let inProgress = 0;
    book.readings.forEach((reading, j) => {
      const at = `${where}, lectura ${j + 1}`;
      if (readingIds.has(reading.id)) problems.push(`${at}: su identificador está repetido.`);
      readingIds.add(reading.id);
      if (!reading.finished) {
        inProgress += 1;
        if (reading.finishedAt !== null) problems.push(`${at}: tiene fecha de fin pero no está terminada.`);
        if (reading.rating !== null) problems.push(`${at}: solo se admite nota en una lectura terminada.`);
        if (reading.review !== null) problems.push(`${at}: solo se admite reseña en una lectura terminada.`);
      }
      if (reading.startedAt !== null && reading.finishedAt !== null && reading.finishedAt < reading.startedAt) {
        problems.push(`${at}: la fecha de fin no puede ser anterior a la de inicio.`);
      }
    });
    if (inProgress > 1) problems.push(`${where}: tiene más de una lectura en curso.`);
  });
  return problems;
}

function reject(problems: string[]): never {
  const shown = problems.slice(0, MAX_PROBLEMS);
  const more = problems.length - MAX_PROBLEMS;
  if (more > 0) shown.push(`Y ${more} ${more === 1 ? 'problema' : 'problemas'} más.`);
  throw new BackupError(BACKUP_MESSAGES.invalid, shown);
}

/** Lleva los datos de la copia a la versión actual del formato. */
function upgrade(file: Record<string, unknown>, migrations: Record<number, Migration>, current: number): Record<string, unknown> {
  const version = file.formatVersion;
  if (!Number.isInteger(version) || (version as number) < 1) throw new BackupError(BACKUP_MESSAGES.badVersion);
  if ((version as number) > current) throw new BackupError(BACKUP_MESSAGES.tooNew);
  let data = file;
  for (let v = version as number; v < current; v += 1) {
    const step = migrations[v];
    if (!step) throw new BackupError(BACKUP_MESSAGES.badVersion);
    data = step(data);
  }
  return data;
}

/**
 * Lee y comprueba un fichero de copia completo sin tocar nada. Devuelve los datos listos para
 * reemplazar los actuales, con el estado, la nota y el orden de las lecturas recalculados.
 * Si algo falla, lanza BackupError con el motivo y los datos que fallan.
 */
export function parseBackup(
  text: string,
  migrations: Record<number, Migration> = MIGRATIONS,
  current: number = FORMAT_VERSION,
): StoreData {
  let file: unknown;
  try {
    file = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text);
  } catch {
    throw new BackupError(BACKUP_MESSAGES.notBackup);
  }
  if (!isRecord(file) || file.app !== BACKUP_APP) throw new BackupError(BACKUP_MESSAGES.notBackup);

  const raw = upgrade(file, migrations, current);
  const parsed = dataSchema.safeParse({ books: raw.books, sagas: raw.sagas });
  if (!parsed.success) reject(zodProblems(raw, parsed.error));

  const { books, sagas } = parsed.data;
  const problems = crossProblems(books, sagas);
  if (problems.length > 0) reject(problems);

  return {
    books: books.map((book): Book => {
      const readings: Reading[] = sortReadings(
        book.readings.map((r) => ({
          id: r.id,
          startedAt: r.startedAt,
          finishedAt: r.finishedAt,
          finished: r.finished,
          rating: r.rating,
          review: r.review,
        })),
      );
      return {
        id: book.id,
        title: book.title,
        author: book.author,
        year: book.year,
        ...summarize(readings),
        standalone: book.standalone,
        sagaId: book.sagaId,
        order: book.order,
        readings,
      };
    }),
    sagas: sagas.map((saga): Saga => ({ id: saga.id, name: saga.name, author: saga.author })),
  };
}
