import { Ajv2020 } from 'ajv/dist/2020.js';
import { describe, expect, it } from 'vitest';
import { buildOpenApiDocument } from '../src/http/openapi.js';
import { setup } from './helpers.js';

interface Doc {
  paths: Record<string, Record<string, { responses: Record<string, { content?: Record<string, { schema: object }> }> }>>;
  components: object;
}

const doc = buildOpenApiDocument() as unknown as Doc;
const ajv = new Ajv2020({ strict: false, allErrors: true });
ajv.addSchema({ $id: 'doc', components: doc.components });
const withDocRefs = (schema: object) => JSON.parse(JSON.stringify(schema).replaceAll('"#/components', '"doc#/components'));

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

function conformance() {
  const ctx = setup();
  const seen = new Set<string>();
  const problems: string[] = [];

  /** Ejecuta una petición y comprueba que su código y su cuerpo están documentados para la operación. */
  async function call(method: Method, docPath: string, id: string | string[] | null, body?: unknown, raw = false) {
    const values = id === null ? [] : Array.isArray(id) ? [...id] : [id];
    const url = docPath.replaceAll(/\{\w+\}/g, () => values.shift() ?? '');
    let req = ctx.http()[method](url);
    if (body !== undefined) req = raw ? req.set('Content-Type', 'application/json').send(body as string) : req.send(body as object);
    const res = await req;
    const key = `${method.toUpperCase()} ${docPath} ${res.status}`;
    seen.add(key);
    const documented = doc.paths[docPath]?.[method]?.responses[String(res.status)];
    if (!documented) {
      problems.push(`${key}: código no documentado (${JSON.stringify(res.body)})`);
      return res;
    }
    const schema = documented.content?.['application/json']?.schema;
    if (schema) {
      const validate = ajv.compile(withDocRefs(schema));
      if (!validate(res.body)) problems.push(`${key}: cuerpo no cumple el esquema ${ajv.errorsText(validate.errors)}`);
    } else if (res.text) {
      problems.push(`${key}: se documentó sin contenido pero devolvió "${res.text}"`);
    }
    return res;
  }

  return { call, seen, problems };
}

describe('conformidad entre el documento OpenAPI y las respuestas reales', () => {
  it('cada respuesta de un recorrido completo está documentada y cumple su esquema', async () => {
    const { call, seen, problems } = conformance();
    const NOPE = 'id-inexistente';

    // Sagas
    const saga = (await call('post', '/sagas', null, { name: 'Dune', author: 'Frank Herbert' })).body;
    const other = (await call('post', '/sagas', null, { name: 'Otra', author: 'X' })).body;
    await call('post', '/sagas', null, {});
    await call('get', '/sagas', null);
    await call('get', '/sagas/{id}', saga.id);
    await call('get', '/sagas/{id}', NOPE);
    await call('patch', '/sagas/{id}', saga.id, { name: 'Crónicas de Dune' });
    await call('patch', '/sagas/{id}', saga.id, { name: '' });
    await call('patch', '/sagas/{id}', NOPE, { name: 'X' });

    // Libros
    const read = (await call('post', '/books', null, { title: 'Dune', author: 'F' })).body;
    await call('post', '/books', null, { author: 'F' });
    await call('post', '/books', null, '{"title": ', true);
    await call('post', '/books', null, { title: 'T', author: 'A', sagaId: NOPE, order: 1 });
    await call('post', '/books', null, { title: 'T', author: 'A', standalone: true, sagaId: saga.id, order: 1 });
    const inSaga = (await call('post', '/books', null, { title: 'Mesías', author: 'F', sagaId: saga.id, order: 2 })).body;
    await call('post', '/books', null, { title: 'T', author: 'A', sagaId: saga.id, order: 2 });
    const standalone = (await call('post', '/books', null, { title: 'Solo', author: 'A', standalone: true })).body;
    await call('get', '/books', null);
    await call('get', '/books/{id}', read.id);
    await call('get', '/books/{id}', NOPE);
    await call('patch', '/books/{id}', read.id, { year: 1965 });
    await call('patch', '/books/{id}', standalone.id, { rating: 5 });

    // Lecturas
    const R = '/books/{id}/readings';
    const RR = '/books/{id}/readings/{readingId}';
    const first = (await call('post', R, read.id, { finished: true, rating: 7, review: 'Lento al principio' })).body.readings[0];
    const reread = (await call('post', R, read.id, { startedAt: '2026-12-01' })).body.readings[0];
    await call('post', R, read.id, {});
    await call('post', R, read.id, { review: 'Empieza bien' });
    await call('post', R, NOPE, {});
    await call('patch', RR, [read.id, reread.id], { finishedAt: '2026-12-30', rating: 9, review: 'Mejor' });
    await call('patch', RR, [read.id, first.id], { review: 'Lento al principio, luego mejora' });
    await call('patch', RR, [read.id, first.id], { finished: false });
    await call('patch', RR, [read.id, NOPE], { rating: 5 });
    const extra = (await call('post', R, read.id, {})).body.readings[0];
    await call('delete', RR, [read.id, extra.id]);
    await call('delete', RR, [read.id, extra.id]);
    await call('patch', '/books/{id}', NOPE, { year: 1 });
    await call('patch', '/books/{id}', inSaga.id, { standalone: true });

    // Pertenencia a saga
    await call('put', '/books/{id}/saga', read.id, { sagaId: saga.id, order: 1.5 });
    await call('put', '/books/{id}/saga', read.id, { sagaId: saga.id });
    await call('put', '/books/{id}/saga', read.id, { sagaId: NOPE, order: 1 });
    await call('put', '/books/{id}/saga', standalone.id, { sagaId: saga.id, order: 3 });
    await call('put', '/books/{id}/saga', read.id, { sagaId: saga.id, order: 1.5 });
    await call('put', '/books/{id}/saga', read.id, { sagaId: saga.id, order: 2 });
    await call('get', '/sagas/{id}/books', saga.id);
    await call('get', '/sagas/{id}/books', NOPE);
    await call('delete', '/books/{id}/saga', read.id);
    await call('delete', '/books/{id}/saga', read.id);
    await call('delete', '/books/{id}/saga', NOPE);

    // Borrados
    await call('delete', '/books/{id}', standalone.id);
    await call('delete', '/books/{id}', NOPE);
    await call('delete', '/sagas/{id}', other.id);
    await call('delete', '/sagas/{id}', NOPE);

    expect(problems).toEqual([]);

    // Toda respuesta documentada debe haberse producido: no hay códigos documentados imposibles.
    const documented = Object.entries(doc.paths).flatMap(([path, ops]) =>
      Object.entries(ops).flatMap(([method, op]) => Object.keys(op.responses).map((s) => `${method.toUpperCase()} ${path} ${s}`)),
    );
    expect(documented.filter((k) => !seen.has(k))).toEqual([]);
  });
});
