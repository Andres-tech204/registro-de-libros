# Design

## Context

- `npm run build` compila la API a `dist/` y la página a `dist/web/` con rutas relativas, service worker de producción y sin mapas de código. `npm test` también compila la página antes de los tests.
- Node se fija en `.nvmrc` (22.22.0) y `package.json` pide `>=22.12.0`; `package-lock.json` está en el repositorio.
- Hasta ahora todo se ha ejecutado solo en Windows; Render compila en Linux.
- El repositorio es público (`Andres-tech204/registro-de-libros`, rama `main`). La cuenta de GitHub no puede usar Actions, pero sí dar acceso de lectura a aplicaciones como Render.

## Goals / Non-Goals

**Goals:**
- Toda la configuración de Render en el repositorio (`render.yaml`), para que crear el sitio sea elegir el repositorio y aceptar.
- Que publicar no pueda saltarse las comprobaciones.

**Non-Goals:**
- Dominio propio, publicar la API, vistas previas por pull request (ver proposal.md).
- Comprobar pull requests sin publicar: sin GitHub Actions no hay dónde hacerlo gratis; queda anotado en la deuda técnica.

## Decisions

### 1. Blueprint con un sitio estático
`render.yaml` en la raíz con un único servicio de tipo sitio estático:

```yaml
services:
  - type: web
    runtime: static
    name: registro-de-libros
    branch: main
    buildCommand: npm ci --include=dev && npm run typecheck && npm run lint && npm test && npm run build
    staticPublishPath: ./dist/web
    pullRequestPreviewsEnabled: false
    headers: [...]
    envVars:
      - key: NODE_VERSION
        value: 22.22.0
```

Los nombres exactos de los campos (`runtime: static`, auto-despliegue, vistas previas, cabeceras) se comprueban contra la referencia actual de Blueprints de Render al implementar, porque Render los ha ido renombrando.

*Alternativa descartada:* crear el sitio a mano en el panel de Render. Funciona igual, pero la configuración no quedaría en el repositorio ni se revisaría con el resto del código.

### 2. Las comprobaciones van dentro del comando de compilación
Render solo publica si el comando de compilación termina bien. Encadenar con `&&` typecheck, lint, tests y compilación hace que cualquier fallo cancele la publicación y deje la versión anterior en línea, que es justo el requisito. La compilación va al final: los tests también compilan la página, pero así `dist/web` queda con la compilación definitiva.

### 3. `npm ci --include=dev` y versión de Node explícita
Las herramientas de comprobación y compilación (TypeScript, Biome, Vitest, esbuild) son dependencias de desarrollo. `--include=dev` las instala aunque el entorno tuviera `NODE_ENV=production`. `NODE_VERSION` fija la misma versión que `.nvmrc`, para no depender de cómo detecta Render la versión.

### 4. Cabeceras `no-cache` para `sw.js` e `index.html`
Render sirve los sitios estáticos desde una CDN. Con `Cache-Control: no-cache` el navegador revalida esos dos ficheros en cada visita, así que detecta enseguida un `sw.js` nuevo y muestra «Hay una versión nueva». El resto (`app.js`, estilos, iconos) lo gestiona el propio service worker por versión, así que puede usar la caché por defecto.

### 5. Solo `main`, sin vistas previas
Auto-despliegue en cada commit a `main` y vistas previas de pull request desactivadas. Otra rama nunca publica.

### 6. Nombre y dirección
El sitio se llama `registro-de-libros`. Si el subdominio está ocupado, Render añade un sufijo (por ejemplo `registro-de-libros-ab12.onrender.com`). La dirección real se anota en el README tras la primera publicación; la app no la necesita porque usa rutas relativas.

## Risks / Trade-offs

- **[Los tests nunca se han ejecutado en Linux]** → Podrían fallar por diferencias de rutas o mayúsculas. Mitigación: la primera publicación es la verificación; si falla, se corrige antes de cerrar el cambio.
- **[Minutos de compilación del plan gratuito]** → Cada publicación instala y pasa ~560 tests, unos pocos minutos. Para un proyecto personal sobra con la cuota gratuita; si se agotara, Render dejaría de publicar hasta el mes siguiente y la versión en línea seguiría funcionando.
- **[GitHub bloqueado impide conectar Render]** → Si GitHub no permite autorizar la aplicación de Render, se puede crear el sitio desde la URL pública del repositorio. Inconveniente: sin conexión con GitHub no hay auto-despliegue y habría que publicar a mano desde Render.
- **[Sin comprobación de pull requests]** → Se pierde el aviso previo que daba GitHub Actions. Se acepta: se trabaja directamente sobre `main` y un fallo nunca llega a publicarse.
- **[Los datos son por dirección]** → La app publicada empieza vacía. El README explica cómo pasar los datos con «Exportar copia» e «Importar copia».

## Migration Plan

1. Unir el cambio a `main` y hacer push.
2. En Render: crear la cuenta, autorizar el repositorio y crear el Blueprint desde `render.yaml`.
3. Esperar la primera publicación, anotar la dirección en el README y comprobarla desde el navegador y el teléfono.

Para deshacerlo: suspender o borrar el sitio en Render y quitar `render.yaml`.
