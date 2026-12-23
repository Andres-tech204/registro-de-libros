import { describe, expect, it } from 'vitest';
import { ClientError } from '../../src/client/library-client.js';
import { FORMAT_VERSION, migrate, STORAGE_MESSAGES, toStored } from '../../src/client/stored-data.js';

function failure(run: () => unknown): ClientError {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(ClientError);
    return error as ClientError;
  }
  throw new Error('se esperaba un error');
}

describe('formato guardado y migraciones', () => {
  it('sin datos guardados: listas vacías', () => {
    expect(migrate(undefined)).toEqual({ books: [], sagas: [] });
  });

  it('datos de la versión actual: se cargan tal cual', () => {
    const data = { books: [{ id: 'b' }], sagas: [{ id: 's' }] } as never;
    expect(migrate(toStored(data))).toEqual(data);
    expect(toStored(data).formatVersion).toBe(FORMAT_VERSION);
  });

  it('datos de una versión más nueva: STORAGE_ERROR pidiendo actualizar', () => {
    const error = failure(() => migrate({ formatVersion: FORMAT_VERSION + 1, books: [], sagas: [] }));
    expect(error.code).toBe('STORAGE_ERROR');
    expect(error.message).toBe(STORAGE_MESSAGES.tooNew);
  });

  it.each([['texto'], [{ books: [], sagas: [] }], [{ formatVersion: 0, books: [], sagas: [] }], [{ formatVersion: 1, books: {}, sagas: [] }]])(
    'datos dañados %j: STORAGE_ERROR',
    (raw) => {
      const error = failure(() => migrate(raw));
      expect(error.code).toBe('STORAGE_ERROR');
      expect(error.message).toBe(STORAGE_MESSAGES.damaged);
    },
  );

  it('migra en cadena desde una versión anterior sin perder información', () => {
    // Versión ficticia: la 1 guardaba los libros en "items" y la 2 añadió las sagas.
    const migrations = {
      1: (d: Record<string, unknown>) => ({ ...d, books: d.items }),
      2: (d: Record<string, unknown>) => ({ ...d, sagas: [] }),
    };
    const result = migrate({ formatVersion: 1, items: [{ id: 'b' }] }, migrations, 3);
    expect(result).toEqual({ books: [{ id: 'b' }], sagas: [] });
  });

  it('falta una migración: STORAGE_ERROR', () => {
    expect(failure(() => migrate({ formatVersion: 1, books: [], sagas: [] }, {}, 2)).code).toBe('STORAGE_ERROR');
  });
});
