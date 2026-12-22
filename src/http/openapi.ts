import * as z from 'zod';
import { STATUSES } from '../domain/types.js';
import {
  assignSagaSchema,
  createBookSchema,
  createReadingSchema,
  createSagaSchema,
  REVIEW_MAX_LENGTH,
  updateBookSchema,
  updateReadingSchema,
  updateSagaSchema,
} from './schemas.js';

export const API_VERSION = '0.1.0';

type JsonObject = Record<string, unknown>;
type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

/** Una operación documentada. `body` enlaza con el esquema Zod que valida la petición real. */
export interface OperationSpec {
  method: Method;
  path: string;
  tag: 'Libros' | 'Lecturas' | 'Sagas';
  operationId: string;
  summary: string;
  description?: string;
  body?: { component: string; zod: z.ZodType; example: JsonObject };
  responses: Record<string, JsonObject>;
}

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const jsonContent = (schema: JsonObject) => ({ 'application/json': { schema } });
const ok = (description: string, schema: JsonObject) => ({ description, content: jsonContent(schema) });
const fail = (description: string) => ({ description, content: jsonContent(ref('Error')) });
const noContent = (description: string) => ({ description });

/** Esquema JSON de una petición, generado a partir de la misma validación Zod que usa la API. */
function requestSchema(schema: z.ZodType, omit: string[] = []): JsonObject {
  const json = z.toJSONSchema(schema, { io: 'input' }) as JsonObject & { properties?: JsonObject };
  delete json.$schema;
  for (const key of omit) delete json.properties?.[key];
  return json;
}

const TEXT_RULES =
  'Título y nombre de saga necesitan al menos una letra (admiten cifras); el autor necesita al menos una letra y no admite cifras.';
const INVALID_BODY = '`VALIDATION_ERROR`: datos inválidos o campo no reconocido (ver `details`). `INVALID_JSON`: el cuerpo no es JSON válido.';
const BOOK_NOT_FOUND = '`NOT_FOUND`: no existe ningún libro con ese id.';
const SAGA_NOT_FOUND = '`NOT_FOUND`: no existe ninguna saga con ese id.';
const READING_NOT_FOUND = '`NOT_FOUND`: no existe el libro, o la lectura no pertenece a ese libro.';
const DERIVED_FIELDS =
  '`status` y `rating` no se envían: se calculan a partir de las lecturas del libro (ver las operaciones de Lecturas); ' +
  'enviarlos, o enviar `readings`, responde 400.';
const READING_RULES =
  'Fechas con formato `YYYY-MM-DD` o `null` (sin fecha exacta); `finishedAt` no puede ser anterior a `startedAt`. ' +
  'La nota (`rating`, entero 1–10) y la reseña (`review`, hasta ' +
  `${REVIEW_MAX_LENGTH} caracteres; en blanco se guarda como \`null\`) solo se admiten en lecturas terminadas. ` +
  'La respuesta es el libro completo, con `readings` ordenado (lectura en curso, terminadas de la más reciente a la más antigua y al final las que no tienen fecha) ' +
  'y `status` y `rating` recalculados: `rating` es la nota de la lectura terminada más reciente que tenga nota.';
const SAGA_PLACEHOLDER = 'REEMPLAZA-POR-EL-ID-DE-UNA-SAGA';

