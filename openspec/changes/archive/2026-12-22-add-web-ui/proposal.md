# Proposal

## Why

Swagger UI (`/docs`) permite probar la API, pero es una herramienta técnica: hay que escribir JSON a mano y copiar ids entre peticiones. Quiero una página sencilla para usar el día a día: formularios con campos para añadir libros, listas donde elegir con un clic qué libros entran en una saga o qué libro o saga borrar. Además, más adelante esta página se convertirá en una PWA que funcione en el teléfono sin servidor, guardando los datos en el dispositivo; por eso el acceso a los datos debe quedar aislado desde ahora, para poder sustituirlo sin tocar la interfaz.

## What Changes

- Nueva **página web** en `GET /` (en español, adaptada a móvil), que deja de estar fuera de alcance:
  - **Libros**: lista de libros; formulario "Añadir libro" con campos para título, autor, año, estado, nota (solo disponible con estado "Leído") e independiente; edición de un libro existente con el mismo formulario.
  - **Sagas**: lista de sagas, cada una con sus libros en orden de lectura; formulario para crear y renombrar sagas.
  - **Añadir libros a una saga**: muestra los libros disponibles y permite seleccionarlos con un clic; propone para cada uno el siguiente orden libre (editable, admite decimales).
  - **Sacar un libro de su saga** y **cambiar su orden** desde la lista de la saga.
  - **Borrar** libros y sagas eligiéndolos en sus listas, con confirmación; al borrar una saga avisa de que sus libros se conservan.
  - Los errores de la API (por ejemplo, orden repetido) se muestran con su mensaje, sin códigos técnicos.
- Nueva **capa de acceso a datos** (`LibraryClient`): una interfaz con todas las operaciones de libros y sagas, de la que la página depende en exclusiva.
  - **Implementación HTTP**: llama a la API actual.
  - **Implementación en memoria**: ejecuta las mismas reglas de negocio en el navegador, sin servidor. Hoy sirve para probar la interfaz; es la base de la futura versión PWA, a la que solo le faltará persistir los datos en el dispositivo.
  - Una **batería de tests de contrato** común garantiza que ambas implementaciones se comportan igual: mismos resultados y mismos códigos de error.
- El dominio (`src/domain`) deja de depender de módulos exclusivos de Node, para poder ejecutarse también en el navegador.
- Swagger UI sigue en `/docs` y `/openapi.json` no cambia.

Supuestos:
- La página no necesita funcionar sin conexión todavía. La PWA (service worker, instalación, almacenamiento local) es un cambio posterior.
- Sin frameworks de interfaz: TypeScript y DOM estándar, para que la futura PWA sea ligera.

Fuera de alcance: PWA, persistencia en el dispositivo, sincronización entre dispositivos, usuarios y autenticación.

## Capabilities

### New Capabilities
- `library-client`: contrato de la capa de acceso a datos (operaciones, resultados y errores) e intercambiabilidad de sus implementaciones (HTTP y en memoria).
- `web-ui`: página web para gestionar libros y sagas: formularios, selección con clic, asignación a sagas con orden propuesto, borrado con confirmación y presentación de errores.

### Modified Capabilities
<!-- Ninguna: los endpoints de book-catalog, saga-catalog, saga-membership y api-docs no cambian de comportamiento. -->

## Impact

- Código nuevo en `web/` (página, estilos y TypeScript del navegador) y en `src/client/` (interfaz `LibraryClient` y sus dos implementaciones).
- `src/app.ts` sirve la página compilada en `/`. Las rutas de la API, `/docs` y `/openapi.json` no cambian.
- `src/domain/*`: `randomUUID` pasa de `node:crypto` al `crypto` global, disponible en Node 22 y en los navegadores. Sin cambio de comportamiento.
- Dependencias de desarrollo nuevas: `esbuild` (empaquetar el TypeScript del navegador), `happy-dom` y `@testing-library/dom` (tests de la interfaz).
- Scripts: el build y `npm run dev` compilan también la página.
- `README.md`: cómo usar la página.
