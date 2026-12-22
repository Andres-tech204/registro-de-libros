# Design

## Context

La API (Express 5, Zod 4, TypeScript 7) separa validación (`src/http/schemas.ts`), reglas de negocio (`src/domain/book-service.ts`, `saga-service.ts`) y almacenamiento (`src/store/in-memory-store.ts`). El dominio solo depende de Node por `randomUUID` de `node:crypto`. Swagger UI ya se sirve en `/docs`. No hay código de navegador ni empaquetador. Motivación en `proposal.md`; requisitos en `specs/library-client` y `specs/web-ui`.

Objetivo de fondo: convertir después la página en una PWA sin servidor que guarde los datos en el teléfono. Esta propuesta prepara ese paso sin hacerlo.

## Goals / Non-Goals

**Goals:**
- La interfaz depende solo de la interfaz `LibraryClient`. Cambiar de la implementación HTTP a una local consiste en cambiar una línea del arranque (`main.ts`).
- Una sola definición de las reglas de negocio, compartida por la API y por el cliente en memoria: sin reglas duplicadas en el navegador.
- Interfaz probada con tests automáticos sin navegador real.

**Non-Goals:**
- Service worker, manifiesto de PWA, instalación, persistencia en `IndexedDB`/`localStorage` y sincronización.
- Frameworks de interfaz (React, Vue…), enrutado del lado del cliente y diseño gráfico elaborado.

## Decisions

### Estructura
```
web/
  index.html          página (secciones Libros y Sagas)
  styles.css
  tsconfig.json       lib DOM; incluye web/src y src/{domain,store,client} y schemas
  src/
    main.ts           arranque: crea HttpLibraryClient y monta la interfaz
    ui/               vistas y formularios; solo conocen LibraryClient
src/client/
  library-client.ts   interfaz LibraryClient, tipos de entrada, ClientError
  http-client.ts      HttpLibraryClient (fetch, URLs relativas)
  memory-client.ts    MemoryLibraryClient (Zod + BookService/SagaService + InMemoryStore)
```
`src/client` vive junto al dominio porque comparte sus tipos y lo importan tanto el navegador como los tests de Node.

### Contrato `LibraryClient`
- Métodos `Promise`: `listBooks`, `getBook`, `createBook`, `updateBook`, `deleteBook`, `assignToSaga(bookId, sagaId, order)`, `removeFromSaga`, `listSagas`, `getSaga`, `createSaga`, `updateSaga`, `deleteSaga` y `listSagaBooks`. Los tipos `Book` y `Saga` son los de `src/domain/types.ts`.
- Errores: `ClientError extends Error { code, details? }` con los mismos códigos de la API, más `NETWORK_ERROR` (solo en HTTP).
- `HttpLibraryClient(baseUrl = '')`: traduce las respuestas de error `{error: {code, message, details}}` a `ClientError`. Un fallo de `fetch` se traduce a `NETWORK_ERROR`.
- `MemoryLibraryClient(store = new InMemoryStore())`:
  - valida las entradas con los mismos esquemas Zod que los routers (`createBookSchema.parse`, etc.) y llama a los mismos servicios;
  - traduce `ZodError` y `DomainError` a `ClientError`, igual que `errorHandler`, reutilizando `zodDetails`;
  - devuelve copias de los objetos, para que la interfaz no pueda mutar el almacén.
- Para la futura PWA, la interfaz no cambia: ya trabaja con promesas a través de `LibraryClient`. Lo que cambia es la persistencia, y no puede ser un simple reemplazo de `InMemoryStore`: el almacén y los servicios del dominio son síncronos, mientras que `IndexedDB` es asíncrono. Ruta prevista (DT-17): un cliente nuevo para la PWA que carga todos los datos de `IndexedDB` en un `InMemoryStore` al arrancar, opera con los servicios como `MemoryLibraryClient` y guarda en `IndexedDB` tras cada cambio. Alternativa: hacer asíncronos el almacén y los servicios, con más cambios en el dominio y en la API.
- Alternativa: que la PWA reimplemente las reglas en el navegador. Descartado: duplicaría las reglas y podrían divergir de la API.

### Dominio portable
- `randomUUID` pasa a `globalThis.crypto.randomUUID()`, disponible en Node ≥ 19 y en todos los navegadores modernos. Sin cambio de comportamiento.
- Un test comprueba que `src/domain`, `src/store`, `src/client` y `src/http/schemas.ts` no importan módulos `node:*`.
- Riesgo: `crypto.randomUUID` solo existe en contextos seguros (HTTPS o `localhost`). La PWA se servirá por HTTPS, así que es aceptable. Queda anotado en los riesgos.

