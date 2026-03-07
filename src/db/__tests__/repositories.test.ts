import { describe, it, expect, beforeEach } from 'vitest';

// Set up a minimal localStorage mock before importing modules
const store: Record<string, string> = {};
Object.defineProperty(globalThis, 'localStorage', {
  value: {
    getItem: (key: string) => store[key] ?? null,
    setItem: (key: string, value: string) => { store[key] = value; },
    removeItem: (key: string) => { delete store[key]; },
    clear: () => { for (const key in store) delete store[key]; },
  },
  writable: true,
});

import { EmbeddingRepository } from '~/db/repositories';
import type { EmbeddingRecord } from '~/types';

describe('EmbeddingRepository', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('saves and retrieves an embedding record', async () => {
    const record: EmbeddingRecord = {
      id: 'emb-1',
      brainDumpId: 'bd-1',
      text: 'test thought',
      embedding: [0.1, 0.2, 0.3],
      createdAt: 1000,
    };

    await EmbeddingRepository.save(record);
    const results = await EmbeddingRepository.getAll();

    expect(results).toHaveLength(1);
    expect(results[0].id).toBe('emb-1');
    expect(results[0].brainDumpId).toBe('bd-1');
    expect(results[0].text).toBe('test thought');
    expect(results[0].embedding).toEqual([0.1, 0.2, 0.3]);
    expect(results[0].createdAt).toBe(1000);
  });

  it('saves multiple records', async () => {
    await EmbeddingRepository.save({
      id: 'emb-1',
      brainDumpId: 'bd-1',
      text: 'first',
      embedding: [1, 0],
      createdAt: 1000,
    });
    await EmbeddingRepository.save({
      id: 'emb-2',
      brainDumpId: 'bd-2',
      text: 'second',
      embedding: [0, 1],
      createdAt: 2000,
    });

    const results = await EmbeddingRepository.getAll();
    expect(results).toHaveLength(2);
  });

  it('returns empty array when no records exist', async () => {
    const results = await EmbeddingRepository.getAll();
    expect(results).toEqual([]);
  });
});
