import { fileURLToPath } from 'node:url';
import express, { type Express } from 'express';
import swaggerUi from 'swagger-ui-express';
import { BookService } from './domain/book-service.js';
import { ReadingService } from './domain/reading-service.js';
import { SagaService } from './domain/saga-service.js';
import { booksRouter } from './http/books-router.js';
import { errorHandler, notFoundHandler } from './http/error-handler.js';
import { buildOpenApiDocument } from './http/openapi.js';
import { sagasRouter } from './http/sagas-router.js';
import { InMemoryStore } from './store/in-memory-store.js';

/** Página web compilada: <repo>/dist/web, tanto desde src/ (tsx) como desde dist/. */
const DEFAULT_WEB_ROOT = fileURLToPath(new URL('../dist/web/', import.meta.url));

export interface AppOptions {
  /** Carpeta con la página web compilada. */
  webRoot?: string;
}

export function createApp(store: InMemoryStore = new InMemoryStore(), options: AppOptions = {}): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json());

  app.use('/books', booksRouter(new BookService(store), new ReadingService(store)));
  app.use('/sagas', sagasRouter(new SagaService(store)));

  const openApiDocument = buildOpenApiDocument();
  app.get('/openapi.json', (_req, res) => {
    res.json(openApiDocument);
  });
  app.use(
    '/docs',
    swaggerUi.serve,
    swaggerUi.setup(undefined, {
      customSiteTitle: 'API de libros y sagas',
      swaggerOptions: { url: '/openapi.json' },
    }),
  );

  // Página web en "/" (después de la API y de /docs para no taparlas).
  app.use(express.static(options.webRoot ?? DEFAULT_WEB_ROOT));
  app.get('/', (_req, res) => {
    res.status(404).json({
      error: { code: 'NOT_FOUND', message: 'La página web no está compilada: ejecuta "npm run build".' },
    });
  });

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
