import { describe, expect, it } from 'vitest';
import {
  BACKUP_MESSAGES,
  BackupError,
  backupFileName,
  MAX_PROBLEMS,
  parseBackup,
  safetyBackupFileName,
  serializeBackup,
} from '../../src/client/backup.js';
import { FORMAT_VERSION } from '../../src/client/stored-data.js';
import { MemoryLibraryClient } from '../../src/client/memory-client.js';
import { InMemoryStore } from '../../src/store/in-memory-store.js';
import type { StoreData } from '../../src/store/in-memory-store.js';

const NOW = new Date(2026, 11, 23, 21, 5, 0);

/** Datos variados creados con las mismas reglas que la app. */
async function sampleData(): Promise<StoreData> {
  const store = new InMemoryStore();
  const client = new MemoryLibraryClient(store);
  const saga = await client.createSaga({ name: 'Mistborn', author: 'Brandon Sanderson' });
  await client.createSaga({ name: 'Saga vacía', author: 'Anónimo' });
  const one = await client.createBook({ title: 'El imperio final', author: 'Brandon Sanderson', year: 2006, sagaId: saga.id, order: 1 });
  await client.createBook({ title: 'El pozo de la ascensión', author: 'Brandon Sanderson', sagaId: saga.id, order: 1.5 });
  const dune = await client.createBook({ title: 'Dune', author: 'Frank Herbert', year: 1965, standalone: true });
  await client.createBook({ title: 'Cien años de soledad «edición» 2.0', author: "Gabriel García Márquez-O'Neil" });
  await client.addReading(dune.id, { finished: true, rating: 9, review: 'Reseña con "comillas", saltos\nde línea y emojis 📚' });
  await client.addReading(dune.id, { startedAt: '2025-01-01', finishedAt: '2025-02-01', rating: 7 });
  await client.addReading(dune.id, { startedAt: '2026-12-01' });
  await client.addReading(one.id, { finished: true });
  return store.toData();
}

// Los casos de las tablas necesitan el fichero de forma síncrona: se prepara una vez.
const baseFile = serializeBackup(await sampleData(), NOW);
function fileWithSync(change: (d: { books: Record<string, unknown>[]; sagas: Record<string, unknown>[] }) => void): string {
  const file = JSON.parse(baseFile);
  change(file);
  return JSON.stringify(file);
}

function failure(run: () => unknown): BackupError {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(BackupError);
    return error as BackupError;
  }
  throw new Error('se esperaba que la copia se rechazara');
}

/** Copia válida con un cambio aplicado a los datos crudos. */
async function fileWith(change: (data: { books: Record<string, unknown>[]; sagas: Record<string, unknown>[] }) => void): Promise<string> {
  const file = JSON.parse(serializeBackup(await sampleData(), NOW));
  change(file);
  return JSON.stringify(file);
}

describe('fichero de copia', () => {
  it('contiene la marca de la app, la versión, la fecha y los datos, legible', async () => {
    const data = await sampleData();
    const text = serializeBackup(data, NOW);
    const file = JSON.parse(text);
    expect(file).toEqual({ app: 'mis-libros', formatVersion: FORMAT_VERSION, exportedAt: NOW.toISOString(), books: data.books, sagas: data.sagas });
    expect(text).toContain('\n  "app": "mis-libros"');
  });

  it('nombres con fecha y hora locales', () => {
    expect(backupFileName(NOW)).toBe('mis-libros-2026-12-23.json');
    expect(safetyBackupFileName(NOW)).toBe('mis-libros-respaldo-2026-12-23-210500.json');
    expect(backupFileName(new Date(2027, 0, 1, 0, 0))).toBe('mis-libros-2027-01-01.json');
    expect(safetyBackupFileName(new Date(2026, 11, 31, 23, 59, 59))).toBe('mis-libros-respaldo-2026-12-31-235959.json');
    expect(safetyBackupFileName(new Date(2027, 0, 1, 0, 1, 2))).toBe('mis-libros-respaldo-2027-01-01-000102.json');
  });

  it('ida y vuelta exacta: mismos datos, identificadores y orden', async () => {
    const data = await sampleData();
    expect(parseBackup(serializeBackup(data, NOW))).toEqual(data);
  });

  it('copia vacía: válida', () => {
    expect(parseBackup(serializeBackup({ books: [], sagas: [] }, NOW))).toEqual({ books: [], sagas: [] });
  });

  it('admite el BOM que añaden algunos editores', async () => {
    const data = await sampleData();
    expect(parseBackup(`\uFEFF${serializeBackup(data, NOW)}`)).toEqual(data);
  });
});

