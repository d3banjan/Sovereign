export type EmotionState = 'neutral' | 'exhausted' | 'anxious' | 'hyperfocused';

export interface SpatialNode {
  id: string;
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  opacity: number;
  createdAt: number;
  emotionAtCreation: EmotionState;
  brainDumpId?: string;
}

export interface NodeConnection {
  id: string;
  fromId: string;
  toId: string;
  strength: number;
  isPastLink?: boolean;
}

export interface BrainDumpEntry {
  id: string;
  rawText: string;
  timestamp: number;
  emotion: EmotionState;
  nodeIds: string[];
}

export interface CanvasViewport {
  offsetX: number;
  offsetY: number;
  zoom: number;
}

export interface EmotionMatrixEntry {
  cct: number;
  bg: { h: number; s: number; b: number };
  text: { h: number; s: number; b: number };
  accent: { h: number; s: number; b: number };
  contrast: number;
  transitionDuration: number;
  easing: string;
  breatheSpeed: number;
  grainOpacity: number;
  luminanceShift: number;
  glowRadius: number;
  glowIntensity: number;
  glowColor: { h: number; s: number; b: number };
}

export type EmotionMatrix = Record<EmotionState, EmotionMatrixEntry>;

export interface EmbeddingRecord {
  id: string;
  brainDumpId: string;
  text: string;
  embedding: number[];
  createdAt: number;
}

export interface UndoCommand {
  execute(): void;
  undo(): void;
  description: string;
}
