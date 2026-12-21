# Design

## Context

Repositorio vacío (solo `openspec/`): no hay código, dependencias ni convenciones previas. El entorno disponible es Node.js 22 y npm 10 sobre Windows. El comportamiento a cumplir está en `specs/book-catalog`, `specs/saga-catalog` y `specs/saga-membership`; la motivación, en `proposal.md`.

## Goals / Non-Goals

**Goals:**
- Una API pequeña y legible donde las reglas de negocio vivan en un único lugar, independiente de HTTP, y sean fáciles de testear.
- Cada escenario de las specs cubierto por al menos un test automático.
- Peticiones atómicas: una petición rechazada nunca deja cambios a medias.
- Poder sustituir el almacenamiento en memoria por una base de datos más adelante sin tocar las reglas.

**Non-Goals:**
- Concurrencia entre procesos, persistencia, paginación, filtros, búsqueda u ordenación configurable de `GET /books`.
- Documentación OpenAPI generada.

## Decisions

### Stack: Express 5 + Zod + Vitest/Supertest
- **Express 5**: el framework HTTP más conocido, con soporte nativo de handlers `async` (los errores lanzados llegan al middleware de errores sin envoltorios). Alternativa considerada: Fastify (más rápido y con validación por esquema integrada), descartado porque el rendimiento no importa aquí y Express es más simple de leer.
- **Zod** para validar cuerpos con `.strict()` (rechaza campos desconocidos, como pide la spec) y obtener tipos TypeScript del mismo esquema. Alternativa: validación manual, más código y más fácil de dejar huecos.
- **Vitest + Supertest** para tests unitarios del servicio y de integración HTTP. Alternativa: Jest, que requiere más configuración con TypeScript/ESM.
- **tsx** para ejecutar en desarrollo y `tsc` para compilar; TypeScript en modo `strict`.

### Arquitectura en tres capas
```
src/
  app.ts            createApp(store) → instancia Express (sin listen)
  server.ts         arranque: createApp(new InMemoryStore()).listen(PORT)
  http/             routers de /books y /sagas, esquemas Zod, middleware de errores
  domain/           tipos (Book, Saga, Status), errores de dominio, servicios con las reglas
  store/            InMemoryStore: Map<string, Book> y Map<string, Saga>
```
- Las **reglas** (nota/estado, independiente, orden único, existencia de saga) viven en los servicios de `domain/`, que no conocen Express. Los routers solo validan forma con Zod, llaman al servicio y serializan.
- `createApp(store)` recibe el almacén por parámetro: cada test crea una app con estado limpio y el arranque real queda separado.
- Alternativa: todo en los handlers. Descartado: mezcla HTTP con reglas y dificulta testear las reglas por separado.

### Modelo de datos
- `Book { id, title, author, year: number|null, status: 'leido'|'leyendo'|'por_leer', rating: number|null, standalone: boolean, sagaId: string|null, order: number|null }`.
- `Saga { id, name, author }`. La relación se guarda solo en el libro (`sagaId`); los libros de una saga se obtienen filtrando. Con almacenamiento en memoria y volúmenes personales, recorrer todos los libros es suficiente y evita mantener índices sincronizados.
- IDs con `crypto.randomUUID()`.
- Valores de `status` en ASCII y sin espacios (`leido`, `por_leer`) para evitar problemas de acentos y codificación en URLs y JSON.

### Validación en dos fases: forma y reglas
1. **Forma (Zod, en `http/`)** → 400: tipos, obligatorios, `rating` entero 1–10, `order` número finito > 0, `year` entero, campos desconocidos, `sagaId`/`order` prohibidos en `PATCH /books`, `sagaId` y `order` juntos en `POST /books`.
2. **Reglas (servicio)**, que calcula el **estado resultante** del libro antes de guardarlo:
   - Fusiona el libro actual con el parche. Si el estado anterior era `leido` y el nuevo no lo es, y el parche no trae `rating`, pone `rating = null`.
   - Si el resultado tiene `rating !== null` y `status !== 'leido'` → 400 (cubre "nota a un libro leyendo" y "cambiar a leyendo enviando nota").
   - `standalone: true` con `sagaId !== null` → 409.
   - Solo si todo pasa, se escribe en el almacén. Así se garantiza la atomicidad sin transacciones.
