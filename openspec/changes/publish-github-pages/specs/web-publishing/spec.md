# Spec Delta

## Purpose

Define cómo se publica la página en la web (GitHub Pages) para poder abrirla e instalarla desde cualquier dispositivo: qué rama se publica, qué comprobaciones deben pasar antes y qué ocurre cuando fallan o cuando llega un pull request.

## ADDED Requirements

### Requirement: Publicar la rama principal
Cada push a la rama `main` SHALL comprobar el proyecto (typecheck, lint y tests), compilar la página y publicarla en GitHub Pages, en `https://andres-tech204.github.io/registro-de-libros/`. Las comprobaciones SHALL usar la versión de Node del proyecto y las dependencias exactas del fichero de bloqueo. Se SHALL poder relanzar la publicación de `main` a mano.

#### Scenario: Push con todo correcto
- **WHEN** se hace push a `main` y pasan typecheck, lint y tests
- **THEN** la página compilada se publica y al abrir la dirección se ve la versión nueva

#### Scenario: Relanzar a mano
- **WHEN** se lanza la publicación a mano desde GitHub sobre `main`
- **THEN** se repiten las comprobaciones y, si pasan, se vuelve a publicar `main`

#### Scenario: App instalada al publicar
- **WHEN** se publica una versión nueva y el teléfono tiene la app instalada
- **THEN** la app muestra el aviso «Hay una versión nueva» y conserva sus datos al actualizar

### Requirement: No publicar si algo falla
Si falla cualquier comprobación o la compilación, la publicación SHALL cancelarse y SHALL seguir en línea la última versión publicada. El fallo SHALL verse en GitHub junto al commit.

#### Scenario: Tests en rojo
- **WHEN** se hace push a `main` con un test que falla
- **THEN** no se publica nada, la dirección sigue sirviendo la versión anterior y el commit aparece marcado como fallido

### Requirement: Comprobar los pull requests sin publicar
Cada pull request hacia `main` SHALL pasar las mismas comprobaciones y la compilación, pero no SHALL publicar nada. Ninguna otra rama SHALL publicar.

#### Scenario: Pull request
- **WHEN** se abre o actualiza un pull request hacia `main`
- **THEN** se ejecutan typecheck, lint, tests y compilación, su resultado se ve en el pull request y la página publicada no cambia

#### Scenario: Push a otra rama
- **WHEN** se hace push a una rama distinta de `main`
- **THEN** no se publica nada

### Requirement: Qué se publica
Solo SHALL publicarse la compilación de la página (`index.html`, `app.js`, estilos, manifiesto, iconos y service worker de producción). No SHALL publicarse el código fuente, los tests, la API ni Swagger. Si se publican dos versiones seguidas, SHALL quedar en línea la más reciente.

#### Scenario: Contenido publicado
- **WHEN** se abre la dirección publicada
- **THEN** responde la página con su service worker de producción, y rutas como `/registro-de-libros/docs` o `/registro-de-libros/books` no existen

#### Scenario: Dos pushes seguidos
- **WHEN** se hacen dos pushes a `main` casi a la vez
- **THEN** al terminar queda publicada la versión del último push