export const OPERATIONS: OperationSpec[] = [
  {
    method: 'post',
    path: '/books',
    tag: 'Libros',
    operationId: 'createBook',
    summary: 'Crear un libro',
    description:
      '`title` y `author` son obligatorios. Por defecto `standalone` es `false`. El libro nace sin lecturas, con `status: "por_leer"` y `rating: null`. ' +
      `${DERIVED_FIELDS} Opcionalmente se puede crear dentro de una saga enviando \`sagaId\` y \`order\` juntos, con las mismas reglas que \`PUT /books/{id}/saga\`.`,
    body: {
      component: 'BookCreate',
      zod: createBookSchema,
      example: { title: 'Dune', author: 'Frank Herbert', year: 1965 },
    },
    responses: {
      201: ok('Libro creado.', ref('Book')),
      400: fail(`${INVALID_BODY} También si se envía \`status\`, \`rating\` o \`readings\`, o \`sagaId\` sin \`order\` (o al revés). ${TEXT_RULES}`),
      404: fail('`NOT_FOUND`: la saga indicada en `sagaId` no existe.'),
      409: fail('`STANDALONE_BOOK`: un libro independiente no puede crearse dentro de una saga. `ORDER_TAKEN`: el orden ya lo tiene otro libro de la saga.'),
    },
  },
  {
    method: 'get',
    path: '/books',
    tag: 'Libros',
    operationId: 'listBooks',
    summary: 'Listar libros',
    description: 'Devuelve todos los libros en orden de creación.',
    responses: { 200: ok('Lista de libros.', { type: 'array', items: ref('Book') }) },
  },
  {
    method: 'get',
    path: '/books/{id}',
    tag: 'Libros',
    operationId: 'getBook',
    summary: 'Obtener un libro',
    responses: { 200: ok('El libro.', ref('Book')), 404: fail(BOOK_NOT_FOUND) },
  },
  {
    method: 'patch',
    path: '/books/{id}',
    tag: 'Libros',
    operationId: 'updateBook',
    summary: 'Actualizar un libro',
    description:
      'Actualización parcial: solo cambian los campos enviados; los opcionales se borran enviando `null`. Las lecturas no cambian. ' +
      `${DERIVED_FIELDS} La saga y el orden no se cambian aquí: usa \`PUT\` o \`DELETE /books/{id}/saga\`.`,
    body: { component: 'BookUpdate', zod: updateBookSchema, example: { year: 1966 } },
    responses: {
      200: ok('Libro actualizado.', ref('Book')),
      400: fail(`${INVALID_BODY} También si se envía \`status\`, \`rating\` o \`readings\`, si se vacía \`title\` o \`author\`, o si se envía \`sagaId\` u \`order\`. ${TEXT_RULES}`),
      404: fail(BOOK_NOT_FOUND),
      409: fail('`BOOK_IN_SAGA`: no se puede marcar como independiente un libro que está en una saga; sácalo antes de la saga.'),
    },
  },
  {
    method: 'delete',
    path: '/books/{id}',
    tag: 'Libros',
    operationId: 'deleteBook',
    summary: 'Borrar un libro',
    description: 'Si el libro estaba en una saga, su orden queda libre. Sus lecturas se borran con él.',
    responses: { 204: noContent('Libro borrado.'), 404: fail(BOOK_NOT_FOUND) },
  },
  {
    method: 'put',
    path: '/books/{id}/saga',
    tag: 'Libros',
    operationId: 'assignBookToSaga',
    summary: 'Asignar un libro a una saga, cambiarlo de saga o cambiar su orden',
    description:
      '`order` es obligatorio, mayor que 0, admite decimales (por ejemplo 1.5) y es único dentro de la saga. ' +
      'Si el libro estaba en otra saga, se mueve y su orden anterior queda libre. ' +
      'Si varias reglas fallan, gana el primer error en este orden: 400, 404 (libro y luego saga), `STANDALONE_BOOK`, `ALREADY_IN_POSITION`, `ORDER_TAKEN`. ' +
      `En el ejemplo, sustituye \`${SAGA_PLACEHOLDER}\` por el id de una saga existente.`,
    body: { component: 'SagaAssignment', zod: assignSagaSchema, example: { sagaId: SAGA_PLACEHOLDER, order: 1 } },
    responses: {
      200: ok('Libro asignado.', ref('Book')),
      400: fail(`${INVALID_BODY} También si falta \`order\` o no es mayor que 0.`),
      404: fail('`NOT_FOUND`: no existe el libro o la saga.'),
      409: fail(
        '`STANDALONE_BOOK`: el libro está marcado como independiente. ' +
          '`ALREADY_IN_POSITION`: el libro ya está en esa saga con ese orden. ' +
          '`ORDER_TAKEN`: otro libro de la saga ya tiene ese orden.',
      ),
    },
  },
  {
    method: 'delete',
    path: '/books/{id}/saga',
    tag: 'Libros',
    operationId: 'removeBookFromSaga',
    summary: 'Sacar un libro de su saga',
    description: 'El libro queda con `sagaId` y `order` a `null`, y su orden queda libre en la saga.',
    responses: {
      200: ok('Libro sin saga.', ref('Book')),
      404: fail(BOOK_NOT_FOUND),
      409: fail('`NOT_IN_SAGA`: el libro no está en ninguna saga.'),
    },
  },
  {
    method: 'post',
    path: '/books/{id}/readings',
    tag: 'Lecturas',
    operationId: 'addReading',
    summary: 'Registrar una lectura (empezar a leer, releer o anotar una lectura pasada)',
    description:
      'Todos los campos son opcionales. La lectura queda terminada si se envía `finished: true` o un `finishedAt` con valor; si no, queda en curso. ' +
      'Las lecturas anteriores nunca cambian: releer añade una lectura nueva. Solo puede haber una lectura en curso por libro. ' +
      READING_RULES,
    body: { component: 'NewReading', zod: createReadingSchema, example: { startedAt: '2026-12-22' } },
    responses: {
      201: ok('Lectura registrada: el libro completo.', ref('Book')),
      400: fail(`${INVALID_BODY} También si hay nota o reseña en una lectura en curso, si \`finishedAt\` es anterior a \`startedAt\` o si se envía \`finished: false\` con \`finishedAt\`.`),
      404: fail(BOOK_NOT_FOUND),
      409: fail('`READING_IN_PROGRESS`: el libro ya tiene una lectura en curso; termínala o bórrala antes de empezar otra.'),
    },
  },
  {
    method: 'patch',
    path: '/books/{id}/readings/{readingId}',
    tag: 'Lecturas',
    operationId: 'updateReading',
    summary: 'Terminar o corregir una lectura',
    description:
      'Actualización parcial de una lectura: solo cambian los campos enviados y los demás se vacían con `null`. ' +
      'Enviar `finished: true` o un `finishedAt` con valor termina una lectura en curso, y en la misma petición se pueden dar su nota y su reseña. ' +
      'Una lectura terminada no se puede reabrir (`finished` solo admite `true`). Las demás lecturas no cambian. ' +
      READING_RULES,
    body: {
      component: 'ReadingChanges',
      zod: updateReadingSchema,
      example: { finishedAt: '2026-12-30', rating: 9, review: 'Mejor en la relectura' },
    },
    responses: {
      200: ok('Lectura actualizada: el libro completo.', ref('Book')),
      400: fail(`${INVALID_BODY} También si queda nota o reseña en una lectura en curso, si \`finishedAt\` es anterior a \`startedAt\` o si se envía \`finished: false\`.`),
      404: fail(READING_NOT_FOUND),
    },
  },
  {
    method: 'delete',
    path: '/books/{id}/readings/{readingId}',
    tag: 'Lecturas',
    operationId: 'deleteReading',
    summary: 'Borrar una lectura',
    description:
      'Borra una lectura registrada por error. Las demás no cambian. Responde con el libro completo, con `status` y `rating` recalculados.',
    responses: {
      200: ok('Lectura borrada: el libro completo.', ref('Book')),
      404: fail(READING_NOT_FOUND),
    },
  },
  {
    method: 'post',
    path: '/sagas',
    tag: 'Sagas',
    operationId: 'createSaga',
    summary: 'Crear una saga',
    body: { component: 'SagaCreate', zod: createSagaSchema, example: { name: 'Dune', author: 'Frank Herbert' } },
    responses: { 201: ok('Saga creada.', ref('Saga')), 400: fail(`${INVALID_BODY} ${TEXT_RULES}`) },
  },
  {
    method: 'get',
    path: '/sagas',
    tag: 'Sagas',
    operationId: 'listSagas',
    summary: 'Listar sagas',
    description: 'Devuelve todas las sagas en orden de creación.',
    responses: { 200: ok('Lista de sagas.', { type: 'array', items: ref('Saga') }) },
  },
  {
    method: 'get',
    path: '/sagas/{id}',
    tag: 'Sagas',
    operationId: 'getSaga',
    summary: 'Obtener una saga',
    responses: { 200: ok('La saga.', ref('Saga')), 404: fail(SAGA_NOT_FOUND) },
  },
  {
    method: 'patch',
    path: '/sagas/{id}',
    tag: 'Sagas',
    operationId: 'updateSaga',
    summary: 'Actualizar una saga',
    description: 'Actualización parcial. Los libros de la saga no cambian.',
    body: { component: 'SagaUpdate', zod: updateSagaSchema, example: { name: 'Crónicas de Dune' } },
    responses: {
      200: ok('Saga actualizada.', ref('Saga')),
      400: fail(`${INVALID_BODY} También si se vacía \`name\` o \`author\`. ${TEXT_RULES}`),
      404: fail(SAGA_NOT_FOUND),
    },
  },
  {
    method: 'delete',
    path: '/sagas/{id}',
    tag: 'Sagas',
    operationId: 'deleteSaga',
    summary: 'Borrar una saga',
    description: 'Los libros de la saga no se borran: quedan con `sagaId` y `order` a `null`.',
    responses: { 204: noContent('Saga borrada.'), 404: fail(SAGA_NOT_FOUND) },
  },
  {
    method: 'get',
    path: '/sagas/{id}/books',
    tag: 'Sagas',
    operationId: 'listSagaBooks',
    summary: 'Listar los libros de una saga',
    description: 'Ordenados por `order` ascendente (los decimales se ordenan numéricamente).',
    responses: { 200: ok('Libros de la saga, en orden.', { type: 'array', items: ref('Book') }), 404: fail(SAGA_NOT_FOUND) },
  },
];

