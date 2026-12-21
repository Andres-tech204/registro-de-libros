import { createApp } from './app.js';
import { InMemoryStore } from './store/in-memory-store.js';

const port = Number(process.env.PORT ?? 3000);

createApp(new InMemoryStore()).listen(port, () => {
  console.log(`API de libros y sagas escuchando en http://localhost:${port}`);
});
