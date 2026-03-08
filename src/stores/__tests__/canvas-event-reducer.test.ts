import { describe, it, expect, beforeEach } from 'vitest';
import {
  createCanvasEventReducer,
  type CanvasEventReducer,
} from '~/stores/canvas-event-reducer';
import {
  createAddNodeEvent,
  createRemoveNodeEvent,
  createAddEdgeEvent,
  createSurfaceMemoryEvent,
  createReplaceConnectionEvent,
  createReviseNodeEvent,
  createConnectionStrengthenedEvent,
  createMorphLayoutEvent,
} from '~/orchestrator/event-protocol';

describe('canvas-event-reducer', () => {
  let reducer: CanvasEventReducer;

  beforeEach(() => {
    reducer = createCanvasEventReducer();
  });

  // ---------------------------------------------------------------------------
  // 1. AddNode
  // ---------------------------------------------------------------------------
  describe('AddNode', () => {
    it('adds a thought node to state', () => {
      const event = createAddNodeEvent('diagrammer', {
        nodeId: 'n1',
        text: 'first thought',
        x: 100,
        y: 200,
        nodeType: 'thought',
      });

      reducer.apply(event);
      const state = reducer.getState();

      expect(state.nodes).toHaveLength(1);
      expect(state.nodes[0].id).toBe('n1');
      expect(state.nodes[0].text).toBe('first thought');
      expect(state.nodes[0].x).toBe(100);
      expect(state.nodes[0].y).toBe(200);
      expect(state.nodes[0].nodeType).toBe('thought');
    });

    it('adds nodes of every supported type', () => {
      const types = ['thought', 'diagram', 'memory', 'chat-anchor', 'cluster'] as const;

      for (const nodeType of types) {
        const event = createAddNodeEvent('test', {
          nodeId: `n-${nodeType}`,
          text: `${nodeType} node`,
          x: 0,
          y: 0,
          nodeType,
        });
        reducer.apply(event);
      }

      const state = reducer.getState();
      expect(state.nodes).toHaveLength(types.length);

      for (const nodeType of types) {
        const node = state.nodes.find((n) => n.id === `n-${nodeType}`);
        expect(node).toBeDefined();
        expect(node!.nodeType).toBe(nodeType);
      }
    });

    it('nodes start with opacity 0 for animation', () => {
      const event = createAddNodeEvent('diagrammer', {
        nodeId: 'n1',
        text: 'fade in',
        x: 0,
        y: 0,
        nodeType: 'thought',
      });

      reducer.apply(event);
      const state = reducer.getState();
      expect(state.nodes[0].opacity).toBe(0);
    });
  });

  // ---------------------------------------------------------------------------
  // 2. RemoveNode
  // ---------------------------------------------------------------------------
  describe('RemoveNode', () => {
    beforeEach(() => {
      // Seed two nodes and an edge between them
      reducer.apply(
        createAddNodeEvent('test', {
          nodeId: 'n1',
          text: 'a',
          x: 0,
          y: 0,
          nodeType: 'thought',
        }),
      );
      reducer.apply(
        createAddNodeEvent('test', {
          nodeId: 'n2',
          text: 'b',
          x: 50,
          y: 50,
          nodeType: 'thought',
        }),
      );
      reducer.apply(
        createAddEdgeEvent('test', {
          edgeId: 'e1',
          fromNodeId: 'n1',
          toNodeId: 'n2',
          strength: 0.5,
          edgeType: 'associative',
        }),
      );
    });

    it('removes the target node', () => {
      reducer.apply(createRemoveNodeEvent('judge', { nodeId: 'n1' }));
      const state = reducer.getState();
      expect(state.nodes.find((n) => n.id === 'n1')).toBeUndefined();
      expect(state.nodes).toHaveLength(1);
    });

    it('removes all edges connected to the removed node', () => {
      reducer.apply(createRemoveNodeEvent('judge', { nodeId: 'n1' }));
      const state = reducer.getState();
      expect(state.edges).toHaveLength(0);
    });

    it('removes edges where the node is the target (toNodeId)', () => {
      reducer.apply(createRemoveNodeEvent('judge', { nodeId: 'n2' }));
      const state = reducer.getState();
      expect(state.edges).toHaveLength(0);
    });
  });

  // ---------------------------------------------------------------------------
  // 3. AddEdge
  // ---------------------------------------------------------------------------
  describe('AddEdge', () => {
    beforeEach(() => {
      reducer.apply(
        createAddNodeEvent('test', {
          nodeId: 'n1',
          text: 'a',
          x: 0,
          y: 0,
          nodeType: 'thought',
        }),
      );
      reducer.apply(
        createAddNodeEvent('test', {
          nodeId: 'n2',
          text: 'b',
          x: 50,
          y: 50,
          nodeType: 'thought',
        }),
      );
    });

    it('adds an edge between two existing nodes', () => {
      const event = createAddEdgeEvent('memory', {
        edgeId: 'e1',
        fromNodeId: 'n1',
        toNodeId: 'n2',
        strength: 0.8,
        edgeType: 'associative',
        label: 'related',
      });

      reducer.apply(event);
      const state = reducer.getState();

      expect(state.edges).toHaveLength(1);
      expect(state.edges[0].id).toBe('e1');
      expect(state.edges[0].fromNodeId).toBe('n1');
      expect(state.edges[0].toNodeId).toBe('n2');
      expect(state.edges[0].strength).toBe(0.8);
    });

    it('throws when fromNodeId does not exist', () => {
      const event = createAddEdgeEvent('memory', {
        edgeId: 'e-bad',
        fromNodeId: 'nonexistent',
        toNodeId: 'n2',
        strength: 0.5,
        edgeType: 'associative',
      });

      expect(() => reducer.apply(event)).toThrow();
    });

    it('throws when toNodeId does not exist', () => {
      const event = createAddEdgeEvent('memory', {
        edgeId: 'e-bad',
        fromNodeId: 'n1',
        toNodeId: 'nonexistent',
        strength: 0.5,
        edgeType: 'associative',
      });

      expect(() => reducer.apply(event)).toThrow();
    });
  });

  // ---------------------------------------------------------------------------
  // 4. SurfaceMemory
  // ---------------------------------------------------------------------------
  describe('SurfaceMemory', () => {
    it('adds a memory-type node with translucent styling', () => {
      const sourceTs = Date.now() - 86400000;
      const event = createSurfaceMemoryEvent('memory', {
        nodeId: 'mem1',
        text: 'past thought',
        relevance: 0.7,
        fadeInMs: 800,
        sourceTimestamp: sourceTs,
        vaultPath: 'work/migration',
      });

      reducer.apply(event);
      const state = reducer.getState();

      expect(state.nodes).toHaveLength(1);

      const node = state.nodes[0];
      expect(node.id).toBe('mem1');
      expect(node.nodeType).toBe('memory');
      expect(node.opacity).toBe(0.6);
      expect(node.sourceTimestamp).toBe(sourceTs);
      expect(node.vaultPath).toBe('work/migration');
    });

    it('does not duplicate if a memory for the same source already exists', () => {
      const sourceTs = Date.now() - 86400000;

      const event1 = createSurfaceMemoryEvent('memory', {
        nodeId: 'mem1',
        text: 'past thought',
        relevance: 0.7,
        fadeInMs: 800,
        sourceTimestamp: sourceTs,
        vaultPath: 'work/migration',
      });

      const event2 = createSurfaceMemoryEvent('memory', {
        nodeId: 'mem2',
        text: 'same thought surfaced again',
        relevance: 0.9,
        fadeInMs: 600,
        sourceTimestamp: sourceTs,
        vaultPath: 'work/migration',
      });

      reducer.apply(event1);
      reducer.apply(event2);

      const state = reducer.getState();
      const memoryNodes = state.nodes.filter((n) => n.nodeType === 'memory');
      expect(memoryNodes).toHaveLength(1);
      // Keeps the first one
      expect(memoryNodes[0].id).toBe('mem1');
    });
  });

  // ---------------------------------------------------------------------------
  // 5. ReplaceConnection
  // ---------------------------------------------------------------------------
  describe('ReplaceConnection', () => {
    beforeEach(() => {
      reducer.apply(
        createAddNodeEvent('test', {
          nodeId: 'n1',
          text: 'a',
          x: 0,
          y: 0,
          nodeType: 'thought',
        }),
      );
      reducer.apply(
        createAddNodeEvent('test', {
          nodeId: 'n2',
          text: 'b',
          x: 50,
          y: 50,
          nodeType: 'thought',
        }),
      );
      reducer.apply(
        createAddNodeEvent('test', {
          nodeId: 'n3',
          text: 'c',
          x: 100,
          y: 100,
          nodeType: 'thought',
        }),
      );
    });

    it('removes the old edge and adds the new one', () => {
      // Add the original edge
      reducer.apply(
        createAddEdgeEvent('test', {
          edgeId: 'e1',
          fromNodeId: 'n1',
          toNodeId: 'n2',
          strength: 0.5,
          edgeType: 'associative',
        }),
      );

      const event = createReplaceConnectionEvent('memory', {
        replacesEventId: 'evt-old',
        oldEdgeId: 'e1',
        newEdge: {
          edgeId: 'e2',
          fromNodeId: 'n1',
          toNodeId: 'n3',
          strength: 0.95,
          edgeType: 'causal',
        },
      });

      reducer.apply(event);
      const state = reducer.getState();

      expect(state.edges.find((e) => e.id === 'e1')).toBeUndefined();
      expect(state.edges).toHaveLength(1);
      expect(state.edges[0].id).toBe('e2');
      expect(state.edges[0].toNodeId).toBe('n3');
      expect(state.edges[0].strength).toBe(0.95);
    });

    it('is idempotent: adds new edge even if old edge does not exist', () => {
      const event = createReplaceConnectionEvent('memory', {
        replacesEventId: 'evt-old',
        oldEdgeId: 'nonexistent',
        newEdge: {
          edgeId: 'e2',
          fromNodeId: 'n1',
          toNodeId: 'n3',
          strength: 0.8,
          edgeType: 'causal',
        },
      });

      // Should not throw
      reducer.apply(event);
      const state = reducer.getState();
      expect(state.edges).toHaveLength(1);
      expect(state.edges[0].id).toBe('e2');
    });
  });

  // ---------------------------------------------------------------------------
  // 6. ReviseNode
  // ---------------------------------------------------------------------------
  describe('ReviseNode', () => {
    beforeEach(() => {
      reducer.apply(
        createAddNodeEvent('test', {
          nodeId: 'n1',
          text: 'original thought',
          x: 42,
          y: 99,
          nodeType: 'thought',
        }),
      );
    });

    it('updates a node text', () => {
      const event = createReviseNodeEvent('diagrammer', {
        nodeId: 'n1',
        replacesEventId: 'evt-old',
        newText: 'revised thought',
      });

      reducer.apply(event);
      const state = reducer.getState();

      expect(state.nodes[0].text).toBe('revised thought');
    });

    it('optionally updates node type', () => {
      const event = createReviseNodeEvent('diagrammer', {
        nodeId: 'n1',
        replacesEventId: 'evt-old',
        newText: 'now a diagram',
        newNodeType: 'diagram',
      });

      reducer.apply(event);
      const state = reducer.getState();

      expect(state.nodes[0].text).toBe('now a diagram');
      expect(state.nodes[0].nodeType).toBe('diagram');
    });

    it('preserves position and other properties', () => {
      const event = createReviseNodeEvent('diagrammer', {
        nodeId: 'n1',
        replacesEventId: 'evt-old',
        newText: 'changed text only',
      });

      reducer.apply(event);
      const state = reducer.getState();

      expect(state.nodes[0].x).toBe(42);
      expect(state.nodes[0].y).toBe(99);
      expect(state.nodes[0].id).toBe('n1');
    });
  });

  // ---------------------------------------------------------------------------
  // 7. ConnectionStrengthened
  // ---------------------------------------------------------------------------
  describe('ConnectionStrengthened', () => {
    beforeEach(() => {
      reducer.apply(
        createAddNodeEvent('test', {
          nodeId: 'n1',
          text: 'a',
          x: 0,
          y: 0,
          nodeType: 'thought',
        }),
      );
      reducer.apply(
        createAddNodeEvent('test', {
          nodeId: 'n2',
          text: 'b',
          x: 50,
          y: 50,
          nodeType: 'thought',
        }),
      );
    });

    it('updates an existing edge strength', () => {
      reducer.apply(
        createAddEdgeEvent('test', {
          edgeId: 'e1',
          fromNodeId: 'n1',
          toNodeId: 'n2',
          strength: 0.3,
          edgeType: 'associative',
        }),
      );

      const event = createConnectionStrengthenedEvent('memory', {
        edgeId: 'e1',
        fromNodeId: 'n1',
        toNodeId: 'n2',
        oldStrength: 0.3,
        newStrength: 0.9,
      });

      reducer.apply(event);
      const state = reducer.getState();

      expect(state.edges).toHaveLength(1);
      expect(state.edges[0].strength).toBe(0.9);
    });

    it('creates the edge if it does not exist', () => {
      const event = createConnectionStrengthenedEvent('memory', {
        edgeId: 'e-new',
        fromNodeId: 'n1',
        toNodeId: 'n2',
        oldStrength: 0,
        newStrength: 0.7,
      });

      reducer.apply(event);
      const state = reducer.getState();

      expect(state.edges).toHaveLength(1);
      expect(state.edges[0].id).toBe('e-new');
      expect(state.edges[0].strength).toBe(0.7);
    });
  });

  // ---------------------------------------------------------------------------
  // 8. MorphLayout
  // ---------------------------------------------------------------------------
  describe('MorphLayout', () => {
    it('sets a layoutOverride on the state', () => {
      const event = createMorphLayoutEvent('layout', {
        fromLayout: 'freeform',
        toLayout: 'flowchart',
        durationMs: 1200,
      });

      reducer.apply(event);
      const state = reducer.getState();

      expect(state.layoutOverride).toBeDefined();
      expect(state.layoutOverride!.fromLayout).toBe('freeform');
      expect(state.layoutOverride!.toLayout).toBe('flowchart');
      expect(state.layoutOverride!.durationMs).toBe(1200);
    });

    it('overwrites a previous layoutOverride', () => {
      reducer.apply(
        createMorphLayoutEvent('layout', {
          fromLayout: 'freeform',
          toLayout: 'flowchart',
          durationMs: 1200,
        }),
      );

      reducer.apply(
        createMorphLayoutEvent('layout', {
          fromLayout: 'flowchart',
          toLayout: 'radial',
          durationMs: 800,
        }),
      );

      const state = reducer.getState();
      expect(state.layoutOverride!.toLayout).toBe('radial');
      expect(state.layoutOverride!.durationMs).toBe(800);
    });
  });

  // ---------------------------------------------------------------------------
  // 9. Batch application
  // ---------------------------------------------------------------------------
  describe('applyBatch', () => {
    it('applies multiple events atomically', () => {
      const events = [
        createAddNodeEvent('test', {
          nodeId: 'n1',
          text: 'a',
          x: 0,
          y: 0,
          nodeType: 'thought',
        }),
        createAddNodeEvent('test', {
          nodeId: 'n2',
          text: 'b',
          x: 50,
          y: 50,
          nodeType: 'thought',
        }),
        createAddEdgeEvent('test', {
          edgeId: 'e1',
          fromNodeId: 'n1',
          toNodeId: 'n2',
          strength: 0.5,
          edgeType: 'associative',
        }),
      ];

      reducer.applyBatch(events);
      const state = reducer.getState();

      expect(state.nodes).toHaveLength(2);
      expect(state.edges).toHaveLength(1);
    });

    it('state is consistent after batch - no intermediate states visible', () => {
      // Add a node, then remove it in the same batch.
      // If intermediate states were visible, the node would exist briefly.
      const events = [
        createAddNodeEvent('test', {
          nodeId: 'temp',
          text: 'temporary',
          x: 0,
          y: 0,
          nodeType: 'thought',
        }),
        createRemoveNodeEvent('test', { nodeId: 'temp' }),
      ];

      reducer.applyBatch(events);
      const state = reducer.getState();

      expect(state.nodes).toHaveLength(0);
    });

    it('rolls back on error within a batch - all or nothing', () => {
      // Seed a node so we can verify state is unchanged after a failed batch
      reducer.apply(
        createAddNodeEvent('test', {
          nodeId: 'existing',
          text: 'keep me',
          x: 0,
          y: 0,
          nodeType: 'thought',
        }),
      );

      const events = [
        createAddNodeEvent('test', {
          nodeId: 'n-new',
          text: 'new',
          x: 10,
          y: 10,
          nodeType: 'thought',
        }),
        // This edge references a nonexistent node, should fail
        createAddEdgeEvent('test', {
          edgeId: 'e-bad',
          fromNodeId: 'n-new',
          toNodeId: 'nonexistent',
          strength: 0.5,
          edgeType: 'associative',
        }),
      ];

      expect(() => reducer.applyBatch(events)).toThrow();

      // State should be unchanged - the first AddNode should have been rolled back
      const state = reducer.getState();
      expect(state.nodes).toHaveLength(1);
      expect(state.nodes[0].id).toBe('existing');
      expect(state.edges).toHaveLength(0);
    });
  });

  // ---------------------------------------------------------------------------
  // 10. Event ordering
  // ---------------------------------------------------------------------------
  describe('event ordering', () => {
    it('AddEdge after AddNode works', () => {
      reducer.apply(
        createAddNodeEvent('test', {
          nodeId: 'n1',
          text: 'a',
          x: 0,
          y: 0,
          nodeType: 'thought',
        }),
      );
      reducer.apply(
        createAddNodeEvent('test', {
          nodeId: 'n2',
          text: 'b',
          x: 50,
          y: 50,
          nodeType: 'thought',
        }),
      );

      // Should not throw
      reducer.apply(
        createAddEdgeEvent('test', {
          edgeId: 'e1',
          fromNodeId: 'n1',
          toNodeId: 'n2',
          strength: 0.5,
          edgeType: 'associative',
        }),
      );

      const state = reducer.getState();
      expect(state.edges).toHaveLength(1);
    });

    it('AddEdge before its AddNode throws', () => {
      expect(() =>
        reducer.apply(
          createAddEdgeEvent('test', {
            edgeId: 'e1',
            fromNodeId: 'n1',
            toNodeId: 'n2',
            strength: 0.5,
            edgeType: 'associative',
          }),
        ),
      ).toThrow();
    });

    it('RemoveNode before AddNode is a no-op (node not found)', () => {
      // Removing a nonexistent node should not throw - it's already gone
      reducer.apply(createRemoveNodeEvent('test', { nodeId: 'ghost' }));
      expect(reducer.getState().nodes).toHaveLength(0);
    });
  });

  // ---------------------------------------------------------------------------
  // 11. Idempotency
  // ---------------------------------------------------------------------------
  describe('idempotency', () => {
    it('applying the same AddNode event twice does not create duplicates', () => {
      const event = createAddNodeEvent('test', {
        nodeId: 'n1',
        text: 'unique thought',
        x: 0,
        y: 0,
        nodeType: 'thought',
      });

      reducer.apply(event);
      reducer.apply(event);

      const state = reducer.getState();
      expect(state.nodes).toHaveLength(1);
      expect(state.nodes[0].id).toBe('n1');
    });

    it('applying the same AddEdge event twice does not create duplicates', () => {
      reducer.apply(
        createAddNodeEvent('test', {
          nodeId: 'n1',
          text: 'a',
          x: 0,
          y: 0,
          nodeType: 'thought',
        }),
      );
      reducer.apply(
        createAddNodeEvent('test', {
          nodeId: 'n2',
          text: 'b',
          x: 50,
          y: 50,
          nodeType: 'thought',
        }),
      );

      const edgeEvent = createAddEdgeEvent('test', {
        edgeId: 'e1',
        fromNodeId: 'n1',
        toNodeId: 'n2',
        strength: 0.5,
        edgeType: 'associative',
      });

      reducer.apply(edgeEvent);
      reducer.apply(edgeEvent);

      const state = reducer.getState();
      expect(state.edges).toHaveLength(1);
    });
  });
});