const nullable = (schema: JsonObject) => ({ ...schema, type: [schema.type as string, 'null'] });

const RESPONSE_SCHEMAS: Record<string, JsonObject> = {
  Book: {
    type: 'object',
    required: ['id', 'title', 'author', 'year', 'status', 'rating', 'standalone', 'sagaId', 'order', 'readings'],
    additionalProperties: false,
    properties: {
      id: { type: 'string' },
      title: { type: 'string' },
      author: { type: 'string' },
      year: nullable({ type: 'integer' }),
      status: {
        type: 'string',
        enum: [...STATUSES],
        description: 'Calculado: `por_leer` sin lecturas, `leyendo` con una en curso, `leido` si todas están terminadas.',
      },
      rating: {
        ...nullable({ type: 'integer', minimum: 1, maximum: 10 }),
        description: 'Calculado: nota de la lectura terminada más reciente que tenga nota.',
      },
      standalone: { type: 'boolean' },
      sagaId: nullable({ type: 'string' }),
      order: nullable({ type: 'number', exclusiveMinimum: 0 }),
      readings: {
        type: 'array',
        items: ref('Reading'),
        description: 'Historial: la lectura en curso primero, después las terminadas de la más reciente a la más antigua y al final las que no tienen fecha.',
      },
    },
  },
  Reading: {
    type: 'object',
    required: ['id', 'startedAt', 'finishedAt', 'finished', 'rating', 'review'],
    additionalProperties: false,
    properties: {
      id: { type: 'string' },
      startedAt: nullable({ type: 'string', format: 'date' }),
      finishedAt: nullable({ type: 'string', format: 'date' }),
      finished: { type: 'boolean' },
      rating: nullable({ type: 'integer', minimum: 1, maximum: 10 }),
      review: nullable({ type: 'string', maxLength: REVIEW_MAX_LENGTH }),
    },
  },
  Saga: {
    type: 'object',
    required: ['id', 'name', 'author'],
    additionalProperties: false,
    properties: { id: { type: 'string' }, name: { type: 'string' }, author: { type: 'string' } },
  },
  Error: {
    type: 'object',
    required: ['error'],
    additionalProperties: false,
    properties: {
      error: {
        type: 'object',
        required: ['code', 'message'],
        additionalProperties: false,
        properties: {
          code: { type: 'string', description: 'Código estable del error, por ejemplo `VALIDATION_ERROR` u `ORDER_TAKEN`.' },
          message: { type: 'string' },
          details: {
            type: 'array',
            items: {
              type: 'object',
              required: ['field', 'message'],
              additionalProperties: false,
              properties: { field: { type: 'string' }, message: { type: 'string' } },
            },
          },
        },
      },
    },
  },
};

