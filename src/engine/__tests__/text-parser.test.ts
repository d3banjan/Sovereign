import { describe, it, expect } from 'vitest';
import { parseTextToNodes } from '~/engine/text-parser';

describe('parseTextToNodes', () => {
  const centerX = 500;
  const centerY = 400;
  const emotion = 'neutral' as const;
  const brainDumpId = 'dump-1';

  it('returns empty array for empty input', () => {
    expect(parseTextToNodes('', centerX, centerY, emotion, brainDumpId)).toEqual([]);
  });

  it('returns empty array for whitespace-only input', () => {
    expect(parseTextToNodes('   ', centerX, centerY, emotion, brainDumpId)).toEqual([]);
  });

  it('creates a single node for text without sentence-ending punctuation', () => {
    const nodes = parseTextToNodes('just a thought', centerX, centerY, emotion, brainDumpId);
    expect(nodes).toHaveLength(1);
    expect(nodes[0].text).toBe('just a thought');
    expect(nodes[0].emotionAtCreation).toBe('neutral');
    expect(nodes[0].brainDumpId).toBe(brainDumpId);
    expect(nodes[0].opacity).toBe(0);
  });

  it('splits multi-sentence text into multiple nodes', () => {
    const text = 'First sentence. Second sentence. Third sentence.';
    const nodes = parseTextToNodes(text, centerX, centerY, emotion, brainDumpId);
    expect(nodes).toHaveLength(3);
    expect(nodes[0].text).toBe('First sentence.');
    expect(nodes[1].text).toBe('Second sentence.');
    expect(nodes[2].text).toBe('Third sentence.');
  });

  it('splits on exclamation and question marks', () => {
    const text = 'What is this? I love it! And so on.';
    const nodes = parseTextToNodes(text, centerX, centerY, emotion, brainDumpId);
    expect(nodes).toHaveLength(3);
  });

  it('positions a single node near center (radius 0 with jitter)', () => {
    const nodes = parseTextToNodes('single thought', centerX, centerY, emotion, brainDumpId);
    // With radius 0, x and y should be near center (jitter of +/- 10)
    expect(Math.abs(nodes[0].x - centerX)).toBeLessThan(15);
    expect(Math.abs(nodes[0].y - centerY)).toBeLessThan(15);
  });

  it('spreads multiple nodes away from center', () => {
    const text = 'First. Second. Third.';
    const nodes = parseTextToNodes(text, centerX, centerY, emotion, brainDumpId);
    for (const node of nodes) {
      const dx = node.x - centerX;
      const dy = node.y - centerY;
      const dist = Math.sqrt(dx * dx + dy * dy);
      expect(dist).toBeGreaterThan(100);
    }
  });

  it('sets appropriate width and height based on text length', () => {
    const nodes = parseTextToNodes('short', centerX, centerY, emotion, brainDumpId);
    expect(nodes[0].width).toBeGreaterThanOrEqual(160);
    expect(nodes[0].width).toBeLessThanOrEqual(300);
    expect(nodes[0].height).toBeGreaterThanOrEqual(60);
  });

  it('assigns unique IDs to each node', () => {
    const text = 'One. Two. Three.';
    const nodes = parseTextToNodes(text, centerX, centerY, emotion, brainDumpId);
    const ids = new Set(nodes.map((n) => n.id));
    expect(ids.size).toBe(3);
  });
});
