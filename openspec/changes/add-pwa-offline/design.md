## Context

- `web/src/main.ts` es el único sitio que elige el cliente de datos; hoy usa `HttpLibraryClient`. La interfaz (`web/src/ui/`) solo habla con `LibraryClient`, y un test de aislamiento lo vigila.
- `MemoryLibraryClient` (`src/client/memory-client.ts`) aplica todas las validaciones y reglas sobre un `InMemoryStore` síncrono (`Map` de libros y sagas). Cada operación devuelve copias (`structuredClone`) y traduce los errores con `toClientError`.
- `test/client/contract.ts` es la batería de contrato. Hoy la pasan el cliente HTTP y el de memoria.
- Los servicios del dominio generan ids con `globalThis.crypto.randomUUID()`, que solo existe en contextos seguros (HTTPS o `localhost`).
- `scripts/build-web.mjs` compila `web/src/main.ts` con esbuild en `dist/web/app.js` y copia `index.html` y `styles.css`. En modo `--watch` lo usa `npm run dev`. `index.html` ya usa rutas relativas.
- El servidor de Express sirve `dist/web` como estáticos en `/`.
- Colores actuales: acento `#2f6f4e` (cabecera) y fondo `#f6f4ef`.

## Goals / Non-Goals

**Goals:**
- Que los datos de la página vivan en el dispositivo, sobrevivan a recargas y no se corrompan con varias pestañas.
- Que la app se pueda instalar y abrir sin conexión, y que avise de las versiones nuevas en lugar de quedarse desactualizada.
- Que la misma compilación sirva en la raíz y en una subcarpeta de GitHub Pages.
- Que los servicios del dominio no cambien.

**Non-Goals:**
- Exportar e importar (`add-data-backup`).
- Publicar en GitHub Pages: el flujo de despliegue, la rama y la configuración del repo van en un cambio aparte.
- Sincronizar entre dispositivos, o entre la página y la API.
- Notificaciones, sincronización en segundo plano y atajos del manifiesto.

## Decisions

### 1. Un solo registro en IndexedDB con todos los datos
Base de datos `mis-libros`, almacén `data`, una única clave `library` con `{ formatVersion, books, sagas }`.

Para cientos de libros, leerlo y escribirlo entero es instantáneo, y así cada guardado es atómico: o se escribe todo o nada.

*Alternativa descartada:* un almacén por entidad, con índices. Exige transacciones entre almacenes y no aporta nada con este volumen.

### 2. Cada operación carga, aplica y guarda, bajo un cerrojo
`LocalLibraryClient` recibe un `LibraryStorage` (`load()` / `save(data)`). Para cada operación:

1. Pide el cerrojo `mis-libros` con Web Locks (`navigator.locks.request`).
2. Carga el registro.
3. Lo vuelca en un `InMemoryStore` nuevo.
4. Ejecuta la operación con un `MemoryLibraryClient` sobre ese almacén, reutilizando todas las reglas, validaciones y traducción de errores.
5. Si la operación modifica y tuvo éxito, guarda el almacén completo.
6. Resuelve.

```
 operacion --> lock --> load --> InMemoryStore --> MemoryLibraryClient.op
                                                      | ok y modifica
                                                      v
                                       save --> resolver   (fallo -> STORAGE_ERROR)
```

Esto refina lo acordado en la exploración («cargar todo al abrir»): cargar en cada operación cuesta muy poco y resuelve el caso de varias pestañas, o de la app instalada abierta a la vez que una pestaña. Con una copia cargada solo al abrir, la última pestaña en guardar borraría los cambios de las demás.

Si la operación o el guardado fallan, el almacén temporal se descarta. Los datos guardados quedan intactos sin necesidad de deshacer nada.

Además, cada cliente tiene su propia cola, así que sus operaciones van siempre de una en una dentro de la misma pestaña. Si el navegador no tiene Web Locks, solo falta la protección entre pestañas, lo que afecta a navegadores muy antiguos con varias pestañas abiertas a la vez.

`InMemoryStore` gana dos métodos: `toData()` y `static fromData(data)`. Conservan el orden de creación.

### 3. Errores de almacenamiento: `STORAGE_ERROR` con mensaje propio
Cualquier fallo al abrir, leer o escribir IndexedDB, incluidos la falta de espacio y el almacenamiento bloqueado, se traduce a `ClientError('STORAGE_ERROR', mensaje)`. Mensaje por defecto: «No se pudieron guardar o leer los datos en este dispositivo. Comprueba que hay espacio libre y vuelve a intentarlo.».

