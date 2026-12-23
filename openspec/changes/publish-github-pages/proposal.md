# Proposal

## Why

La app ya es instalable y funciona sin conexión, pero solo se sirve desde `npm run dev` en el PC, por HTTP. El navegador solo instala una PWA servida por HTTPS, así que para tenerla en el teléfono hace falta publicarla. El repositorio ya está en GitHub (`Andres-tech204/registro-de-libros`) y la compilación usa rutas relativas preparadas para una subcarpeta, así que GitHub Pages es la opción más directa y gratuita.

## What Changes

- Nuevo flujo de GitHub Actions que, en cada push a `main`:
  1. instala las dependencias con la versión de Node del proyecto;
  2. pasa typecheck, lint y tests;
  3. compila la página;
  4. publica `dist/web/` en GitHub Pages, en `https://andres-tech204.github.io/registro-de-libros/`.
  Si falla cualquiera de los pasos anteriores a publicar, no se publica y sigue en línea la versión anterior.
- **Pull requests (recomendación aceptada como decisión por defecto):** en cada pull request hacia `main` se ejecutan las mismas comprobaciones, pero **no se publica**. Así se sabe si un cambio rompe algo antes de unirlo, sin tocar la app que usas.
- También se puede volver a publicar a mano desde la pestaña *Actions* (por ejemplo, si una publicación falló por un problema de GitHub).
- Solo se publica una versión a la vez: si llegan dos pushes seguidos, la publicación más nueva sustituye a la anterior en lugar de pisarse.
- README: cómo activar Pages en la configuración del repositorio (una sola vez), dónde ver si la publicación fue bien, la dirección de la app y cómo instalarla en Android e iPhone. Incluye que los datos de la versión publicada son distintos de los de `localhost` y cómo pasarlos con «Exportar copia» / «Importar copia».

Fuera de alcance:
- Dominio propio.
- Publicar la API o Swagger: solo se publica la página (`dist/web/`).
- Entornos de prueba o vistas previas por pull request.
- Cambios en la app: la compilación ya funciona en una subcarpeta.

## Capabilities

### New Capabilities
- `web-publishing`: cómo y cuándo se publica la página en la web (rama, comprobaciones previas, qué se publica y qué no, comportamiento ante fallos y en pull requests).

### Modified Capabilities
<!-- Ninguna: installable-app ya exige que la compilación funcione en una subcarpeta; este cambio la usa sin modificar sus requisitos. -->

## Impact

- Nuevo `.github/workflows/` con el flujo de comprobación y publicación.
- README (sección de publicación e instalación) y `docs/deuda-tecnica.md` si aparece algo pendiente.
- Configuración manual en GitHub, una sola vez: *Settings → Pages → Source: GitHub Actions*. El repositorio debe ser público para usar Pages gratis.
- Sin cambios en el código de la app ni dependencias nuevas de npm.
