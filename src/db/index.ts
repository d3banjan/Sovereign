import { loadState } from '../stores/canvas-store';
import { setEmotionImmediate } from '../stores/emotion-store';
import { NodeRepository, ConnectionRepository, ViewportRepository } from './repositories';
import { initAutoSave } from './auto-save';
import type { EmotionState } from '../types';

export async function initDatabase(): Promise<{ lastUpdated: number }> {
  const [nodes, connections, viewportData] = await Promise.all([
    NodeRepository.getAll(),
    ConnectionRepository.getAll(),
    ViewportRepository.get(),
  ]);

  console.log(`[sanctuary] restored ${nodes.length} nodes, ${connections.length} connections`);

  // Restore opacity for loaded nodes
  const restoredNodes = nodes.map((n) => ({ ...n, opacity: 1 }));

  loadState(
    restoredNodes,
    connections,
    { offsetX: viewportData.offsetX, offsetY: viewportData.offsetY, zoom: viewportData.zoom }
  );

  initAutoSave();

  return { lastUpdated: viewportData.updatedAt };
}

export { BrainDumpRepository, NodeRepository, ConnectionRepository, ViewportRepository, EmbeddingRepository } from './repositories';
