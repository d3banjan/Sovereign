import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock the claude service
vi.mock('~/services/claude', () => ({
  callClaude: vi.fn(),
}));

import { synthesizeConnections } from '~/services/synthesis';
import { callClaude } from '~/services/claude';
import type { SpatialNode } from '~/types';

const mockCallClaude = vi.mocked(callClaude);

function makeNode(id: string, text: string): SpatialNode {
  return {
    id,
    text,
    x: 0,
    y: 0,
    width: 100,
    height: 50,
    opacity: 1,
    createdAt: Date.now(),
    emotionAtCreation: 'neutral',
  };
}

describe('synthesizeConnections', () => {
  beforeEach(() => {
    mockCallClaude.mockClear();
  });

  it('returns empty array for fewer than 2 nodes', async () => {
    const result = await synthesizeConnections([makeNode('1', 'hello')], 'key');
    expect(result).toEqual([]);
  });

  it('parses valid JSON response into connections', async () => {
    mockCallClaude.mockResolvedValueOnce(
      '[{"from": 0, "to": 1, "strength": 0.8, "reason": "related"}]'
    );

    const nodes = [makeNode('a', 'thought one'), makeNode('b', 'thought two')];
    const result = await synthesizeConnections(nodes, 'key');

    expect(result).toHaveLength(1);
    expect(result[0].fromId).toBe('a');
    expect(result[0].toId).toBe('b');
    expect(result[0].strength).toBe(0.8);
  });

  it('includes past context in the prompt when provided', async () => {
    mockCallClaude.mockResolvedValueOnce('[]');

    const nodes = [makeNode('a', 'current thought'), makeNode('b', 'another thought')];
    const pastContext = ['a past memory', 'another old thought'];

    await synthesizeConnections(nodes, 'key', pastContext);

    const promptArg = mockCallClaude.mock.calls[0][2];
    expect(promptArg).toContain('Relevant past thoughts for additional context');
    expect(promptArg).toContain('a past memory');
    expect(promptArg).toContain('another old thought');
  });

  it('does not include past context section when pastContext is empty', async () => {
    mockCallClaude.mockResolvedValueOnce('[]');

    const nodes = [makeNode('a', 'thought'), makeNode('b', 'thought')];
    await synthesizeConnections(nodes, 'key', []);

    const promptArg = mockCallClaude.mock.calls[0][2];
    expect(promptArg).not.toContain('Relevant past thoughts');
  });

  it('does not include past context section when pastContext is undefined', async () => {
    mockCallClaude.mockResolvedValueOnce('[]');

    const nodes = [makeNode('a', 'thought'), makeNode('b', 'thought')];
    await synthesizeConnections(nodes, 'key');

    const promptArg = mockCallClaude.mock.calls[0][2];
    expect(promptArg).not.toContain('Relevant past thoughts');
  });
});
