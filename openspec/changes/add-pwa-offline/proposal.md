## Why

La página depende hoy del servidor de Node y guarda los datos en memoria: al reiniciar se pierde todo, y no se puede instalar ni usar sin conexión. Queremos un diario de lectura personal que viva en el teléfono, se instale como una app y funcione sin red (opción A de la exploración: datos en el dispositivo, sin servidor).

## What Changes

- Nuevo almacenamiento local en el navegador: los datos de libros, sagas y lecturas se guardan en el dispositivo y sobreviven a cerrar la app, recargar o reiniciar el teléfono. Los datos llevan una versión de formato para poder migrarlos en cambios futuros.
- Nueva implementación del cliente de datos con ese almacenamiento, que supera la misma batería de contrato que las implementaciones HTTP y en memoria. Nuevo código de error para cuando no se puede leer o guardar en el dispositivo.
- **BREAKING (para la página):** la página pasa a usar siempre el almacenamiento local. Lo creado en la página ya no se ve en la API (`/books`, `/docs`) ni al revés: son datos separados. La API REST, Swagger y el cliente HTTP siguen existiendo sin cambios.
- La página se puede instalar: manifiesto con nombre, colores e iconos (un libro, en SVG y PNG de 192 y 512 px).
- Funciona sin conexión: un service worker guarda los ficheros de la app. Cuando hay una versión nueva, la página avisa «Hay una versión nueva» con un botón «Actualizar».
- Preparada para GitHub Pages: todas las rutas son relativas, así que funciona tanto en la raíz (`npm start`) como en una subcarpeta (`usuario.github.io/repo/`). La publicación no forma parte de este cambio.
- La app pide al navegador que no borre sus datos por falta de espacio (almacenamiento persistente).

Fuera de alcance: exportar e importar (cambio `add-data-backup`, necesario antes de usar la app con datos reales), la publicación en GitHub Pages (cambio aparte, después de subir el repo) y la sincronización entre dispositivos.

## Capabilities

### New Capabilities
- `local-persistence`: guardar y cargar los datos en el dispositivo, con versión de formato, migraciones y comportamiento ante errores y varias pestañas.
- `installable-app`: manifiesto e iconos, funcionamiento sin conexión, aviso de actualización y rutas relativas para publicar en una subcarpeta.

### Modified Capabilities
- `library-client`: tercera implementación (local) en la batería de contrato y nuevo código de error `STORAGE_ERROR`.
- `web-ui`: la página usa los datos del dispositivo en lugar de los del servidor y avisa si no puede leerlos o guardarlos.

## Impact

- Código nuevo: `src/client/local-client.ts` y almacenamiento en `IndexedDB`; registro del service worker y aviso de actualización en `web/src/`; `web/manifest.webmanifest` e iconos en `web/icons/`.
- Modificado: `web/src/main.ts` (elige el cliente local), `scripts/build-web.mjs` (copia manifiesto e iconos y genera el service worker con la lista de ficheros y su versión), `web/index.html` (manifiesto, color de tema e icono), generación de ids (alternativa cuando `crypto.randomUUID` no existe, por ejemplo por HTTP en la red local).
- Dependencia de desarrollo nueva: `fake-indexeddb`, para probar el almacenamiento en los tests.
- Tests: contrato para el cliente local, persistencia, migración, errores de almacenamiento, aviso de actualización y comprobación de rutas relativas.
- Documentación: README (cómo instalarla, dónde están los datos, aviso de que aún no hay copia de seguridad) y deuda técnica (DT-16 y DT-17 resueltas).