- La regla nota/estado se comprueba sobre el resultado, no sobre la petición, para tratar con una sola condición todas las combinaciones de estado y nota.

### Endpoints de pertenencia a saga
- `PUT /books/:id/saga` `{sagaId, order}` asigna, cambia de saga o cambia el orden. **No es idempotente**: repetir la misma saga y el mismo orden responde 409 `ALREADY_IN_POSITION`, para que el cliente sepa que la petición no tuvo efecto.
- `DELETE /books/:id/saga` saca el libro. **No es idempotente**: si el libro no está en ninguna saga responde 409 `NOT_IN_SAGA` (tras comprobar que el libro existe, 404 si no). Ambos 409 se lanzan antes de escribir nada, así que no hay cambios.
- Alternativa considerada: respuestas idempotentes (200 sin cambios). Descartada a petición del usuario: se prefiere que una operación sin efecto se señale como conflicto.
- Se eligió `PUT` sobre un subrecurso en lugar de `PATCH /books/:id` para que asignar/sacar sea una operación explícita con sus propios errores (404 de saga, 409); `PATCH /books/:id` rechaza `sagaId`/`order` con 400 para que solo haya una vía de cambio.
- Orden de comprobación del servicio, igual que en la spec: forma (400) → libro existe (404) → saga existe (404) → libro independiente (409 `STANDALONE_BOOK`) → misma saga y mismo orden que ya tiene (409 `ALREADY_IN_POSITION`) → orden ocupado por **otro** libro de la saga (409 `ORDER_TAKEN`). La comprobación de misma posición va antes que la de orden ocupado; si no, el propio libro haría que se informara `ORDER_TAKEN`. Un libro independiente nunca está en saga, así que `STANDALONE_BOOK` y `ALREADY_IN_POSITION` no pueden coincidir.
- `POST /books` con `sagaId`/`order` reutiliza la misma función de comprobación antes de insertar.

### Borrado de saga
`DELETE /sagas/:id` borra la saga y pone `sagaId = null`, `order = null` en todos sus libros, en la misma operación síncrona (no hay `await` intermedio, así que ninguna otra petición puede ver un estado intermedio).

### Errores
- Errores de dominio tipados: `ValidationError` (400, `VALIDATION_ERROR`), `NotFoundError` (404, `NOT_FOUND`), `ConflictError` (409, con códigos `STANDALONE_BOOK`, `BOOK_IN_SAGA`, `ALREADY_IN_POSITION`, `ORDER_TAKEN`, `NOT_IN_SAGA`).
- Un único middleware traduce errores de dominio y `ZodError` al formato `{error: {code, message, details?}}`; JSON mal formado → 400; rutas desconocidas → 404; cualquier otro error → 500 sin filtrar detalles internos.

### Comparación del orden
Los órdenes se comparan como `number` de JavaScript (`1.5 === 1.50`). La ordenación usa `(a, b) => a.order - b.order`. No se normalizan ni se redondean valores.

## Risks / Trade-offs

- [Los datos se pierden al reiniciar] → Aceptado por alcance; el almacén queda detrás de una clase para poder sustituirlo por una base de datos.
- [Precisión de coma flotante: `0.1 + 0.2` no es `0.3`] → Los órdenes se envían como literales y nunca se calculan, así que la comparación exacta es fiable en la práctica.
- [Recorrer todos los libros para comprobar órdenes y listar sagas es O(n)] → Irrelevante para una biblioteca personal; si hiciera falta, se añadiría un índice por saga dentro del almacén.
- [`.strict()` rechaza campos desconocidos y puede molestar a clientes que envíen campos extra] → Es deliberado: detecta errores como enviar `nota` en lugar de `rating`.
- [Valores de `status` sin acento difieren del lenguaje natural ("leído")] → Se documentan en el README con ejemplos.

## Migration Plan

No aplica: proyecto nuevo, sin datos ni consumidores previos. Despliegue local con `npm run build && npm start` (puerto `PORT`, por defecto 3000).
