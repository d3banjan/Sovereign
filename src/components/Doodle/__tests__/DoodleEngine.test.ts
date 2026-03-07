import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DoodleEngine } from '~/components/Doodle/DoodleEngine';

function createMockCanvas(): HTMLCanvasElement {
  const ctx = {
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    stroke: vi.fn(),
    clearRect: vi.fn(),
    scale: vi.fn(),
    setLineDash: vi.fn(),
    set globalAlpha(_v: number) {},
    set strokeStyle(_v: string) {},
    set lineWidth(_v: number) {},
    set lineCap(_v: string) {},
    set lineJoin(_v: string) {},
  };

  const canvas = {
    getContext: vi.fn().mockReturnValue(ctx),
    getBoundingClientRect: vi.fn().mockReturnValue({ width: 800, height: 600 }),
    width: 800,
    height: 600,
    style: {},
  } as unknown as HTMLCanvasElement;

  return canvas;
}

describe('DoodleEngine', () => {
  let engine: DoodleEngine;
  let canvas: HTMLCanvasElement;

  beforeEach(() => {
    canvas = createMockCanvas();
    engine = new DoodleEngine(canvas);
  });

  it('creates an engine instance', () => {
    expect(engine).toBeDefined();
  });

  it('onKeystroke adds strokes', () => {
    engine.onKeystroke(5);
    engine.onKeystroke(3);
    // Access private strokes via any cast
    expect((engine as any).strokes).toHaveLength(2);
  });

  it('limits strokes to MAX_STROKES', () => {
    for (let i = 0; i < 35; i++) {
      engine.onKeystroke(4);
    }
    expect((engine as any).strokes.length).toBeLessThanOrEqual(30);
  });

  it('setSemanticField sets semantic lines', () => {
    engine.setSemanticField([
      { from: { x: 0, y: 0 }, to: { x: 100, y: 100 }, strength: 0.8 },
    ]);
    expect((engine as any).semanticLines).toHaveLength(1);
  });

  it('setSemanticField replaces previous lines', () => {
    engine.setSemanticField([
      { from: { x: 0, y: 0 }, to: { x: 100, y: 100 }, strength: 0.8 },
    ]);
    engine.setSemanticField([]);
    expect((engine as any).semanticLines).toHaveLength(0);
  });
});
