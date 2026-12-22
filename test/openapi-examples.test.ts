import { describe, expect, it } from 'vitest';
import { OPERATIONS } from '../src/http/openapi.js';
import { setup } from './helpers.js';

const SAGA_PLACEHOLDER = 'REEMPLAZA-POR-EL-ID-DE-UNA-SAGA';

describe('los ejemplos documentados son peticiones válidas', () => {
  it.each(OPERATIONS.filter((o) => o.body).map((o) => [o.operationId, o] as const))(
    'el ejemplo de %s no recibe 400',
    async (_id, op) => {
      const { http, createBook, createSaga } = setup();
      const saga = await createSaga();
      const reader = await createBook();
      const open = (await http().post(`/books/${reader.id}/readings`).send({ startedAt: '2026-12-01' })).body.readings[0];
      const ids: Record<string, Record<string, string>> = {
        '/books/{id}': { id: (await createBook()).id },
        '/books/{id}/saga': { id: (await createBook()).id },
        '/books/{id}/readings': { id: (await createBook()).id },
        '/books/{id}/readings/{readingId}': { id: reader.id, readingId: open.id },
        '/sagas/{id}': { id: saga.id },
      };
      const url = op.path.replaceAll(/\{(\w+)\}/g, (_m, name: string) => ids[op.path]?.[name] ?? '');
      const body = JSON.parse(JSON.stringify(op.body?.example).replaceAll(SAGA_PLACEHOLDER, saga.id));
      const res = await http()[op.method](url).send(body);
      expect(res.status, JSON.stringify(res.body)).not.toBe(400);
      expect(res.status).toBeLessThan(300);
    },
  );

  it('el ejemplo de asignación usa el marcador explicado en la descripción', () => {
    const assign = OPERATIONS.find((o) => o.operationId === 'assignBookToSaga');
    expect(assign?.body?.example.sagaId).toBe(SAGA_PLACEHOLDER);
    expect(assign?.description).toContain(SAGA_PLACEHOLDER);
  });
});
