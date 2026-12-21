import express, { type Express } from 'express';
import swaggerUi from 'swagger-ui-express';
import { BookService } from './domain/book-service.js';
import { SagaService } from './domain/saga-service.js';
import { booksRouter } from './http/books-router.js';
import { errorHandler, notFoundHandler } from './http/error-handler.js';
import { buildOpenApiDocument } from './http/openapi.js';
import { sagasRouter } from './http/sagas-router.js';
import { InMemoryStore } from './store/in-memory-store.js';

export function createApp(store: InMemoryStore = new InMemoryStore()): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json());

  app.use('/books', booksRouter(new BookService(store)));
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

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