### Empaquetado con esbuild
- `scripts/build-web.mjs`: empaqueta `web/src/main.ts` en `dist/web/app.js` (ESM, minificado, con source map) y copia `index.html` y `styles.css` a `dist/web/`.
- Con `--watch` usa el modo de vigilancia de esbuild. `npm run dev` arranca a la vez esbuild en ese modo y `tsx watch` mediante un pequeño script (`scripts/dev.mjs`), sin dependencias nuevas.
- `npm run build` pasa a hacer `tsc` del servidor y luego `build-web`.
- `esbuild` ya está instalado como dependencia transitiva de tsx; se declara explícitamente (versión `0.28.x`).
- Alternativa: Vite. Descartado por ahora: es más pesado de configurar junto al servidor Express. Se podrá adoptar con la PWA si hace falta (`vite-plugin-pwa`).
- Alternativa: JavaScript sin empaquetar con ES modules. Descartado: se perderían los tipos compartidos con el dominio.

### Servir la página
- `createApp` sirve `dist/web` con `express.static` en `/`, después de las rutas de la API, `/docs` y `/openapi.json`, y antes de `notFoundHandler`.
- La ruta se resuelve con `new URL('../dist/web/', import.meta.url)`, que apunta a `<repo>/dist/web` tanto desde `src/app.ts` (tsx) como desde `dist/app.js`.
- Si `dist/web` no existe (falta compilar la página), `/` responde 404 JSON con un mensaje que indica ejecutar `npm run build`. La API sigue funcionando.

### Interfaz
- Vistas en TypeScript con DOM estándar. Un único `render()` por sección: recarga los datos del cliente y repinta la lista. Es simple, y con volúmenes personales el coste es irrelevante.
- `mountApp(root, { client, confirm })`: el cliente y la función de confirmación se inyectan. En producción, `confirm` es `window.confirm`; en los tests es una función simulada.
- **Formulario de libro**: `<form>` con `required` en título y autor. `<select>` de estado. La nota es un `<input type=number min=1 max=10 step=1>`, deshabilitado y vacío salvo con estado "Leído".
  - Al crear se envían solo los campos con valor.
  - Al editar se envía solo lo que ha cambiado (un `PATCH` mínimo).
  - Los textos se recortan antes de enviarlos, pero la validación real es la del cliente.
  - Al pasar de "Leído" a otro estado, la nota escrita se guarda en el formulario: se avisa de que se borrará al guardar y se recupera si se vuelve a "Leído".
- **Añadir a la saga**: panel con los libros que no están en la saga; los independientes aparecen deshabilitados con su aviso.
  - La selección es una lista ordenada; cada libro seleccionado muestra un `<input type=number step=any min=0>` con su orden propuesto: `floor(max(órdenes)) + 1 + posición`, o 1 si la saga está vacía.
  - Al confirmar se asignan uno a uno, en orden. Los que fallan quedan seleccionados con su mensaje de error.
- **Carga inicial**: hasta cargar los datos con éxito no se muestran las listas ni los formularios, solo el aviso con "Reintentar". Si una recarga posterior falla, se mantienen las listas ya cargadas junto al aviso.
- **Errores**: `ClientError.message` en una zona de aviso (`role="alert"`) junto a la acción; los `details` de validación se muestran junto a cada campo. Nunca se muestran ni `code` ni ids.
- **Accesibilidad básica**: etiquetas `<label>`, botones reales y foco visible. Diseño de una columna en móvil y dos en escritorio, con CSS sencillo y sin librerías.

### Tests
- **Contrato del cliente**: `test/client/contract.ts` exporta `runClientContract(name, factory)` con todos los escenarios de `library-client`. Se ejecuta con `MemoryLibraryClient` y con `HttpLibraryClient` apuntando a la app en un puerto aleatorio. Un test aparte, solo para HTTP, cubre `NETWORK_ERROR` con un puerto cerrado.
- **Interfaz**: tests con `happy-dom` (entorno por archivo) y `@testing-library/dom`, montando la interfaz con `MemoryLibraryClient`, que es más rápido y no necesita servidor. Cubren cada escenario de `web-ui`.
- **Aislamiento**: un test busca `fetch`, `XMLHttpRequest`, `localStorage` e `indexedDB` en `web/src/ui`.
- **Página servida**: un test de Supertest comprueba que `/` sirve el HTML y sus recursos, tras compilar la página en un `globalSetup` de Vitest.

## Risks / Trade-offs

- [La implementación en memoria y la HTTP podrían divergir] → La misma batería de contrato corre contra las dos.
- [`crypto.randomUUID` exige contexto seguro en el navegador] → `localhost` y HTTPS lo son. La PWA irá por HTTPS.
- [Repintar listas enteras en cada cambio] → Aceptable para cientos de libros. Si un día molesta, se puede optimizar sin cambiar el contrato.
- [Asignar varios libros son varias peticiones y no es atómico] → Se informa del resultado por libro. Los fallidos quedan seleccionados para reintentar.
- [El build tiene un paso más, `build-web`] → Va integrado en `npm run build` y `npm run dev`. Los tests compilan la página automáticamente.
- [Las reglas que la interfaz anticipa, como deshabilitar la nota, podrían desalinearse de las reales] → Son solo ayudas: la validación definitiva la hace siempre el cliente, y los tests de interfaz usan el cliente real en memoria.

## Migration Plan

Sin datos que migrar. Tras actualizar: `npm install` y `npm run build`, o `npm run dev` en desarrollo. Para deshacerlo, basta con revertir el commit; la API y `/docs` no dependen de la página.
