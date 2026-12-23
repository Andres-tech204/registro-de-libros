# Proposal

## Why

La app es instalable y funciona sin conexión, pero el navegador solo la instala si se abre por HTTPS, y hoy solo se sirve desde `npm run dev` en el PC. GitHub Pages quedó descartado porque la cuenta de GitHub no puede ejecutar GitHub Actions por ahora. Render publica sitios estáticos gratis con HTTPS y compila en sus propios servidores a partir del repositorio, sin depender de Actions.

## What Changes

- Nuevo `render.yaml` (Blueprint de Render) en la raíz del repositorio con un único sitio estático, `registro-de-libros`, que en cada push a `main`:
  1. instala las dependencias exactas con la versión de Node del proyecto;
  2. pasa typecheck, lint y tests;
  3. compila la página;
  4. publica solo `dist/web/`.
  Si cualquier paso falla, Render no publica y sigue en línea la versión anterior.
- Sin vistas previas por pull request; solo se publica `main`.
- Cabeceras para que el service worker y `index.html` no se queden en caché antigua, de modo que el aviso «Hay una versión nueva» llegue tras cada publicación.
- README: cómo crear la cuenta de Render, conectar el repositorio, crear el Blueprint, ver si una publicación fue bien, relanzarla a mano, la dirección final y cómo instalar la app desde ella.

Fuera de alcance:
- Dominio propio.
- Publicar la API o Swagger: solo la página.
- Vistas previas por pull request.
- Cambios en la app: la compilación ya usa rutas relativas y funciona en la raíz de un dominio.

## Capabilities

### New Capabilities
- `web-publishing`: cómo y cuándo se publica la página en la web (rama, comprobaciones previas, qué se publica, comportamiento ante fallos y llegada de versiones nuevas a la app instalada).

### Modified Capabilities
<!-- Ninguna: installable-app ya exige rutas relativas y aviso de versión nueva; este cambio los usa sin modificar sus requisitos. -->

## Impact

- Nuevo `render.yaml` en la raíz.
- README: sección de publicación y dirección de la app.
- Configuración manual en Render, una sola vez (cuenta, acceso al repositorio y Blueprint).
- Sin cambios en el código de la app ni dependencias nuevas.
