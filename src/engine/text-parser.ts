import type { SpatialNode, EmotionState } from '../types';

export function parseTextToNodes(
  rawText: string,
  centerX: number,
  centerY: number,
  emotion: EmotionState,
  brainDumpId: string
): SpatialNode[] {
  const fragments = rawText
    .split(/(?<=[.!?\n])\s+/)
    .map((f) => f.trim())
    .filter((f) => f.length > 0);

  if (fragments.length === 0) return [];

  // If the entire text is one fragment, treat it as a single node
  const nodes: SpatialNode[] = fragments.map((text, i) => {
    const angle = (i / Math.max(fragments.length, 1)) * Math.PI * 2 - Math.PI / 2;
    const radius = fragments.length === 1 ? 0 : 140 + Math.random() * 60;

    const width = Math.min(300, Math.max(160, text.length * 6.5));
    const height = Math.max(60, Math.ceil(text.length / 40) * 24 + 36);

    return {
      id: crypto.randomUUID(),
      text,
      x: centerX + Math.cos(angle) * radius + (Math.random() - 0.5) * 20,
      y: centerY + Math.sin(angle) * radius + (Math.random() - 0.5) * 20,
      width,
      height,
      opacity: 0, // will animate in
      createdAt: Date.now(),
      emotionAtCreation: emotion,
      brainDumpId,
    };
  });

  return nodes;
}
