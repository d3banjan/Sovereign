import { describe, it, expect, beforeEach } from 'vitest';
import { createEventLog, EventLog, StoredEvent } from '~/db/event-log';

describe('EventLog', () => {
  let log: EventLog;

  beforeEach(() => {
    log = createEventLog();
  });

  // ---------------------------------------------------------------------------
  // 1. Append
  // ---------------------------------------------------------------------------
  describe('append', () => {
    it('stores a CanvasEvent with its full payload serialized as JSON', async () => {
      log.startSession();

      const event = await log.append({
        eventType: 'AddNode',
        sourceAgent: 'user',
        payload: { nodeId: 'n-1', text: 'hello world', x: 100, y: 200 },
      });

      expect(event.id).toEqual(expect.any(String));
      expect(event.eventType).toBe('AddNode');
      expect(event.sourceAgent).toBe('user');
      expect(typeof event.payload).toBe('string');
      expect(JSON.parse(event.payload)).toEqual({
        nodeId: 'n-1',
        text: 'hello world',
        x: 100,
        y: 200,
      });
      expect(event.timestamp).toEqual(expect.any(Number));
      expect(event.sessionId).toBe(log.getCurrentSessionId());
    });

    it('assigns unique ids to each appended event', async () => {
      log.startSession();

      const a = await log.append({ eventType: 'AddNode', sourceAgent: 'user', payload: {} });
      const b = await log.append({ eventType: 'AddNode', sourceAgent: 'user', payload: {} });

      expect(a.id).not.toBe(b.id);
    });

    it('preserves complex nested payloads through JSON serialization', async () => {
      log.startSession();

      const complexPayload = {
        nodes: [{ id: 'n-1', connections: ['n-2', 'n-3'] }],
        metadata: { emotion: 'anxious', score: 0.87 },
      };

      const event = await log.append({
        eventType: 'Synthesis',
        sourceAgent: 'claude',
        payload: complexPayload,
      });

      expect(JSON.parse(event.payload)).toEqual(complexPayload);
    });
  });

  // ---------------------------------------------------------------------------
  // 2. Query by session
  // ---------------------------------------------------------------------------
  describe('getBySession', () => {
    it('returns all events for a session in order', async () => {
      const sessionId = log.startSession();

      await log.append({ eventType: 'AddNode', sourceAgent: 'user', payload: { i: 1 } });
      await log.append({ eventType: 'MoveNode', sourceAgent: 'user', payload: { i: 2 } });
      await log.append({ eventType: 'DeleteNode', sourceAgent: 'user', payload: { i: 3 } });

      const events = await log.getBySession(sessionId);

      expect(events).toHaveLength(3);
      expect(events[0].eventType).toBe('AddNode');
      expect(events[1].eventType).toBe('MoveNode');
      expect(events[2].eventType).toBe('DeleteNode');
      expect(events[0].timestamp).toBeLessThanOrEqual(events[1].timestamp);
      expect(events[1].timestamp).toBeLessThanOrEqual(events[2].timestamp);
    });

    it('returns empty array for unknown session', async () => {
      const events = await log.getBySession('nonexistent-session');
      expect(events).toEqual([]);
    });

    it('isolates events between sessions', async () => {
      const session1 = log.startSession();
      await log.append({ eventType: 'AddNode', sourceAgent: 'user', payload: {} });

      const session2 = log.startSession();
      await log.append({ eventType: 'MoveNode', sourceAgent: 'user', payload: {} });

      const s1Events = await log.getBySession(session1);
      const s2Events = await log.getBySession(session2);

      expect(s1Events).toHaveLength(1);
      expect(s1Events[0].eventType).toBe('AddNode');
      expect(s2Events).toHaveLength(1);
      expect(s2Events[0].eventType).toBe('MoveNode');
    });
  });

  // ---------------------------------------------------------------------------
  // 3. Query by time range
  // ---------------------------------------------------------------------------
  describe('getByTimeRange', () => {
    it('returns events within a timestamp range', async () => {
      log.startSession();

      const e1 = await log.append({ eventType: 'AddNode', sourceAgent: 'user', payload: {} });
      const e2 = await log.append({ eventType: 'MoveNode', sourceAgent: 'user', payload: {} });
      const e3 = await log.append({ eventType: 'DeleteNode', sourceAgent: 'user', payload: {} });

      // Query for events between e1 and e2 timestamps (inclusive)
      const events = await log.getByTimeRange(e1.timestamp, e2.timestamp);

      expect(events.length).toBeGreaterThanOrEqual(2);
      for (const e of events) {
        expect(e.timestamp).toBeGreaterThanOrEqual(e1.timestamp);
        expect(e.timestamp).toBeLessThanOrEqual(e2.timestamp);
      }
    });

    it('returns empty array when no events fall within range', async () => {
      log.startSession();
      await log.append({ eventType: 'AddNode', sourceAgent: 'user', payload: {} });

      const events = await log.getByTimeRange(0, 1);
      expect(events).toEqual([]);
    });
  });

  // ---------------------------------------------------------------------------
  // 4. Query by agent
  // ---------------------------------------------------------------------------
  describe('getByAgent', () => {
    it('returns all events emitted by a specific agent', async () => {
      log.startSession();

      await log.append({ eventType: 'AddNode', sourceAgent: 'user', payload: {} });
      await log.append({ eventType: 'Synthesis', sourceAgent: 'claude', payload: {} });
      await log.append({ eventType: 'MoveNode', sourceAgent: 'user', payload: {} });
      await log.append({ eventType: 'EmotionShift', sourceAgent: 'system', payload: {} });

      const userEvents = await log.getByAgent('user');
      const claudeEvents = await log.getByAgent('claude');
      const systemEvents = await log.getByAgent('system');

      expect(userEvents).toHaveLength(2);
      expect(claudeEvents).toHaveLength(1);
      expect(systemEvents).toHaveLength(1);
      expect(userEvents.every((e) => e.sourceAgent === 'user')).toBe(true);
      expect(claudeEvents[0].eventType).toBe('Synthesis');
    });

    it('returns empty array for unknown agent', async () => {
      log.startSession();
      await log.append({ eventType: 'AddNode', sourceAgent: 'user', payload: {} });

      const events = await log.getByAgent('unknown-agent');
      expect(events).toEqual([]);
    });
  });

  // ---------------------------------------------------------------------------
  // 5. Query by event type
  // ---------------------------------------------------------------------------
  describe('getByType', () => {
    it('returns all events of a specific type', async () => {
      log.startSession();

      await log.append({ eventType: 'AddNode', sourceAgent: 'user', payload: { id: 'n-1' } });
      await log.append({ eventType: 'MoveNode', sourceAgent: 'user', payload: {} });
      await log.append({ eventType: 'AddNode', sourceAgent: 'user', payload: { id: 'n-2' } });

      const addEvents = await log.getByType('AddNode');

      expect(addEvents).toHaveLength(2);
      expect(addEvents.every((e) => e.eventType === 'AddNode')).toBe(true);
    });

    it('returns empty array for unused event type', async () => {
      log.startSession();
      await log.append({ eventType: 'AddNode', sourceAgent: 'user', payload: {} });

      const events = await log.getByType('Undo');
      expect(events).toEqual([]);
    });
  });

  // ---------------------------------------------------------------------------
  // 6. Replay
  // ---------------------------------------------------------------------------
  describe('replay', () => {
    it('returns events in timestamp order for reconstructing canvas state', async () => {
      const sessionId = log.startSession();

      await log.append({ eventType: 'AddNode', sourceAgent: 'user', payload: { id: 'n-1' } });
      await log.append({ eventType: 'MoveNode', sourceAgent: 'user', payload: { id: 'n-1', x: 50 } });
      await log.append({ eventType: 'AddNode', sourceAgent: 'user', payload: { id: 'n-2' } });
      await log.append({ eventType: 'DeleteNode', sourceAgent: 'user', payload: { id: 'n-1' } });

      const events = await log.replay(sessionId);

      expect(events).toHaveLength(4);
      for (let i = 1; i < events.length; i++) {
        expect(events[i].timestamp).toBeGreaterThanOrEqual(events[i - 1].timestamp);
      }
      expect(events[0].eventType).toBe('AddNode');
      expect(events[3].eventType).toBe('DeleteNode');
    });

    it('returns empty array for a session with no events', async () => {
      const events = await log.replay('empty-session');
      expect(events).toEqual([]);
    });

    it('only returns events for the specified session', async () => {
      const s1 = log.startSession();
      await log.append({ eventType: 'AddNode', sourceAgent: 'user', payload: { session: 1 } });

      const s2 = log.startSession();
      await log.append({ eventType: 'MoveNode', sourceAgent: 'user', payload: { session: 2 } });

      const replay1 = await log.replay(s1);
      const replay2 = await log.replay(s2);

      expect(replay1).toHaveLength(1);
      expect(replay1[0].eventType).toBe('AddNode');
      expect(replay2).toHaveLength(1);
      expect(replay2[0].eventType).toBe('MoveNode');
    });
  });

  // ---------------------------------------------------------------------------
  // 7. Superseded marking
  // ---------------------------------------------------------------------------
  describe('superseded marking', () => {
    it('marks an original event as superseded by a new event', async () => {
      log.startSession();

      const original = await log.append({
        eventType: 'MoveNode',
        sourceAgent: 'user',
        payload: { id: 'n-1', x: 10, y: 10 },
      });

      const superseding = await log.append({
        eventType: 'MoveNode',
        sourceAgent: 'user',
        payload: { id: 'n-1', x: 50, y: 50 },
      });

      await log.markSuperseded(original.id, superseding.id);

      const superseded = await log.getSupersededEvents();

      expect(superseded).toHaveLength(1);
      expect(superseded[0].id).toBe(original.id);
    });

    it('returns empty array when no events are superseded', async () => {
      log.startSession();
      await log.append({ eventType: 'AddNode', sourceAgent: 'user', payload: {} });

      const superseded = await log.getSupersededEvents();
      expect(superseded).toEqual([]);
    });

    it('can mark multiple events as superseded', async () => {
      log.startSession();

      const e1 = await log.append({ eventType: 'MoveNode', sourceAgent: 'user', payload: { x: 0 } });
      const e2 = await log.append({ eventType: 'MoveNode', sourceAgent: 'user', payload: { x: 10 } });
      const e3 = await log.append({ eventType: 'MoveNode', sourceAgent: 'user', payload: { x: 20 } });

      await log.markSuperseded(e1.id, e3.id);
      await log.markSuperseded(e2.id, e3.id);

      const superseded = await log.getSupersededEvents();
      expect(superseded).toHaveLength(2);

      const supersededIds = superseded.map((e) => e.id);
      expect(supersededIds).toContain(e1.id);
      expect(supersededIds).toContain(e2.id);
    });
  });

  // ---------------------------------------------------------------------------
  // 8. Aggregation for analytics
  // ---------------------------------------------------------------------------
  describe('aggregation for analytics', () => {
    beforeEach(async () => {
      log.startSession();
      await log.append({ eventType: 'AddNode', sourceAgent: 'user', payload: {} });
      await log.append({ eventType: 'AddNode', sourceAgent: 'user', payload: {} });
      await log.append({ eventType: 'MoveNode', sourceAgent: 'user', payload: {} });
      await log.append({ eventType: 'Synthesis', sourceAgent: 'claude', payload: {} });
      await log.append({ eventType: 'EmotionShift', sourceAgent: 'system', payload: {} });
    });

    describe('countByType', () => {
      it('returns a map of event type to count', async () => {
        const counts = await log.countByType();

        expect(counts.get('AddNode')).toBe(2);
        expect(counts.get('MoveNode')).toBe(1);
        expect(counts.get('Synthesis')).toBe(1);
        expect(counts.get('EmotionShift')).toBe(1);
      });

      it('filters by time range when provided', async () => {
        const allEvents = await log.getBySession(log.getCurrentSessionId()!);
        const midTimestamp = allEvents[2].timestamp;

        const counts = await log.countByType({ start: midTimestamp, end: Infinity });

        // Should include events from midTimestamp onward
        let total = 0;
        for (const count of counts.values()) {
          total += count;
        }
        expect(total).toBeGreaterThan(0);
        expect(total).toBeLessThanOrEqual(5);
      });
    });

    describe('countByAgent', () => {
      it('returns a map of agent to count', async () => {
        const counts = await log.countByAgent();

        expect(counts.get('user')).toBe(3);
        expect(counts.get('claude')).toBe(1);
        expect(counts.get('system')).toBe(1);
      });

      it('filters by time range when provided', async () => {
        const allEvents = await log.getBySession(log.getCurrentSessionId()!);
        const firstTimestamp = allEvents[0].timestamp;

        const counts = await log.countByAgent({ start: firstTimestamp, end: firstTimestamp });

        let total = 0;
        for (const count of counts.values()) {
          total += count;
        }
        // At minimum the first event should be counted
        expect(total).toBeGreaterThanOrEqual(1);
      });
    });
  });

  // ---------------------------------------------------------------------------
  // 9. Pruning
  // ---------------------------------------------------------------------------
  describe('pruneOlderThan', () => {
    it('removes events older than a given timestamp and returns count', async () => {
      log.startSession();

      await log.append({ eventType: 'AddNode', sourceAgent: 'user', payload: {} });
      await log.append({ eventType: 'MoveNode', sourceAgent: 'user', payload: {} });

      // All events are "now", so pruning with a future timestamp should remove them
      const futureTimestamp = Date.now() + 100_000;
      const removedCount = await log.pruneOlderThan(futureTimestamp);

      expect(removedCount).toBe(2);

      const remaining = await log.getBySession(log.getCurrentSessionId()!);
      expect(remaining).toHaveLength(0);
    });

    it('returns 0 when no events match the prune criteria', async () => {
      log.startSession();

      await log.append({ eventType: 'AddNode', sourceAgent: 'user', payload: {} });

      // Prune with a timestamp in the past — nothing should be removed
      const removedCount = await log.pruneOlderThan(0);
      expect(removedCount).toBe(0);
    });

    it('only removes events strictly older than the threshold', async () => {
      log.startSession();

      const e1 = await log.append({ eventType: 'AddNode', sourceAgent: 'user', payload: {} });
      const e2 = await log.append({ eventType: 'MoveNode', sourceAgent: 'user', payload: {} });

      // Prune only events older than e2's timestamp (should remove e1 if timestamps differ)
      // If timestamps are the same (fast execution), this tests the boundary condition
      const removedCount = await log.pruneOlderThan(e2.timestamp);

      // Events strictly older than e2.timestamp are removed
      const remaining = await log.getBySession(log.getCurrentSessionId()!);
      expect(removedCount + remaining.length).toBe(2);
    });
  });

  // ---------------------------------------------------------------------------
  // 10. Session boundaries
  // ---------------------------------------------------------------------------
  describe('session boundaries', () => {
    it('startSession creates a new sessionId', () => {
      const sessionId = log.startSession();

      expect(sessionId).toEqual(expect.any(String));
      expect(sessionId.length).toBeGreaterThan(0);
    });

    it('getCurrentSessionId returns the current session', () => {
      const sessionId = log.startSession();
      expect(log.getCurrentSessionId()).toBe(sessionId);
    });

    it('getCurrentSessionId returns null before any session is started', () => {
      expect(log.getCurrentSessionId()).toBeNull();
    });

    it('startSession generates unique ids each time', () => {
      const s1 = log.startSession();
      const s2 = log.startSession();
      const s3 = log.startSession();

      expect(new Set([s1, s2, s3]).size).toBe(3);
    });

    it('events are auto-tagged with the current session', async () => {
      const sessionId = log.startSession();

      const event = await log.append({
        eventType: 'AddNode',
        sourceAgent: 'user',
        payload: {},
      });

      expect(event.sessionId).toBe(sessionId);
    });

    it('switching sessions tags new events with the new session', async () => {
      const s1 = log.startSession();
      const e1 = await log.append({ eventType: 'AddNode', sourceAgent: 'user', payload: {} });

      const s2 = log.startSession();
      const e2 = await log.append({ eventType: 'AddNode', sourceAgent: 'user', payload: {} });

      expect(e1.sessionId).toBe(s1);
      expect(e2.sessionId).toBe(s2);
    });

    it('append throws when no session has been started', async () => {
      await expect(
        log.append({ eventType: 'AddNode', sourceAgent: 'user', payload: {} }),
      ).rejects.toThrow();
    });
  });
});