La página muestra el `message` de `STORAGE_ERROR` tal cual, en el mismo sitio que los demás errores. Al abrir, sustituye a las listas, con «Reintentar», igual que `NETWORK_ERROR` hoy.

### 4. Versión del formato y migraciones
`FORMAT_VERSION = 1`. `load()` aplica `migrations[v]` en cadena desde la versión guardada hasta la actual. Hoy la tabla está vacía; queda preparada para cambios futuros del modelo.

Comprobación mínima de forma: `books` y `sagas` deben ser arrays. Si no lo son: `STORAGE_ERROR` con «Los datos guardados están dañados.» y no se sobrescriben.

Una versión mayor que la actual da `STORAGE_ERROR` con «Estos datos son de una versión más nueva de la app. Actualízala para verlos.». Como toda operación empieza cargando, nunca se llega a guardar encima.

Sin datos guardados, se parte de listas vacías y no se escribe nada hasta la primera modificación.

### 5. Ids sin contexto seguro
Nuevo `src/domain/ids.ts` con `newId()`. Usa `crypto.randomUUID()` si existe. Si no, genera un UUID v4 con `crypto.getRandomValues()`, que sí existe por HTTP. Los tres servicios lo usan en lugar de `randomUUID` directamente.

Así la app funciona desde el móvil por `http://IP:3000`, aunque sin instalación ni uso sin conexión, que requieren contexto seguro.

### 6. Almacenamiento persistente
`main.ts` llama a `navigator.storage?.persist?.()` al arrancar y no hace nada con el resultado ni con los errores.

### 7. Manifiesto e iconos
`web/manifest.webmanifest`:
- `name` «Mis libros y sagas», `short_name` «Mis libros», `lang` `es`;
- `start_url` y `scope` `./`, `display` `standalone`;
- `theme_color` `#2f6f4e`, `background_color` `#f6f4ef`.

Iconos en `web/icons/`:
- `icon.svg`, un libro abierto claro sobre el verde del acento, dibujado a mano;
- `icon-192.png` y `icon-512.png` (`purpose: any`);
- `icon-maskable-512.png` (`purpose: maskable`), con el dibujo dentro de la zona segura del 80 %.

Los PNG se generan una vez con `scripts/make-icons.mjs`. Es Node puro, con `zlib` para codificar PNG, y dibuja las mismas formas geométricas que el SVG. Los PNG se guardan en el repo y la compilación no los regenera, así que no hace falta ninguna dependencia de imágenes.

`index.html` añade:
- `<link rel="manifest" href="manifest.webmanifest">`
- `<meta name="theme-color" content="#2f6f4e">`
- `<link rel="icon" href="icons/icon.svg">`
- `<link rel="apple-touch-icon" href="icons/icon-192.png">`

### 8. Service worker generado en la compilación
`web/src/sw.ts` se compila con esbuild en `dist/web/sw.js`. La compilación inyecta con `define` dos valores:
- `ASSETS`: la lista relativa de ficheros (`./`, `index.html`, `app.js`, `styles.css`, `manifest.webmanifest`, iconos);
- `VERSION`: un hash SHA-256 del contenido de esos ficheros.

Comportamiento:
- **Instalación:** guarda `ASSETS` en la caché `mis-libros-<VERSION>`. No llama a `skipWaiting`.
- **Activación:** borra las cachés `mis-libros-*` de otras versiones y toma el control de los clientes (`clients.claim`).
- **Peticiones:** solo atiende `GET` del mismo origen.
  - Las navegaciones dentro de su ámbito devuelven `index.html` de la caché, o de la red si no está.
  - Los ficheros de `ASSETS` se sirven de la caché.
  - Todo lo demás (API, `/docs`, `openapi.json`, `app.js.map`) va a la red sin tocarse.
- **Mensajes:** con `{ type: 'SKIP_WAITING' }` llama a `skipWaiting()`.

El hash depende solo del contenido, así que publicar sin cambios produce un `sw.js` idéntico y el navegador no ve versión nueva.

*Alternativa descartada:* Workbox o vite-plugin-pwa. Añaden dependencias y configuración para unas 60 líneas de código.

