import * as z from 'zod';
import { STATUSES } from '../domain/types.js';
import {
  assignSagaSchema,
  createBookSchema,
  createSagaSchema,
  updateBookSchema,
  updateSagaSchema,
} from './schemas.js';

export const API_VERSION = '0.1.0';

type JsonObject = Record<string, unknown>;
type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

/** Una operación documentada. `body` enlaza con el esquema Zod que valida la petición real. */
export interface OperationSpec {
  method: Method;
  path: string;
  tag: 'Libros' | 'Sagas';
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

const INVALID_BODY = '`VALIDATION_ERROR`: datos inválidos o campo no reconocido (ver `details`). `INVALID_JSON`: el cuerpo no es JSON válido.';
const BOOK_NOT_FOUND = '`NOT_FOUND`: no existe ningún libro con ese id.';
const SAGA_NOT_FOUND = '`NOT_FOUND`: no existe ninguna saga con ese id.';
const RATING_RULES =
  'La nota (`rating`, entero 1–10) solo puede existir con `status: "leido"`; enviarla con otro estado responde 400. ' +
  'Al pasar de `leido` a otro estado la nota se borra automáticamente. Se puede pasar a `leido` y poner nota en la misma petición.';
const SAGA_PLACEHOLDER = 'REEMPLAZA-POR-EL-ID-DE-UNA-SAGA';

export const OPERATIONS: OperationSpec[] = [
  {
    method: 'post',
    path: '/books',
    tag: 'Libros',
    operationId: 'createBook',
    summary: 'Crear un libro',
    description:
      '`title` y `author` son obligatorios. Por defecto `status` es `por_leer` y `standalone` es `false`. ' +
      `${RATING_RULES} Opcionalmente se puede crear dentro de una saga enviando \`sagaId\` y \`order\` juntos, con las mismas reglas que \`PUT /books/{id}/saga\`.`,
    body: {
      component: 'BookCreate',
      zod: createBookSchema,
      example: { title: 'Dune', author: 'Frank Herbert', year: 1965, status: 'leido', rating: 9 },
    },
    responses: {
      201: ok('Libro creado.', ref('Book')),
      400: fail(`${INVALID_BODY} También si hay nota sin estado \`leido\` o si se envía \`sagaId\` sin \`order\` (o al revés).`),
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
      'Actualización parcial: solo cambian los campos enviados; los opcionales se borran enviando `null`. ' +
      `${RATING_RULES} La saga y el orden no se cambian aquí: usa \`PUT\` o \`DELETE /books/{id}/saga\`.`,
    body: { component: 'BookUpdate', zod: updateBookSchema, example: { status: 'leyendo' } },
    responses: {
      200: ok('Libro actualizado.', ref('Book')),
      400: fail(`${INVALID_BODY} También si queda nota sin estado \`leido\`, si se vacía \`title\` o \`author\`, o si se envía \`sagaId\` u \`order\`.`),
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
    description: 'Si el libro estaba en una saga, su orden queda libre.',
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
    path: '/sagas',
    tag: 'Sagas',
    operationId: 'createSaga',
    summary: 'Crear una saga',
    body: { component: 'SagaCreate', zod: createSagaSchema, example: { name: 'Dune', author: 'Frank Herbert' } },
    responses: { 201: ok('Saga creada.', ref('Saga')), 400: fail(INVALID_BODY) },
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
      400: fail(`${INVALID_BODY} También si se vacía \`name\` o \`author\`.`),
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
    required: ['id', 'title', 'author', 'year', 'status', 'rating', 'standalone', 'sagaId', 'order'],
    additionalProperties: false,
    properties: {
      id: { type: 'string' },
      title: { type: 'string' },
      author: { type: 'string' },
      year: nullable({ type: 'integer' }),
      status: { type: 'string', enum: [...STATUSES] },
      rating: nullable({ type: 'integer', minimum: 1, maximum: 10 }),
      standalone: { type: 'boolean' },
      sagaId: nullable({ type: 'string' }),
      order: nullable({ type: 'number', exclusiveMinimum: 0 }),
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
    const operation: JsonObject = {
      tags: [op.tag],
      operationId: op.operationId,
      summary: op.summary,
      ...(op.description ? { description: op.description } : {}),
      ...(op.path.includes('{id}')
        ? { parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }] }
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
      { name: 'Sagas', description: 'Sagas y sus libros en orden de lectura.' },
    ],
    paths,
    components: { schemas },
  };
}