/** Construye el documento OpenAPI 3.1 de la API. */
export function buildOpenApiDocument(): JsonObject {
  const schemas: Record<string, JsonObject> = { ...RESPONSE_SCHEMAS };
  const paths: Record<string, Record<string, JsonObject>> = {};

  for (const op of OPERATIONS) {
    const pathParams = [...op.path.matchAll(/\{(\w+)\}/g)].map((m) => m[1] as string);
    const operation: JsonObject = {
      tags: [op.tag],
      operationId: op.operationId,
      summary: op.summary,
      ...(op.description ? { description: op.description } : {}),
      ...(pathParams.length > 0
        ? { parameters: pathParams.map((name) => ({ name, in: 'path', required: true, schema: { type: 'string' } })) }
        : {}),
      responses: op.responses,
    };
    if (op.body) {
      // En PATCH /books sagaId y order existen en Zod solo para dar un mensaje claro;
      // additionalProperties: false ya los prohíbe en la documentación.
      schemas[op.body.component] = requestSchema(op.body.zod, op.operationId === 'updateBook' ? ['sagaId', 'order'] : []);
      operation.requestBody = {
        required: true,
        content: { 'application/json': { schema: ref(op.body.component), example: op.body.example } },
      };
    }
    paths[op.path] = { ...paths[op.path], [op.method]: operation };
  }

  return {
    openapi: '3.1.0',
    info: {
      title: 'API de libros y sagas',
      version: API_VERSION,
      description:
        'API REST en memoria para registrar libros y las sagas a las que pertenecen. ' +
        'Los datos se pierden al reiniciar el servidor. Todos los errores tienen la forma `{"error": {"code", "message", "details?"}}`.',
    },
    servers: [{ url: '/' }],
    tags: [
      { name: 'Libros', description: 'Libros, su estado de lectura y su pertenencia a una saga.' },
      { name: 'Lecturas', description: 'Historial de lecturas de cada libro: empezar, terminar, releer, corregir y borrar.' },
      { name: 'Sagas', description: 'Sagas y sus libros en orden de lectura.' },
    ],
    paths,
    components: { schemas },
  };
}
