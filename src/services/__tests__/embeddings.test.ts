import { describe, it, expect } from 'vitest';
import { cosineSimilarity, findSimilar } from '~/services/embeddings';
import type { EmbeddingRecord } from '~/types';

describe('embeddings', () => {
  describe('cosineSimilarity', () => {
    it('returns 1 for identical vectors', () => {
      const v = [1, 0, 0];
      expect(cosineSimilarity(v, v)).toBeCloseTo(1);
    });

    it('returns 0 for orthogonal vectors', () => {
      expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0);
    });

    it('returns -1 for opposite vectors', () => {
      expect(cosineSimilarity([1, 0], [-1, 0])).toBeCloseTo(-1);
    });

    it('returns 0 for zero vectors', () => {
      expect(cosineSimilarity([0, 0], [0, 0])).toBe(0);
    });
  });

  describe('findSimilar', () => {
    const records: EmbeddingRecord[] = [
      { id: '1', brainDumpId: 'bd1', text: 'close', embedding: [0.9, 0.1], createdAt: 1 },
      { id: '2', brainDumpId: 'bd2', text: 'far', embedding: [0, 1], createdAt: 2 },
      { id: '3', brainDumpId: 'bd3', text: 'medium', embedding: [0.5, 0.5], createdAt: 3 },
    ];

    it('returns topK most similar records', () => {
      const result = findSimilar([1, 0], records, 2);
      expect(result).toHaveLength(2);
      expect(result[0].text).toBe('close');
    });

    it('returns all if topK > records length', () => {
      const result = findSimilar([1, 0], records, 10);
      expect(result).toHaveLength(3);
    });

    it('returns empty for empty records', () => {
      expect(findSimilar([1, 0], [], 5)).toEqual([]);
    });
  });
});
