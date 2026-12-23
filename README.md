# Mis libros y sagas

Diario de lectura personal: libros, sagas y el historial de cada lectura. Tiene dos partes:

- **App web instalable (PWA):** funciona sin conexión y guarda los datos en el propio dispositivo. Se puede
  publicar como web estática (`dist/web/`); aún no está publicada.
- **API REST** en Node.js + TypeScript, con documentación Swagger. Sus datos se guardan **en memoria** y se
  pierden al reiniciar el proceso; sirve para desarrollo y pruebas.

## Instalación y scripts

Requiere Node.js 22.12 o superior (la versión exacta usada en desarrollo está en `.nvmrc`).

```bash
npm install
npm run dev        # desarrollo: recompila la página y reinicia el servidor al guardar
npm run build      # compila la API a dist/ y la página a dist/web/
npm run build:web  # compila solo la página
npm start          # ejecuta dist/server.js (antes, npm run build)
npm test           # tests (Vitest + Supertest)
npm run typecheck  # comprobación de tipos (API y página)
npm run lint       # linter (Biome); los avisos también hacen fallar el comando
```

El puerto se configura con la variable `PORT` (por defecto `3000`).

## Página web

Con el servidor en marcha, abre **http://localhost:3000/** en el navegador. Para instalarla en el teléfono
hace falta publicarla por HTTPS (ver [Instalar la app en el teléfono](#instalar-la-app-en-el-teléfono)).

> **Tus datos se guardan en el dispositivo**, en el navegador donde abres la página, no en el servidor. Si
> borras los datos del navegador o cambias de dispositivo, se pierden: haz copias de seguridad con
> «Exportar copia» (ver [Copia de seguridad](#copia-de-seguridad)).

- **Libros:** formulario "Añadir libro" (título y autor obligatorios) con la opción **Lectura**: "Por leer",
  "Empezar a leer" (con la fecha de hoy) o "Ya lo leí" (fecha de fin opcional, nota y reseña). La lista se agrupa
  por estado: primero los que estás leyendo, después los pendientes y al final los leídos, cada uno con su nota
  actual y cuántas veces lo has leído. En cada libro, "Editar", "Lecturas" y "Borrar".
- **Lecturas** (diario de lectura): el historial del libro, de la lectura más reciente a la más antigua, con sus
  fechas, nota y reseña. Desde ahí:
  - **Empezar a leer** o **Releer** (con la fecha de hoy, editable). Releer añade una lectura nueva: las
    anteriores conservan su nota y su reseña.
  - **Terminar** la lectura en curso, con fecha de fin, nota y reseña.
  - **Registrar lectura anterior**, para libros leídos hace tiempo (las fechas se pueden dejar vacías).
  - **Editar** (corregir fechas, nota o reseña) y **Borrar** cada lectura.
- **Sagas:** formulario "Crear saga", y en cada saga sus libros en orden de lectura con su número. Desde ahí:
  - **Añadir libros:** muestra los libros que no están en la saga; haz clic en los que quieras. A cada uno se le
    propone el siguiente orden libre, que puedes cambiar (admite decimales, por ejemplo 1.5).
  - **Guardar orden** y **Sacar de la saga** en cada libro de la saga.
  - **Editar** y **Borrar**. Al borrar una saga, sus libros se conservan sin saga.
- Todo borrado pide confirmación. Los errores se muestran junto a lo que falló, sin perder lo escrito.
- **Copia de seguridad:** al final de la página, «Exportar copia» e «Importar copia» (ver abajo).

La página la sirve el propio servidor desde `dist/web/`. Si no está compilada, `/` responde 404 y pide
ejecutar `npm run build`; la API sigue funcionando.

### App instalable y sin conexión (PWA)

- **Dónde están los datos:** en el almacenamiento del navegador (IndexedDB) del dispositivo. La página y la API
  tienen **datos separados**: lo que crees en la página no aparece en `/books` ni en Swagger, y al revés.
  Cada dirección (`localhost:3000`, la versión publicada…) tiene sus propios datos.
- **Instalar:** hace falta abrirla por **HTTPS** (o en `localhost`). En Android (Chrome), menú ⋮ →
  «Instalar aplicación»; en iPhone (Safari), Compartir → «Añadir a pantalla de inicio». Por HTTP en la red local
  la página funciona, pero no se instala ni funciona sin conexión.
- **Sin conexión:** `npm run build` genera en `dist/web/` un service worker que guarda la página, los estilos,
  el manifiesto y los iconos. `npm run dev` no lo activa, para que los cambios se vean al recargar.
- **Versiones nuevas:** al publicar una versión, la app instalada muestra «Hay una versión nueva» con el botón
  «Actualizar».
- **Publicar:** `dist/web/` es una web estática con rutas relativas; funciona en una subcarpeta como
  `https://usuario.github.io/repo/`.
- **Iconos:** se generan con `node scripts/make-icons.mjs` (sin dependencias) en `web/icons/`.

### Copia de seguridad

- **Exportar copia** descarga `mis-libros-AAAA-MM-DD.json` con todos los libros, lecturas y sagas del
  dispositivo. Es un JSON legible; no está cifrado, así que guárdalo donde no lo vea quien no debe.
- **Importar copia** **reemplaza todos** los datos del dispositivo por los del fichero:
  1. Comprueba el fichero entero antes de tocar nada. Si no es una copia de esta app, es de una versión más
     nueva o tiene datos que no cumplen las reglas, dice qué falla y dónde, y no cambia nada.
  2. Pide confirmación con cuántos libros y sagas tienes y cuántos trae el fichero.
  3. Descarga antes un respaldo de tus datos actuales, `mis-libros-respaldo-AAAA-MM-DD-HHMMSS.json` (si no
     tienes datos, no hace falta). Si importaste el fichero equivocado, importa ese respaldo para volver atrás.
  4. Reemplaza los datos de una sola vez: si no se puede guardar, quedan los anteriores.
- **Pasar los datos a otro teléfono** o de `localhost` a la versión publicada: exporta en uno, lleva el fichero
  al otro (correo, nube, cable…) e impórtalo allí.
- **En iPhone**, con la app instalada, la descarga automática del respaldo puede no completarse. Antes de importar,
  haz tú una copia con «Exportar copia» y comprueba que se guardó en Archivos.

### Capa de datos

La interfaz no llama a la API directamente: recibe un **cliente** (`LibraryClient`, en
`src/client/library-client.ts`) y solo usa sus métodos (`listBooks`, `createBook`, `assignToSaga`…).

| Implementación | Dónde | Uso |
|----------------|-------|-----|
| `HttpLibraryClient` | `src/client/http-client.ts` | Llama a la API con `fetch`. |
| `MemoryLibraryClient` | `src/client/memory-client.ts` | Sin servidor: usa en el navegador las mismas validaciones y reglas que la API. La usan los tests de la interfaz. |
| `LocalLibraryClient` | `src/client/local-client.ts` | **La que usa la página:** guarda los datos en el dispositivo (IndexedDB) con las mismas reglas. |

Las tres pasan la misma batería de tests de contrato (`test/client/contract.ts`), y la elección se hace en un
único sitio, `web/src/main.ts`. El cliente local, en cada operación, carga los datos guardados, aplica la
operación con `MemoryLibraryClient` y, si cambió algo, los guarda antes de responder. Lo hace bajo un cerrojo
compartido entre pestañas, para que una no borre los cambios de otra. Los datos llevan una versión de formato
para poder migrarlos en el futuro. Un test impide que `web/src/ui/` use `fetch` o el almacenamiento del
navegador, y otro que el dominio dependa de módulos de Node.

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
| `title`      | string                                | obligatorio, con al menos una letra (admite cifras)      |
| `author`     | string                                | obligatorio, con al menos una letra y sin cifras         |
| `year`       | entero \| null                        |                                                          |
| `status`     | `leido` \| `leyendo` \| `por_leer`    | calculado a partir de `readings`; no se envía            |
| `rating`     | entero 1–10 \| null                   | calculado: nota actual; no se envía                      |
| `standalone` | boolean                               | libro independiente; por defecto `false`                 |
| `sagaId`     | string \| null                        | se cambia con `PUT`/`DELETE /books/{id}/saga`            |
| `order`      | número > 0 \| null                    | admite decimales; obligatorio si hay `sagaId`            |
| `readings`   | array de lecturas                     | historial; se gestiona con `/books/{id}/readings`        |

**Lectura**

| Campo        | Tipo                                  | Notas                                                    |
|--------------|---------------------------------------|----------------------------------------------------------|
| `id`         | string                                | generado por el servidor                                 |
| `startedAt`  | fecha `YYYY-MM-DD` \| null            | `null` = sin fecha exacta                                |
| `finishedAt` | fecha `YYYY-MM-DD` \| null            | no anterior a `startedAt`                                |
| `finished`   | boolean                               | `true` si se envía `finished: true` o un `finishedAt`    |
| `rating`     | entero 1–10 \| null                   | solo en lecturas terminadas                              |
| `review`     | texto (hasta 10.000) \| null          | solo en lecturas terminadas; en blanco se guarda `null`  |

**Saga**: `id`, `name` (obligatorio, con al menos una letra; admite cifras) y `author` (obligatorio, con al menos una letra y sin cifras).

En título, nombre y autor se admiten acentos, ñ y signos como puntos, comas, apóstrofos o guiones (`J. R. R. Tolkien`, `Fahrenheit 451`).

Cualquier campo no reconocido en el cuerpo de una petición se rechaza con 400; su detalle lo nombra (`El campo «status» no se reconoce`).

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
| `POST`   | `/books/{id}/readings` | Registrar una lectura (empezar, releer o anterior) | 201   |
| `PATCH`  | `/books/{id}/readings/{readingId}` | Terminar o corregir una lectura       | 200   |
| `DELETE` | `/books/{id}/readings/{readingId}` | Borrar una lectura                    | 200   |
| `POST`   | `/sagas`              | Crear saga                                         | 201   |
| `GET`    | `/sagas`              | Listar sagas                                       | 200   |
| `GET`    | `/sagas/{id}`         | Obtener saga                                       | 200   |
| `PATCH`  | `/sagas/{id}`         | Actualizar saga                                    | 200   |
| `DELETE` | `/sagas/{id}`         | Borrar saga (sus libros quedan sin saga)           | 204   |
| `GET`    | `/sagas/{id}/books`   | Libros de la saga por `order` ascendente           | 200   |
| `GET`    | `/docs`               | Documentación interactiva (Swagger UI)             | 200   |
| `GET`    | `/openapi.json`       | Documento OpenAPI 3.1                              | 200   |
| `GET`    | `/`                   | Página web para gestionar libros y sagas           | 200   |

## Reglas

**Lecturas, estado y nota**
- `status` y `rating` del libro no se envían (400 si se envían): se calculan a partir de sus lecturas.
  - `status`: `por_leer` sin lecturas, `leyendo` con una en curso, `leido` si todas están terminadas.
  - `rating`: la nota de la lectura terminada más reciente que tenga nota. Empezar a releer no la cambia.
- Releer añade una lectura: las anteriores nunca se borran ni se reemplazan.
- Solo puede haber una lectura en curso por libro (409 `READING_IN_PROGRESS`); sí se puede registrar una
  lectura ya terminada mientras otra está en curso.
- Nota y reseña solo en lecturas terminadas. Una lectura terminada no se puede reabrir (`finished: false` → 400).
- Todas las operaciones de lecturas responden con el libro completo. `readings` va ordenado: la lectura en curso,
  después las terminadas de la más reciente a la más antigua, y al final las que no tienen fecha.

**Sagas y orden**
- Un libro pertenece como máximo a una saga, y en ella el `order` es obligatorio, mayor que 0 y único.
- Un libro independiente (`standalone: true`) no puede entrar en una saga (409); primero hay que quitarle la marca.
- Un libro que está en una saga no puede marcarse como independiente (409).
- Repetir la misma saga y el mismo orden que el libro ya tiene → 409.
- Sacar de su saga un libro que no está en ninguna → 409.
- Al borrar una saga, sus libros no se borran: quedan con `sagaId` y `order` a `null`.

## Subir el repositorio a GitHub

El repositorio ya está en https://github.com/Andres-tech204/registro-de-libros. Para subir una copia a otro
repositorio, no hace falta preparar nada: `node_modules/`, `dist/` y `coverage/` están en
`.gitignore`, y `.gitattributes` fija los finales de línea en LF.

1. En GitHub, crea un repositorio **vacío** (sin README, licencia ni `.gitignore`).
2. Desde la carpeta del proyecto (la rama principal es `main`):

   ```bash
   git remote add origin https://github.com/USUARIO/REPO.git
   git push -u origin main
   ```


Ten en cuenta que los commits llevan el nombre y el correo configurados en git, y en un repositorio público
cualquiera puede verlos.

## Publicar en Render

La página se publica en [Render](https://render.com) como sitio estático con HTTPS. La configuración está en
`render.yaml` (un *Blueprint*):

| Cuándo | Qué hace Render |
|--------|-----------------|
| Commit a `main` | `npm ci`, typecheck, lint, tests y compilación. Si todo va bien, publica `dist/web/`. |
| Falla cualquier paso | No publica; sigue en línea la versión anterior. |
| Otra rama o pull request | Nada (sin vistas previas). |

- Solo se publica la página (`index.html`, `app.js`, estilos, manifiesto, iconos y service worker). La API, Swagger
  y el código fuente no.
- `index.html` y `sw.js` se sirven con `Cache-Control: no-cache`, así que la app instalada detecta enseguida cada
  versión nueva y muestra «Hay una versión nueva».

**Crear el sitio (una sola vez):**

1. Crea una cuenta en https://render.com (puedes entrar con GitHub).
2. En el panel de Render: **New → Blueprint**. Conecta GitHub si te lo pide y da acceso al repositorio
   `registro-de-libros`.
3. Elige el repositorio: Render lee `render.yaml` y muestra el sitio `registro-de-libros`. Pulsa
   **Deploy Blueprint** (o **Apply**).
4. Espera a que la primera publicación quede en **Live**. La dirección aparece arriba en la página del sitio
   (`https://registro-de-libros.onrender.com` o, si ese nombre está ocupado, una parecida con un sufijo).

**Después:**

- **Ver si una publicación fue bien:** en el sitio, pestaña **Events** o **Deploys**. Si falló, ahí está la salida
  de cada paso (por ejemplo, qué test falló).
- **Publicar otra vez a mano:** **Manual Deploy → Deploy latest commit**.
- **Si GitHub no deja conectar Render:** crea el sitio con **New → Static Site → Public Git Repository** y la URL
  `https://github.com/Andres-tech204/registro-de-libros`, con el comando de compilación y la carpeta
  `dist/web` de `render.yaml`. Así no publica solo en cada commit: hay que usar **Manual Deploy**.

## Instalar la app en el teléfono

Hace falta abrir la versión publicada por **HTTPS** (aún no está publicada).

- **Android (Chrome):** abre la dirección → menú ⋮ → «Instalar aplicación» (o «Añadir a pantalla de inicio»).
- **iPhone (Safari):** abre la dirección en **Safari** (no en otro navegador) → botón Compartir →
  «Añadir a pantalla de inicio».

Ábrela una vez con conexión; después funciona sin ella.

**Los datos son de cada dirección y cada dispositivo.** La app publicada empieza vacía: lo que creaste en
`localhost:3000` o en otro teléfono no aparece. Para pasarlo, usa «Exportar copia» donde están los datos, lleva
el fichero al teléfono (correo, nube, cable…) y usa «Importar copia» en la app instalada.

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
| 400  | `VALIDATION_ERROR`    | Datos inválidos, campo desconocido, `status`/`rating` en el libro, nota o reseña en una lectura en curso, saga sin orden |
| 400  | `INVALID_JSON`        | El cuerpo no es JSON válido                                     |
| 404  | `NOT_FOUND`           | Libro, saga, lectura o ruta inexistente                         |
| 409  | `STANDALONE_BOOK`     | Asignar a una saga un libro independiente                       |
| 409  | `BOOK_IN_SAGA`        | Marcar como independiente un libro que está en una saga         |
| 409  | `ALREADY_IN_POSITION` | Asignar la misma saga y el mismo orden que el libro ya tiene    |
| 409  | `ORDER_TAKEN`         | El orden ya lo tiene otro libro de la saga                      |
| 409  | `NOT_IN_SAGA`         | Sacar de su saga un libro que no está en ninguna                |
| 409  | `READING_IN_PROGRESS` | Empezar una lectura cuando el libro ya tiene otra en curso      |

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

# Registrar una lectura antigua, sin fechas, con nota
curl -s -X POST localhost:3000/books/<libro>/readings -H 'Content-Type: application/json' \
  -d '{"finished": true, "rating": 7, "review": "Lento al principio"}'

# Empezar a releerlo hoy (la respuesta es el libro: la nueva lectura es la primera de "readings")
curl -s -X POST localhost:3000/books/<libro>/readings -H 'Content-Type: application/json' \
  -d '{"startedAt": "2026-12-22"}'

# Terminar la relectura con otra nota (sustituye <lectura> por su id)
curl -s -X PATCH localhost:3000/books/<libro>/readings/<lectura> -H 'Content-Type: application/json' \
  -d '{"finishedAt": "2026-12-30", "rating": 9, "review": "Mejor en la relectura"}'

# Sacarlo de la saga
curl -s -X DELETE localhost:3000/books/<libro>/saga

# Borrar la saga (sus libros se conservan)
curl -s -X DELETE localhost:3000/sagas/<saga> -o /dev/null -w '%{http_code}\n'
```
