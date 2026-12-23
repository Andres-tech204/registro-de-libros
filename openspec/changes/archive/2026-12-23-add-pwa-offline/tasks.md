## 1. Base: ids y almacén

- [x] 1.1 Crear `src/domain/ids.ts` con `newId()` (`randomUUID` o, si no existe, UUID v4 con `getRandomValues`) y usarlo en los servicios de libros, sagas y lecturas; test de ambos caminos
- [x] 1.2 Añadir `toData()` y `static fromData(data)` a `InMemoryStore`, conservando el orden de creación; tests

## 2. Almacenamiento local

- [x] 2.1 Instalar `fake-indexeddb` como dependencia de desarrollo
- [x] 2.2 Crear el formato guardado (`FORMAT_VERSION = 1`, `{ formatVersion, books, sagas }`) y `migrate()` con la tabla de migraciones vacía, comprobación de forma, error por versión futura y por datos dañados; tests unitarios (incluida una migración ficticia)
- [x] 2.3 Crear `LibraryStorage` e `IndexedDbStorage` (base de datos `mis-libros`, almacén `data`, clave `library`), con los fallos traducidos a `STORAGE_ERROR` y su mensaje
- [x] 2.4 Añadir `STORAGE_ERROR` a los códigos de `ClientError`
- [x] 2.5 Crear `LocalLibraryClient`: por cada operación, cerrojo Web Locks si existe, cargar, ejecutar con `MemoryLibraryClient` sobre un `InMemoryStore` temporal y guardar si modifica y tuvo éxito
- [x] 2.6 Pasar `runClientContract` con `LocalLibraryClient` sobre `fake-indexeddb`
- [x] 2.7 Tests de persistencia y errores: dos clientes sobre la misma base de datos (recargar y otra pestaña), fallo al guardar (`STORAGE_ERROR` sin cambios), primera vez sin datos (nada se escribe), versión futura sin sobrescribir

## 3. Página con datos del dispositivo

- [x] 3.1 `main.ts`: usar `LocalLibraryClient(new IndexedDbStorage())` y pedir almacenamiento persistente sin tratar el resultado
- [x] 3.2 Mostrar `STORAGE_ERROR` con su mensaje al abrir (solo aviso y «Reintentar») y al guardar (en el formulario, sin perder lo escrito)
- [x] 3.3 Test de aislamiento: prohibir también que la interfaz importe `local-client` e `indexeddb-storage`
- [x] 3.4 Tests de página para los escenarios de «Datos del dispositivo», salvo el de la API, que va en un test de API: un libro creado con el cliente local no aparece en `GET /books`

## 4. Instalable

- [x] 4.1 Dibujar `web/icons/icon.svg` y crear `scripts/make-icons.mjs` (Node puro con `zlib`) que genera `icon-192.png`, `icon-512.png` e `icon-maskable-512.png`; generarlos y guardarlos en el repo
- [x] 4.2 Crear `web/manifest.webmanifest` y enlazar manifiesto, `theme-color`, icono y `apple-touch-icon` en `index.html`
- [x] 4.3 `build-web.mjs`: copiar el manifiesto y los iconos a `dist/web`
- [x] 4.4 Test: el manifiesto tiene los campos del requisito, con rutas relativas, y cada icono responde 200 con el tamaño declarado (leído de la cabecera PNG)

## 5. Sin conexión y actualizaciones

- [x] 5.1 Crear `web/src/sw.ts` (instalar en `mis-libros-<VERSION>`, activar y borrar cachés antiguas, servir la caché para navegaciones y `ASSETS`, red para el resto, `SKIP_WAITING`)
- [x] 5.2 `build-web.mjs`: compilar `sw.js` con `ASSETS` y `VERSION` (SHA-256 del contenido) en producción, y el `sw.js` de autodesactivación en `--watch`; `PWA_ENABLED` para el registro
- [x] 5.3 Crear `web/src/pwa.ts`: registrar `./sw.js`, detectar la versión en espera, `update()` al volver a la pestaña, `SKIP_WAITING` y recarga única en `controllerchange`
- [x] 5.4 `AppHandle.notifyUpdate(apply)`: franja «Hay una versión nueva» con botón «Actualizar» (`role="status"`) y estilos
- [x] 5.5 Tests: aviso y botón en la página; `pwa.ts` con un `serviceWorker` simulado (aviso solo si ya había `controller`, `SKIP_WAITING` al actualizar, una sola recarga); `sw.js` compilado contiene la lista y la versión; dos compilaciones sin cambios dan el mismo `sw.js` y un cambio en `styles.css` cambia la versión

## 6. Subcarpeta y red local

- [x] 6.1 Test: ninguna referencia a recursos propios en `index.html`, manifiesto y `sw.js` compilados empieza por `/` ni incluye host; servida `dist/web` bajo `/repo/`, todos los recursos responden 200

## 7. Documentación y verificación

- [x] 7.1 README: instalar la app, dónde viven los datos, datos separados de la API, aviso de que aún no hay copia de seguridad, `npm run dev` sin service worker, uso por la red local sin instalación
- [x] 7.2 Deuda técnica: marcar DT-16 y DT-17 como resueltas y anotar los riesgos nuevos (Safari/iOS y datos sin respaldo hasta `add-data-backup`)
- [x] 7.3 typecheck, lint, test, build y `npm audit`
- [x] 7.4 Navegador real (Edge sin interfaz, sirviendo `dist/web` bajo `/repo/`): se registra el service worker con ámbito `/repo/`, el manifiesto es instalable, al recargar se conservan los datos, sin red abre y permite crear, y al compilar un cambio aparece «Hay una versión nueva» y «Actualizar» recarga sin perder datos
