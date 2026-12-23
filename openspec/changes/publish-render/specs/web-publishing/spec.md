# Spec Delta

## Purpose

Define cómo se publica la página en la web por HTTPS para poder abrirla e instalarla desde cualquier dispositivo: qué rama se publica, qué comprobaciones deben pasar antes, qué se publica y qué ocurre cuando algo falla.

## ADDED Requirements

### Requirement: Publicar la rama principal
Cada push a la rama `main` SHALL comprobar el proyecto (typecheck, lint y tests), compilar la página y publicarla por HTTPS en una dirección fija de Render, `https://registro-de-libros.onrender.com` o la más parecida que esté libre. Las comprobaciones SHALL usar la versión de Node del proyecto y las dependencias exactas del fichero de bloqueo. Se SHALL poder relanzar la publicación de `main` a mano.

#### Scenario: Push con todo correcto
- **WHEN** se hace push a `main` y pasan typecheck, lint y tests
- **THEN** la página compilada se publica y al abrir la dirección se ve la versión nueva

#### Scenario: Relanzar a mano
- **WHEN** se lanza a mano una publicación de `main` desde Render
- **THEN** se repiten las comprobaciones y, si pasan, se vuelve a publicar

#### Scenario: Push a otra rama o pull request
- **WHEN** se hace push a otra rama o se abre un pull request
- **THEN** no se publica nada y la dirección sigue sirviendo la versión de `main`

### Requirement: No publicar si algo falla
Si falla la instalación, cualquier comprobación o la compilación, la publicación SHALL cancelarse y SHALL seguir en línea la última versión publicada. El fallo y su salida SHALL poder consultarse en Render.

#### Scenario: Tests en rojo
- **WHEN** se hace push a `main` con un test que falla
- **THEN** no se publica nada, la dirección sigue sirviendo la versión anterior y Render muestra la publicación como fallida con la salida del test

### Requirement: Qué se publica
Solo SHALL publicarse la compilación de la página (`index.html`, `app.js`, estilos, manifiesto, iconos y service worker de producción). No SHALL publicarse el código fuente, los tests, la API ni Swagger.

#### Scenario: Contenido publicado
- **WHEN** se abre la dirección publicada
- **THEN** responde la página con su service worker de producción y su manifiesto, y rutas como `/docs`, `/books`, `/package.json` o `/app.js.map` no existen

### Requirement: Versiones nuevas en la app instalada
Tras cada publicación, la app instalada SHALL poder detectar la versión nueva sin esperar a que caduque ninguna caché: el service worker e `index.html` SHALL servirse indicando al navegador que los revalide.

#### Scenario: App instalada tras publicar
- **WHEN** se publica una versión nueva y se vuelve a la app instalada en el teléfono
- **THEN** aparece el aviso «Hay una versión nueva» y al pulsar «Actualizar» se carga la versión nueva sin perder los datos

#### Scenario: Cabeceras de caché
- **WHEN** se pide `sw.js` o `index.html` a la dirección publicada
- **THEN** la respuesta lleva `Cache-Control: no-cache`
