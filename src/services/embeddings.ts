import type { EmbeddingRecord } from '../types';

let pipeline: any = null;

export async function initEmbeddingModel(): Promise<void> {
  if (pipeline) return;
  const { pipeline: createPipeline } = await import('@huggingface/transformers');
  pipeline = await createPipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', {
    dtype: 'fp32',
  });
}

export async function generateEmbedding(text: string): Promise<number[]> {
  await initEmbeddingModel();
  const output = await pipeline(text, { pooling: 'mean', normalize: true });
  return Array.from(output.data as Float32Array);
}

export function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0, magA = 0, magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  return denom === 0 ? 0 : dot / denom;
}

export function findSimilar(
  query: number[],
  records: EmbeddingRecord[],
  topK: number
): EmbeddingRecord[] {
  return records
    .map((r) => ({ record: r, score: cosineSimilarity(query, r.embedding) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, topK)
    .map((r) => r.record);
}
