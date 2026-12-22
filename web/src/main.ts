import { HttpLibraryClient } from '../../src/client/http-client.js';
import { mountApp } from './ui/app.js';

const root = document.getElementById('app');
if (root) {
  // Único punto que decide de dónde salen los datos. Para la PWA basta con
  // sustituir HttpLibraryClient por un cliente con almacenamiento local.
  void mountApp(root, { client: new HttpLibraryClient(), confirm: (message) => window.confirm(message) });
}
