import { MemoryRepository } from '../../src/db/memoryRepository.js';
import { repositoryContract } from '../repositoryContract.js';

repositoryContract('memoria', async () => new MemoryRepository());
