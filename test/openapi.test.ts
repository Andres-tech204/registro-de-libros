import { readFileSync } from 'node:fs';
import { Validator } from '@seriousme/openapi-schema-validator';
import { describe, expect, it } from 'vitest';
import { API_VERSION, buildOpenApiDocument, OPERATIONS } from '../src/http/openapi.js';

// biome-ignore lint/suspicious/noExplicitAny: el documento OpenAPI se recorre como JSON libre
const doc = buildOpenApiDocument() as any;
const schemaOf = (name: string) => doc.components.schemas[name];
const op = (method: string, path: string) => doc.paths[path][method];

const EXPECTED = [
  'POST /books', 'GET /books', 'GET /books/{id}', 'PATCH /books/{id}', 'DELETE /books/{id}',
  'PUT /books/{id}/saga', 'DELETE /books/{id}/saga',
  'POST /sagas', 'GET /sagas', 'GET /sagas/{id}', 'PATCH /sagas/{id}', 'DELETE /sagas/{id}', 'GET /sagas/{id}/books',
];

describe('documento OpenAPI', () => {
  it('es un documento OpenAPI 3.1 válido', async () => {
    const result = await new Validator().validate(structuredClone(doc));
    expect(result.errors ?? []).toEqual([]);
    expect(result.valid).toBe(true);
    expect(doc.openapi).toMatch(/^3\.1/);
  });

  it('declara un único servidor relativo', () => {
    expect(doc.servers).toEqual([{ url: '/' }]);
  });

  it('usa la versión de package.json', () => {
    expect(API_VERSION).toBe(JSON.parse(readFileSync('package.json', 'utf8')).version);
  });

  it('describe exactamente las 13 operaciones de la API', () => {
    const documented = Object.entries(doc.paths).flatMap(([path, ops]) =>
      Object.keys(ops as object).map((m) => `${m.toUpperCase()} ${path}`),
    );
    expect(documented.sort()).toEqual([...EXPECTED].sort());
  });

  it('cada operación tiene operationId único, resumen y respuesta de éxito', () => {
    const ids = OPERATIONS.map((o) => o.operationId);
    expect(new Set(ids).size).toBe(ids.length);
    for (const o of OPERATIONS) {
      expect(o.summary, o.operationId).toBeTruthy();
      expect(Object.keys(o.responses).some((c) => c.startsWith('2')), o.operationId).toBe(true);
    }
  });
});

describe('esquemas de petición', () => {
  it('creación de libro: obligatorios, estados, rango de nota y sin campos extra', () => {
    const s = schemaOf('BookCreate');
    expect(s.$schema).toBeUndefined();
    expect(s.required.sort()).toEqual(['author', 'title']);
    expect(s.properties.status.enum).toEqual(['leido', 'leyendo', 'por_leer']);
    expect(s.properties.rating.anyOf).toContainEqual({ type: 'integer', minimum: 1, maximum: 10 });
    expect(s.properties.rating.anyOf).toContainEqual({ type: 'null' });
    expect(s.additionalProperties).toBe(false);
  });

  it('asignación a saga: sagaId y order obligatorios, order > 0', () => {
    const s = schemaOf('SagaAssignment');
    expect(s.required.sort()).toEqual(['order', 'sagaId']);
    expect(s.properties.order).toMatchObject({ type: 'number', exclusiveMinimum: 0 });
    expect(s.additionalProperties).toBe(false);
  });

  it('actualización de libro: sin sagaId ni order y sin campos extra', () => {
    const s = schemaOf('BookUpdate');
    expect(Object.keys(s.properties)).not.toContain('sagaId');
    expect(Object.keys(s.properties)).not.toContain('order');
    expect(s.required ?? []).toEqual([]);
    expect(s.additionalProperties).toBe(false);
  });

  it('sagas: name y author obligatorios al crear, opcionales al actualizar', () => {
    expect(schemaOf('SagaCreate').required.sort()).toEqual(['author', 'name']);
    expect(schemaOf('SagaUpdate').required ?? []).toEqual([]);
  });

  it.each(OPERATIONS.filter((o) => o.body).map((o) => [o.operationId, o] as const))(
    'el ejemplo de %s pasa la validación Zod de la API',
    (_id, o) => {
      const result = o.body?.zod.safeParse(o.body.example);
      expect(result?.error?.issues ?? []).toEqual([]);
      expect(op(o.method, o.path).requestBody.content['application/json'].example).toEqual(o.body?.example);
    },
  );
});

describe('respuestas documentadas', () => {
  it('asignar a saga documenta 200, 400, 404 y 409 con sus códigos', () => {
    const r = op('put', '/books/{id}/saga').responses;
    expect(Object.keys(r).sort()).toEqual(['200', '400', '404', '409']);
    for (const code of ['STANDALONE_BOOK', 'ALREADY_IN_POSITION', 'ORDER_TAKEN']) expect(r['409'].description).toContain(code);
  });

  it('sacar de la saga documenta 200, 404 y 409 NOT_IN_SAGA', () => {
    const r = op('delete', '/books/{id}/saga').responses;
    expect(Object.keys(r).sort()).toEqual(['200', '404', '409']);
    expect(r['409'].description).toContain('NOT_IN_SAGA');
  });

  it.each([
    ['post', '/books', '409', ['STANDALONE_BOOK', 'ORDER_TAKEN']],
    ['patch', '/books/{id}', '409', ['BOOK_IN_SAGA']],
    ['post', '/books', '400', ['VALIDATION_ERROR', 'INVALID_JSON']],
  ] as const)('%s %s %s menciona %j', (method, path, status, codes) => {
    for (const code of codes) expect(op(method, path).responses[status].description).toContain(code);
  });

  it('toda operación con {id} documenta 404, y todo error usa el esquema Error', () => {
    for (const o of OPERATIONS) {
      if (o.path.includes('{id}')) expect(o.responses, o.operationId).toHaveProperty('404');
      for (const [status, response] of Object.entries(o.responses)) {
        if (Number(status) >= 400) {
          expect(response, `${o.operationId} ${status}`).toMatchObject({
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
          });
        }
      }
    }
  });
});