describe('comprobar el sobre de la copia', () => {
  it.each([['texto cualquiera'], ['\u0089PNG\r\n'], [''], ['[]'], ['null'], ['"mis-libros"']])('%j no es una copia', (text) => {
    expect(failure(() => parseBackup(text)).message).toBe(BACKUP_MESSAGES.notBackup);
  });

  it('JSON de otra app: no es una copia', () => {
    const text = JSON.stringify({ app: 'otra', formatVersion: 1, books: [], sagas: [] });
    expect(failure(() => parseBackup(text)).message).toBe(BACKUP_MESSAGES.notBackup);
    expect(failure(() => parseBackup(JSON.stringify({ formatVersion: 1, books: [], sagas: [] }))).message).toBe(BACKUP_MESSAGES.notBackup);
  });

  it.each([[0], [-1], [1.5], ['1'], [null], [undefined]])('versión %j: dañada', (formatVersion) => {
    const text = JSON.stringify({ app: 'mis-libros', formatVersion, books: [], sagas: [] });
    expect(failure(() => parseBackup(text)).message).toBe(BACKUP_MESSAGES.badVersion);
  });

  it('versión más nueva: pide actualizar la app', () => {
    const text = JSON.stringify({ app: 'mis-libros', formatVersion: FORMAT_VERSION + 1, books: [], sagas: [] });
    expect(failure(() => parseBackup(text)).message).toBe(BACKUP_MESSAGES.tooNew);
  });

  it('versión antigua: se migra a la actual', async () => {
    const data = await sampleData();
    // Versión 1 con los libros en `libros`; la 2 los llama `books`.
    const old = JSON.stringify({ app: 'mis-libros', formatVersion: 1, libros: data.books, sagas: data.sagas });
    const migrations = { 1: ({ libros, ...rest }: Record<string, unknown>) => ({ ...rest, books: libros }) };
    expect(parseBackup(old, migrations, 2)).toEqual(data);
  });

  it('versión antigua sin migración: dañada', () => {
    const text = JSON.stringify({ app: 'mis-libros', formatVersion: 1, books: [], sagas: [] });
    expect(failure(() => parseBackup(text, {}, 2)).message).toBe(BACKUP_MESSAGES.badVersion);
  });
});

describe('comprobar cada dato', () => {
  const cases: [string, (d: { books: Record<string, unknown>[]; sagas: Record<string, unknown>[] }) => void, string][] = [
    ['autor con cifras', (d) => { (d.books[2] as Record<string, unknown>).author = 'Autor 123'; }, 'Libro 3 («Dune»), autor: no puede contener cifras.'],
    ['título sin letras', (d) => { (d.books[3] as Record<string, unknown>).title = '1984'; }, 'Libro 4 («1984»), título: debe contener al menos una letra.'],
    ['título vacío', (d) => { (d.books[0] as Record<string, unknown>).title = '  '; }, 'Libro 1, título: no puede estar vacío.'],
    ['año con decimales', (d) => { (d.books[2] as Record<string, unknown>).year = 1965.5; }, 'Libro 3 («Dune»), año: debe ser un número entero.'],
    ['independiente no booleano', (d) => { (d.books[2] as Record<string, unknown>).standalone = 'sí'; }, 'Libro 3 («Dune»), independiente: debe ser true o false.'],
    ['orden negativo', (d) => { (d.books[0] as Record<string, unknown>).order = -1; }, 'Libro 1 («El imperio final»), orden: debe ser mayor que 0.'],
    ['nombre de saga sin letras', (d) => { (d.sagas[0] as Record<string, unknown>).name = '123'; }, 'Saga 1 («123»), nombre: debe contener al menos una letra.'],
    ['nota fuera de rango', (d) => { ((d.books[2] as { readings: Record<string, unknown>[] }).readings[1] as Record<string, unknown>).rating = 11; }, 'Libro 3 («Dune»), lectura 2, nota: debe estar entre 1 y 10.'],
    ['fecha imposible', (d) => { ((d.books[2] as { readings: Record<string, unknown>[] }).readings[0] as Record<string, unknown>).startedAt = '2026-02-30'; }, 'Libro 3 («Dune»), lectura 1, fecha de inicio: debe ser una fecha real con formato AAAA-MM-DD.'],
    ['reseña demasiado larga', (d) => { ((d.books[2] as { readings: Record<string, unknown>[] }).readings[1] as Record<string, unknown>).review = 'x'.repeat(10001); }, 'Libro 3 («Dune»), lectura 2, reseña: no puede superar 10000 caracteres.'],
    ['campo de más', (d) => { (d.books[2] as Record<string, unknown>).color = 'azul'; }, 'Libro 3 («Dune»): el campo «color» no se reconoce.'],
    ['campo de menos', (d) => { delete (d.sagas[1] as Record<string, unknown>).author; }, 'Saga 2 («Saga vacía»), autor: es obligatorio y debe ser texto.'],
    ['lista que no es lista', (d) => { (d as Record<string, unknown>).sagas = {}; }, 'Sagas: debe ser una lista.'],
  ];

  it.each(cases)('%s', (_name, change, expected) => {
    const rejected = failure(() => parseBackup(fileWithSync(change)));
    expect(rejected.message).toBe(BACKUP_MESSAGES.invalid);
    expect(rejected.problems[0]).toBe(expected);
  });

  it(`como mucho ${MAX_PROBLEMS} problemas y un resumen del resto`, async () => {
    const text = await fileWith((d) => {
      for (const book of d.books) book.author = 'Autor 1';
      for (const saga of d.sagas) saga.author = 'Autor 2';
    });
    const { problems } = failure(() => parseBackup(text));
    expect(problems).toHaveLength(MAX_PROBLEMS + 1);
    expect(problems.at(-1)).toBe('Y 1 problema más.');
  });
});

