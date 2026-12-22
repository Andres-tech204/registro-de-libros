import { MemoryLibraryClient } from '../../src/client/memory-client.js';
import { runClientContract } from './contract.js';

runClientContract('MemoryLibraryClient', () => new MemoryLibraryClient());