### 9. Registro y aviso de actualización
`web/src/pwa.ts`, fuera de `ui/`, registra `./sw.js` solo si `'serviceWorker' in navigator` y la compilación es de producción (`define` `PWA_ENABLED`).

Detecta una versión nueva así: `registration.waiting` al arrancar, o `updatefound` seguido de `installed` cuando ya hay un `controller`. Entonces llama a `app.notifyUpdate(apply)`.

`AppHandle` gana `notifyUpdate(apply: () => void)`. Pinta encima de las secciones una franja con `role="status"`, «Hay una versión nueva» y el botón «Actualizar». Al pulsarlo:
1. `apply()` envía `SKIP_WAITING` al worker en espera.
2. En `controllerchange` se recarga la página, una sola vez, y solo si antes ya había un `controller`. Así no recarga en la primera instalación.

Además se llama a `registration.update()` al volver a la pestaña (`visibilitychange`), para detectar versiones nuevas sin reabrir la app.

### 10. `npm run dev` y el service worker
En modo `--watch` no se registra el service worker. Además, la compilación escribe un `sw.js` de autodesactivación: al instalarse borra las cachés `mis-libros-*` y se da de baja (`registration.unregister()`).

Así, si antes se probó `npm start` en `localhost:3000` y quedó un worker instalado, `npm run dev` en el mismo origen no sirve ficheros viejos.

### 11. La página usa siempre el cliente local
`main.ts`: `new LocalLibraryClient(new IndexedDbStorage())`.

El cliente HTTP y la API se quedan sin cambios y con sus tests. La API, Swagger y la página tendrán datos separados, y se documenta en el README.

El test de aislamiento añade `local-client` e `indexeddb-storage` a las implementaciones que la interfaz no puede importar.

### 12. Tests
- `fake-indexeddb` como dependencia de desarrollo. Cada test usa un nombre de base de datos distinto.
- Contrato: `runClientContract('LocalLibraryClient', …)` sobre `IndexedDbStorage` con `fake-indexeddb`.
- Persistencia: dos clientes sobre la misma base de datos ven los mismos datos, lo que simula recargar y abrir otra pestaña.
- Errores y versiones: con un `LibraryStorage` que falla al guardar (`STORAGE_ERROR`, sin cambios), versión futura, datos dañados y migración desde una versión ficticia anterior en un test unitario de `migrate`.
- Página (happy-dom): aviso de actualización y `STORAGE_ERROR` al abrir y al guardar.
- Compilación: `sw.js` contiene la lista y la versión; la versión no cambia si se compila dos veces sin cambios; ninguna referencia es absoluta. Se sirve `dist/web` bajo `/repo/` con Express y todos los recursos responden 200.
- Navegador real (Edge sin interfaz, manual):
  - instalación y registro con ámbito `/repo/`;
  - recargar sin red;
  - publicar un cambio y ver el aviso y la actualización.

## Risks / Trade-offs

- **[Sin copia de seguridad hasta `add-data-backup`]** → Borrar los datos del navegador lo pierde todo. El README lo avisa, y el plan es no usar datos reales hasta terminar el segundo cambio.
- **[Safari/iOS puede borrar los datos de webs no usadas en 7 días]** → Instalada en la pantalla de inicio no se aplica, y además se pide almacenamiento persistente. Se documenta.
- **[Versión antigua de la app con datos nuevos]** → Se niega a usarlos y pide actualizar; nunca sobrescribe.
- **[Fallo a mitad de la actualización]** → El worker nuevo no toma el control hasta tener toda la caché; si falla, sigue la versión anterior.
- **[Cargar en cada operación con miles de libros]** → Sobra para cientos. Si un día pesara, se podría guardar en memoria la última versión leída y comprobar solo un contador.
- **[Confusión entre los datos de la página y los de la API]** → Se documenta. El servidor sigue siendo útil para desarrollo y para Swagger.

## Migration Plan

No hay datos que migrar: hoy los datos de la página están en la memoria del servidor y se pierden al reiniciar. Volver atrás es devolver `HttpLibraryClient` en `main.ts`. El service worker de autodesactivación (decisión 10) sirve también para retirar la PWA si hiciera falta.

## Open Questions

Ninguna. La configuración concreta de GitHub Pages (nombre del repo, rama o Actions) se decide en el cambio de publicación.
