# Design

## Context

- `npm run build` compila la API a `dist/` y la página a `dist/web/` con rutas relativas y un service worker de producción (`installable-app`). `npm test` también compila la página en su preparación global (`test/global-setup.ts`).
- Node se fija en `.nvmrc` (22.22.0); `package-lock.json` está en el repositorio.
- El repositorio no tiene `.github/`. Hasta ahora todo se ha ejecutado solo en Windows; GitHub Actions usa Linux. `.gitattributes` fija los finales de línea en LF.
- El repositorio es `Andres-tech204/registro-de-libros`, rama `main`.

## Goals / Non-Goals

**Goals:**
- Un solo fichero de flujo, fácil de leer, que compruebe y publique.
- Que la publicación no pueda saltarse las comprobaciones.
- Que el primer uso necesite un único paso manual en GitHub.

**Non-Goals:**
- Vistas previas por pull request, dominio propio o publicar la API (ver proposal.md).
- Acelerar el flujo con cachés más allá de la de npm.

## Decisions

### 1. Publicar con las acciones oficiales de Pages, sin rama `gh-pages`
Flujo `.github/workflows/pages.yml` con dos trabajos:

```
push a main / pull request / a mano
            |
            v
   +-----------------+   falla   +------------------------+
   |     check       | --------> | fin (no se publica;    |
   | npm ci          |           |  sigue la versión      |
   | typecheck, lint |           |  anterior)             |
   | test, build     |           +------------------------+
   | sube dist/web   |
   +--------+--------+
            | pasa, y es push a main o lanzado a mano
            v
   +-----------------+
   |     deploy      |  actions/deploy-pages
   +-----------------+
```

- `check`: `actions/checkout`, `actions/setup-node` con `node-version-file: .nvmrc` y caché de npm, `npm ci`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` y, al final, `actions/upload-pages-artifact` con `path: dist/web`.
- `deploy`: `needs: check`, solo si el evento es `push` a `main` o `workflow_dispatch`; `actions/deploy-pages` en el entorno `github-pages`.
- Permisos mínimos: `contents: read` en general; `pages: write` e `id-token: write` solo en `deploy`.

*Alternativa descartada:* publicar en una rama `gh-pages` (con `peaceiris/actions-gh-pages` o a mano). Llena el historial de commits de compilados y depende de una acción de terceros; las acciones oficiales publican un artefacto y no tocan el repositorio.

### 2. Pull requests: comprobar, no publicar
Recomendación pedida en la propuesta. El mismo trabajo `check` se ejecuta en `pull_request` hacia `main`, y `deploy` no. Coste casi nulo (minutos gratis en repositorios públicos) y avisa de un cambio roto antes de unirlo. Publicar desde un pull request sustituiría la app que usas por una versión sin revisar, así que se descarta.

### 3. `workflow_dispatch` para relanzar
Permite volver a publicar `main` desde la pestaña *Actions* sin hacer un commit vacío, útil si GitHub falló al publicar. Se limita a `main`: si se lanza desde otra rama, `deploy` no se ejecuta.

### 4. Concurrencia
`concurrency: { group: pages, cancel-in-progress: false }` en `deploy`, como recomienda GitHub: nunca se cortan dos publicaciones a medias, y si se acumulan varias pendientes solo se ejecuta la más reciente. Los `check` de pull requests van en su propio grupo por rama con `cancel-in-progress: true`, para no gastar minutos en versiones ya superadas.

### 5. Activación manual de Pages
Activar Pages (*Settings → Pages → Build and deployment → Source: GitHub Actions*) se hace una vez a mano en GitHub. `actions/configure-pages` podría activarlo solo, pero necesita un token con permisos de administración; no merece la pena guardar un secreto así por un paso único. Si Pages no está activado, `deploy` falla con un mensaje claro y el README explica qué hacer.

### 6. La URL no se configura en el código
La compilación ya usa rutas relativas, así que no hay que indicar `/registro-de-libros/` en ningún sitio. La dirección solo aparece en el README.

## Risks / Trade-offs

- **[Los tests nunca se han ejecutado en Linux]** → Diferencias de mayúsculas en rutas, separadores o finales de línea podrían fallar en Actions. Mitigación: la primera ejecución es la verificación; si falla, se corrige antes de dar el cambio por terminado (tarea propia).
- **[Repositorio privado]** → Pages en repositorios privados necesita un plan de pago. El README lo indica; el repositorio debe ser público.
- **[Los datos son por dirección]** → La app publicada empieza vacía: lo creado en `localhost:3000` no aparece. Mitigación: el README explica cómo pasar los datos con «Exportar copia» e «Importar copia».
- **[Versiones de las acciones]** → Se fijan por versión mayor, la más reciente al implementar (`checkout@v7`, `setup-node@v7`, `upload-pages-artifact@v5`, `deploy-pages@v5`). Una versión nueva incompatible podría romper el flujo en el futuro; se acepta para un proyecto personal.

## Cambios durante la implementación

- **Sin mapas de código en producción:** la compilación generaba `app.js.map`, que incluye todo el código fuente, y se habría publicado. Ahora solo se genera en `npm run dev` (`--watch`), y un test comprueba que la compilación de producción contiene solo los ficheros de la página.

## Migration Plan

1. Unir el cambio a `main` y hacer push.
2. Activar Pages en *Settings → Pages* con la fuente *GitHub Actions* (si el primer flujo falla en `deploy` por no estar activado, relanzarlo a mano tras activarlo).
3. Abrir `https://andres-tech204.github.io/registro-de-libros/` e instalar la app.

Para deshacerlo: desactivar Pages en la configuración o borrar el fichero del flujo.
