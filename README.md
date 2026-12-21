# API de libros y sagas

API REST en Node.js + TypeScript para registrar libros y las sagas a las que pertenecen.
Los datos se guardan **en memoria**: se pierden al reiniciar el proceso.

## Instalación y scripts

Requiere Node.js 22.12 o superior (la versión exacta usada en desarrollo está en `.nvmrc`).

```bash
npm install
npm run dev        # desarrollo con recarga (tsx watch)
npm run build      # compila a dist/
npm start          # ejecuta dist/server.js
npm test           # tests (Vitest + Supertest)
npm run typecheck  # comprobación de tipos
npm run lint       # linter (Biome); los avisos también hacen fallar el comando
```

El puerto se configura con la variable `PORT` (por defecto `3000`).

## Documentación interactiva

Con el servidor en marcha, abre **http://localhost:3000/docs** en el navegador. Es la forma más cómoda de probar la API:
Swagger UI lista todos los endpoints con sus campos, ejemplos y errores posibles, y con **Try it out → Execute**
envía la petición al propio servidor y muestra la respuesta, sin terminal ni problemas de comillas.

- `GET /docs`: página de Swagger UI. Funciona sin conexión a internet: todos sus recursos los sirve la propia API.
- `GET /openapi.json`: documento OpenAPI 3.1, importable en Postman, Insomnia o generadores de clientes.

Los esquemas de las peticiones se generan a partir de la misma validación que usa la API, y los tests comprueban
que cada respuesta real coincide con lo documentado.

## Modelo

**Libro**

| Campo        | Tipo                                  | Notas                                                    |
|--------------|---------------------------------------|----------------------------------------------------------|
| `id`         | string                                | generado por el servidor                                 |
| `title`      | string                                | obligatorio, no vacío                                    |
| `author`     | string                                | obligatorio, no vacío                                    |
| `year`       | entero \| null                        |                                                          |
| `status`     | `leido` \| `leyendo` \| `por_leer`    | por defecto `por_leer`                                   |
| `rating`     | entero 1–10 \| null                   | solo si `status` es `leido`                              |
| `standalone` | boolean                               | libro independiente; por defecto `false`                 |
| `sagaId`     | string \| null                        | se cambia con `PUT`/`DELETE /books/{id}/saga`            |
| `order`      | número > 0 \| null                    | admite decimales; obligatorio si hay `sagaId`            |

**Saga**: `id`, `name` (obligatorio) y `author` (obligatorio).

Cualquier campo no reconocido en el cuerpo de una petición se rechaza con 400.

## Endpoints

| Método   | Ruta                  | Descripción                                        | Éxito |
|----------|-----------------------|----------------------------------------------------|-------|
| `POST`   | `/books`              | Crear libro (opcionalmente con `sagaId` + `order`) | 201   |
| `GET`    | `/books`              | Listar libros (orden de creación)                  | 200   |
| `GET`    | `/books/{id}`         | Obtener libro                                      | 200   |
| `PATCH`  | `/books/{id}`         | Actualizar parcialmente (no saga ni orden)         | 200   |
| `DELETE` | `/books/{id}`         | Borrar libro                                       | 204   |
| `PUT`    | `/books/{id}/saga`    | Asignar a saga, cambiar de saga o de orden         | 200   |
| `DELETE` | `/books/{id}/saga`    | Sacar de su saga (pierde el orden)                 | 200   |
| `POST`   | `/sagas`              | Crear saga                                         | 201   |
| `GET`    | `/sagas`              | Listar sagas                                       | 200   |
| `GET`    | `/sagas/{id}`         | Obtener saga                                       | 200   |
| `PATCH`  | `/sagas/{id}`         | Actualizar saga                                    | 200   |
| `DELETE` | `/sagas/{id}`         | Borrar saga (sus libros quedan sin saga)           | 204   |
| `GET`    | `/sagas/{id}/books`   | Libros de la saga por `order` ascendente           | 200   |
| `GET`    | `/docs`               | Documentación interactiva (Swagger UI)             | 200   |
| `GET`    | `/openapi.json`       | Documento OpenAPI 3.1                              | 200   |

## Reglas

**Nota y estado**
- La nota solo puede existir con `status: "leido"`; enviarla con otro estado → 400.
- Al pasar de `leido` a otro estado, la nota se borra automáticamente.
- Se puede pasar a `leido` y poner nota en la misma petición. `leido` sin nota es válido.

**Sagas y orden**
- Un libro pertenece como máximo a una saga, y en ella el `order` es obligatorio, mayor que 0 y único.
- Un libro independiente (`standalone: true`) no puede entrar en una saga (409); primero hay que quitarle la marca.
- Un libro que está en una saga no puede marcarse como independiente (409).
- Repetir la misma saga y el mismo orden que el libro ya tiene → 409.
- Sacar de su saga un libro que no está en ninguna → 409.
- Al borrar una saga, sus libros no se borran: quedan con `sagaId` y `order` a `null`.

## Deuda técnica

Las mejoras conocidas y pendientes están en [docs/deuda-tecnica.md](docs/deuda-tecnica.md).

## Errores

Todas las respuestas de error tienen la forma:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "…", "details": [{ "field": "title", "message": "…" }] } }
```

`details` solo aparece en los errores de validación.

| HTTP | `code`                | Cuándo                                                          |
|------|-----------------------|-----------------------------------------------------------------|
| 400  | `VALIDATION_ERROR`    | Datos inválidos, campo desconocido, nota sin estado `leido`, saga sin orden |
| 400  | `INVALID_JSON`        | El cuerpo no es JSON válido                                     |
| 404  | `NOT_FOUND`           | Libro, saga o ruta inexistente                                  |
| 409  | `STANDALONE_BOOK`     | Asignar a una saga un libro independiente                       |
| 409  | `BOOK_IN_SAGA`        | Marcar como independiente un libro que está en una saga         |
| 409  | `ALREADY_IN_POSITION` | Asignar la misma saga y el mismo orden que el libro ya tiene    |
| 409  | `ORDER_TAKEN`         | El orden ya lo tiene otro libro de la saga                      |
| 409  | `NOT_IN_SAGA`         | Sacar de su saga un libro que no está en ninguna                |

Si una petición incumple varias reglas al asignar una saga, gana el primer error en este orden:
400 → 404 (libro, luego saga) → `STANDALONE_BOOK` → `ALREADY_IN_POSITION` → `ORDER_TAKEN`.

## Ejemplos con curl

```bash
# Crear una saga
curl -s -X POST localhost:3000/sagas -H 'Content-Type: application/json' \
  -d '{"name": "Dune", "author": "Frank Herbert"}'

# Crear un libro
curl -s -X POST localhost:3000/books -H 'Content-Type: application/json' \
  -d '{"title": "Dune", "author": "Frank Herbert", "year": 1965}'

# Asignarlo a la saga con orden 1 (sustituye <libro> y <saga> por sus id)
curl -s -X PUT localhost:3000/books/<libro>/saga -H 'Content-Type: application/json' \
  -d '{"sagaId": "<saga>", "order": 1}'

# Libros de la saga en orden
curl -s localhost:3000/sagas/<saga>/books

# Marcarlo como leído con nota en la misma petición
curl -s -X PATCH localhost:3000/books/<libro> -H 'Content-Type: application/json' \
  -d '{"status": "leido", "rating": 9}'

# Sacarlo de la saga
curl -s -X DELETE localhost:3000/books/<libro>/saga

# Borrar la saga (sus libros se conservan)
curl -s -X DELETE localhost:3000/sagas/<saga> -o /dev/null -w '%{http_code}\n'
```
