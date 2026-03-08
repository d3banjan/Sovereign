import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  createEventStream,
  type EventStream,
} from '~/orchestrator/event-stream';
import {
  createAddNodeEvent,
  createSurfaceMemoryEvent,
  createReplaceConnectionEvent,
  createAgentThinkingEvent,
  createAgentDoneEvent,
  type CanvasEvent,
} from '~/orchestrator/event-protocol';

describe('event-stream', () => {
  let stream: EventStream;

  beforeEach(() => {
    stream = createEventStream();
  });

  describe('subscribe and emit', () => {
    it('delivers events to subscribers', () => {
      const received: CanvasEvent[] = [];
      stream.subscribe((event) => received.push(event));

      const event = createAddNodeEvent('test', {
        nodeId: 'n1',
        text: 'hello',
        x: 0,
        y: 0,
        nodeType: 'thought',
      });
      stream.emit(event);

      expect(received).toHaveLength(1);
      expect(received[0].type).toBe('AddNode');
    });

    it('delivers to multiple subscribers', () => {
      let count1 = 0;
      let count2 = 0;
      stream.subscribe(() => count1++);
      stream.subscribe(() => count2++);

      stream.emit(
        createAddNodeEvent('test', {
          nodeId: 'n1',
          text: 'hello',
          x: 0,
          y: 0,
          nodeType: 'thought',
        })
      );

      expect(count1).toBe(1);
      expect(count2).toBe(1);
    });

    it('unsubscribe stops delivery', () => {
      let count = 0;
      const unsub = stream.subscribe(() => count++);

      stream.emit(
        createAddNodeEvent('test', {
          nodeId: 'n1',
          text: 't',
          x: 0,
          y: 0,
          nodeType: 'thought',
        })
      );
      expect(count).toBe(1);

      unsub();

      stream.emit(
        createAddNodeEvent('test', {
          nodeId: 'n2',
          text: 't',
          x: 0,
          y: 0,
          nodeType: 'thought',
        })
      );
      expect(count).toBe(1);
    });
  });

  describe('filtered subscriptions', () => {
    it('subscribes to specific event types only', () => {
      const received: CanvasEvent[] = [];
      stream.subscribeToType('AddNode', (event) => received.push(event));

      stream.emit(
        createAddNodeEvent('test', {
          nodeId: 'n1',
          text: 't',
          x: 0,
          y: 0,
          nodeType: 'thought',
        })
      );
      stream.emit(
        createAgentThinkingEvent('test', {
          agentName: 'test',
          description: 'd',
        })
      );

      expect(received).toHaveLength(1);
      expect(received[0].type).toBe('AddNode');
    });

    it('subscribes to events from a specific agent', () => {
      const received: CanvasEvent[] = [];
      stream.subscribeToAgent('memory', (event) => received.push(event));

      stream.emit(
        createAddNodeEvent('memory', {
          nodeId: 'n1',
          text: 't',
          x: 0,
          y: 0,
          nodeType: 'thought',
        })
      );
      stream.emit(
        createAddNodeEvent('diagrammer', {
          nodeId: 'n2',
          text: 't',
          x: 0,
          y: 0,
          nodeType: 'thought',
        })
      );

      expect(received).toHaveLength(1);
      expect(received[0].sourceAgent).toBe('memory');
    });
  });

  describe('event log', () => {
    it('maintains ordered history of all events', () => {
      stream.emit(
        createAddNodeEvent('a', {
          nodeId: 'n1',
          text: 't',
          x: 0,
          y: 0,
          nodeType: 'thought',
        })
      );
      stream.emit(
        createAddNodeEvent('b', {
          nodeId: 'n2',
          text: 't',
          x: 0,
          y: 0,
          nodeType: 'thought',
        })
      );

      const log = stream.getLog();
      expect(log).toHaveLength(2);
      expect(log[0].sourceAgent).toBe('a');
      expect(log[1].sourceAgent).toBe('b');
    });

    it('returns a copy of the log (not mutable reference)', () => {
      stream.emit(
        createAddNodeEvent('a', {
          nodeId: 'n1',
          text: 't',
          x: 0,
          y: 0,
          nodeType: 'thought',
        })
      );

      const log1 = stream.getLog();
      const log2 = stream.getLog();
      expect(log1).not.toBe(log2);
      expect(log1).toEqual(log2);
    });
  });

  describe('superseding events', () => {
    it('marks superseded events in the log', () => {
      const original = createAddNodeEvent('memory', {
        nodeId: 'n1',
        text: 'shallow match',
        x: 0,
        y: 0,
        nodeType: 'memory',
      });
      stream.emit(original);

      const replacement = createReplaceConnectionEvent('memory', {
        replacesEventId: original.id,
        oldEdgeId: 'e1',
        newEdge: {
          edgeId: 'e2',
          fromNodeId: 'n1',
          toNodeId: 'n3',
          strength: 0.95,
          edgeType: 'causal',
        },
      });
      stream.emit(replacement);

      const log = stream.getLog();
      const superseded = log.find((e) => e.id === original.id);
      expect(superseded?.supersededBy).toBe(replacement.id);
    });
  });

  describe('batch emit', () => {
    it('emits multiple events atomically', () => {
      const received: CanvasEvent[][] = [];
      let batch: CanvasEvent[] = [];

      stream.subscribe((event) => {
        batch.push(event);
      });

      stream.subscribeToBatchEnd(() => {
        received.push([...batch]);
        batch = [];
      });

      stream.emitBatch([
        createAddNodeEvent('diagrammer', {
          nodeId: 'n1',
          text: 'A',
          x: 0,
          y: 0,
          nodeType: 'diagram',
        }),
        createAddNodeEvent('diagrammer', {
          nodeId: 'n2',
          text: 'B',
          x: 100,
          y: 0,
          nodeType: 'diagram',
        }),
        createAddNodeEvent('diagrammer', {
          nodeId: 'n3',
          text: 'C',
          x: 50,
          y: 100,
          nodeType: 'diagram',
        }),
      ]);

      // All 3 events delivered before batchEnd fires
      expect(received).toHaveLength(1);
      expect(received[0]).toHaveLength(3);
    });
  });
});