describe('comprobar las relaciones entre datos', () => {
  const cases: [string, (d: { books: Record<string, unknown>[]; sagas: Record<string, unknown>[] }) => void, string][] = [
    ['libro con saga inexistente', (d) => { d.sagas.splice(0, 1); }, 'Libro 1 («El imperio final»): su saga no está en la copia.'],
    ['mismo orden en una saga', (d) => { (d.books[1] as Record<string, unknown>).order = 1; }, 'Libro 2 («El pozo de la ascensión»): tiene el mismo orden (1) que el libro 1 en la misma saga.'],
    ['saga sin orden', (d) => { (d.books[0] as Record<string, unknown>).order = null; }, 'Libro 1 («El imperio final»): la saga y el orden deben ir juntos.'],
    ['independiente en una saga', (d) => { (d.books[0] as Record<string, unknown>).standalone = true; }, 'Libro 1 («El imperio final»): un libro independiente no puede estar en una saga.'],
    ['libros con el mismo identificador', (d) => { (d.books[3] as Record<string, unknown>).id = d.books[0]?.id; }, 'Libro 4 («Cien años de soledad «edición» 2.0»): su identificador está repetido.'],
    ['sagas con el mismo identificador', (d) => { (d.sagas[1] as Record<string, unknown>).id = d.sagas[0]?.id; }, 'Saga 2 («Saga vacía»): su identificador está repetido.'],
    ['lecturas con el mismo identificador', (d) => { const r = (d.books[2] as { readings: Record<string, unknown>[] }).readings; (r[2] as Record<string, unknown>).id = r[1]?.id; }, 'Libro 3 («Dune»), lectura 3: su identificador está repetido.'],
    ['dos lecturas en curso', (d) => { const r = (d.books[2] as { readings: Record<string, unknown>[] }).readings; Object.assign(r[1] as object, { finished: false, finishedAt: null, rating: null, review: null }); }, 'Libro 3 («Dune»): tiene más de una lectura en curso.'],
    ['en curso con fecha de fin', (d) => { const r = (d.books[2] as { readings: Record<string, unknown>[] }).readings; (r[0] as Record<string, unknown>).finishedAt = '2026-12-10'; }, 'Libro 3 («Dune»), lectura 1: tiene fecha de fin pero no está terminada.'],
    ['en curso con nota', (d) => { const r = (d.books[2] as { readings: Record<string, unknown>[] }).readings; (r[0] as Record<string, unknown>).rating = 5; }, 'Libro 3 («Dune»), lectura 1: solo se admite nota en una lectura terminada.'],
    ['en curso con reseña', (d) => { const r = (d.books[2] as { readings: Record<string, unknown>[] }).readings; (r[0] as Record<string, unknown>).review = 'Hola'; }, 'Libro 3 («Dune»), lectura 1: solo se admite reseña en una lectura terminada.'],
    ['fin antes de inicio', (d) => { const r = (d.books[2] as { readings: Record<string, unknown>[] }).readings; (r[1] as Record<string, unknown>).startedAt = '2025-03-01'; }, 'Libro 3 («Dune»), lectura 2: la fecha de fin no puede ser anterior a la de inicio.'],
  ];

  it.each(cases)('%s', (_name, change, expected) => {
    const rejected = failure(() => parseBackup(fileWithSync(change)));
    expect(rejected.message).toBe(BACKUP_MESSAGES.invalid);
    expect(rejected.problems).toContain(expected);
  });

  it('estado, nota y orden de lecturas incoherentes: se recalculan en vez de rechazar', () => {
    const text = fileWithSync((d) => {
      const dune = d.books[2] as Record<string, unknown> & { readings: unknown[] };
      dune.status = 'por_leer';
      dune.rating = 2;
      dune.readings.reverse();
      delete (d.books[3] as Record<string, unknown>).status;
    });
    expect(parseBackup(text)).toEqual(parseBackup(baseFile));
  });

  it('textos con espacios de más: se recortan como al crearlos', async () => {
    const text = await fileWith((d) => {
      (d.books[2] as Record<string, unknown>).title = '  Dune  ';
    });
    expect(parseBackup(text).books[2]?.title).toBe('Dune');
  });
});
