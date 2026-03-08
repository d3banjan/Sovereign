/**
 * Integration tests: Pipeline flow from input to canvas events.
 *
 * Mocks the Tauri invoke bridge and Claude API so we can verify
 * the full event flow without a running backend.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { CanvasEvent } from '~/orchestrator/event-protocol';
import {
  createCanvasEventReducer,
  type CanvasEventReducer,
} from '~/stores/canvas-event-reducer';
import { parseTextToNodes } from '~/engine/text-parser';

// ── Mocks ──────────────────────────────────────────────────────────

vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn(),
}));

vi.mock('~/services/claude', () => ({
  callClaude: vi.fn(),
}));

vi.mock('~/services/api-key-store', () => ({
  getApiKey: vi.fn().mockResolvedValue('test-api-key'),
}));

vi.mock('~/components/StatusMessages', () => ({
  showStatus: vi.fn(),
}));

// Import after mocks are declared
import { invoke } from '@tauri-apps/api/core';
import { callClaude } from '~/services/claude';
import { createPipeline } from '~/orchestrator/pipeline';

// ── Helpers ────────────────────────────────────────────────────────

function makeAddNodeEvent(nodeId: string, text: string): CanvasEvent {
  return {
    id: crypto.randomUUID(),
    type: 'AddNode',
    sourceAgent: 'test',
    timestamp: Date.now(),
    category: 'immediate',
    payload: { nodeId, text, x: 0, y: 0, nodeType: 'thought' },
  };
}

function makeAddEdgeEvent(
  edgeId: string,
  fromNodeId: string,
  toNodeId: string,
): CanvasEvent {
  return {
    id: crypto.randomUUID(),
    type: 'AddEdge',
    sourceAgent: 'test',
    timestamp: Date.now(),
    category: 'immediate',
    payload: {
      edgeId,
      fromNodeId,
      toNodeId,
      strength: 0.8,
      edgeType: 'agent-inferred',
    },
  };
}

// ── Tests ──────────────────────────────────────────────────────────

describe('Pipeline integration', () => {
  let reducer: CanvasEventReducer;

  beforeEach(() => {
    vi.clearAllMocks();
    reducer = createCanvasEventReducer();
  });

  it('pipeline processes input and produces canvas events', async () => {
    // Mock: Rust judge returns a manifest with a chat task
    const mockManifest = {
      tasks: [
        { agentName: 'chat', input: 'Hello world', context: {}, priority: 0 },
      ],
      inferredIntent: 'chat',
      suggestedLayout: 'canvas-primary',
    };
    vi.mocked(invoke).mockImplementation(async (cmd: string) => {
      if (cmd === 'decompose_input') return mockManifest;
      // append_event is fire-and-forget
      return undefined;
    });

    // Mock: callClaude returns a JSON array with a ChatMessage event
    const chatEvent = {
      type: 'ChatMessage',
      sourceAgent: 'chat',
      timestamp: Date.now(),
      category: 'chat',
      id: crypto.randomUUID(),
      payload: { text: 'I hear you!', tone: 'warm' },
    };
    vi.mocked(callClaude).mockResolvedValue(JSON.stringify([chatEvent]));

    const pipeline = createPipeline(reducer);
    await pipeline.process('Hello world', 'neutral');

    // Verify invoke was called for decompose_input
    expect(invoke).toHaveBeenCalledWith('decompose_input', expect.objectContaining({
      payload: expect.objectContaining({ input: 'Hello world' }),
    }));

    // Verify callClaude was called
    expect(callClaude).toHaveBeenCalled();

    // ChatMessage events don't add nodes/edges but they should not throw.
    // The reducer state should still be valid (empty nodes/edges, no errors).
    const state = reducer.getState();
    expect(state.nodes).toEqual([]);
    expect(state.edges).toEqual([]);
  });

  it('pipeline falls back gracefully when judge fails', async () => {
    // Mock: invoke throws for decompose_input (judge not implemented)
    vi.mocked(invoke).mockImplementation(async (cmd: string) => {
      if (cmd === 'decompose_input') {
        throw new Error('not implemented');
      }
      return undefined;
    });

    // Mock: callClaude returns a ChatMessage
    const chatEvent = {
      type: 'ChatMessage',
      sourceAgent: 'chat',
      timestamp: Date.now(),
      category: 'chat',
      id: crypto.randomUUID(),
      payload: { text: 'Fallback response', tone: 'warm' },
    };
    vi.mocked(callClaude).mockResolvedValue(JSON.stringify([chatEvent]));

    const pipeline = createPipeline(reducer);
    await pipeline.process('test input', 'neutral');

    // Even though decompose_input threw, the pipeline should use fallback
    // and still call callClaude with the chat agent
    expect(callClaude).toHaveBeenCalled();
  });
});

describe('Canvas event reducer', () => {
  let reducer: CanvasEventReducer;

  beforeEach(() => {
    reducer = createCanvasEventReducer();
  });

  it('handles AddNode correctly', () => {
    const event = makeAddNodeEvent('node-1', 'Test thought');
    reducer.apply(event);

    const state = reducer.getState();
    expect(state.nodes).toHaveLength(1);
    expect(state.nodes[0]).toEqual(
      expect.objectContaining({
        id: 'node-1',
        text: 'Test thought',
        x: 0,
        y: 0,
        nodeType: 'thought',
        opacity: 0,
      }),
    );
  });

  it('handles batch with rollback on error', () => {
    // Seed a node so we have valid state before the batch
    reducer.apply(makeAddNodeEvent('existing-node', 'Existing'));

    // Batch: add a valid node, then an edge referencing a non-existent node
    const validNode = makeAddNodeEvent('batch-node', 'Batch thought');
    const invalidEdge = makeAddEdgeEvent(
      'bad-edge',
      'batch-node',
      'nonexistent-node',
    );

    expect(() => reducer.applyBatch([validNode, invalidEdge])).toThrow(
      /not found/,
    );

    // After rollback, batch-node should NOT be in the state
    const state = reducer.getState();
    expect(state.nodes).toHaveLength(1);
    expect(state.nodes[0].id).toBe('existing-node');
    expect(state.edges).toHaveLength(0);
  });

  it('ignores duplicate node IDs', () => {
    const event1 = makeAddNodeEvent('dup-id', 'First');
    const event2 = makeAddNodeEvent('dup-id', 'Second');

    reducer.apply(event1);
    reducer.apply(event2);

    const state = reducer.getState();
    expect(state.nodes).toHaveLength(1);
    expect(state.nodes[0].text).toBe('First');
  });
});

describe('Text parser', () => {
  it('creates nodes from brain dump', () => {
    const text = 'First thought. Second thought! Third thought?';
    const nodes = parseTextToNodes(text, 400, 300, 'neutral', 'dump-1');

    expect(nodes).toHaveLength(3);
    for (const node of nodes) {
      expect(node).toHaveProperty('id');
      expect(node).toHaveProperty('text');
      expect(node).toHaveProperty('x');
      expect(node).toHaveProperty('y');
      expect(node).toHaveProperty('width');
      expect(node).toHaveProperty('height');
      expect(node.opacity).toBe(0);
      expect(node.emotionAtCreation).toBe('neutral');
      expect(node.brainDumpId).toBe('dump-1');
    }

    expect(nodes[0].text).toBe('First thought.');
    expect(nodes[1].text).toBe('Second thought!');
    expect(nodes[2].text).toBe('Third thought?');
  });

  it('returns empty array for whitespace-only input', () => {
    const nodes = parseTextToNodes('   ', 0, 0, 'neutral', 'dump-2');
    expect(nodes).toHaveLength(0);
  });

  it('creates single node for single sentence', () => {
    const nodes = parseTextToNodes('Just one thought', 100, 100, 'anxious', 'dump-3');
    expect(nodes).toHaveLength(1);
    expect(nodes[0].text).toBe('Just one thought');
    expect(nodes[0].emotionAtCreation).toBe('anxious');
  });
});
