import 'fake-indexeddb/auto';
import { IndexedDbStorage } from '../../src/client/indexeddb-storage.js';
import { LocalLibraryClient } from '../../src/client/local-client.js';
import { runClientContract } from './contract.js';

let n = 0;
runClientContract('LocalLibraryClient', () => new LocalLibraryClient(new IndexedDbStorage(`contrato-${++n}`)));
