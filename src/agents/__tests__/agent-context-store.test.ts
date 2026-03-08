import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  createAgentContextStore,
  type AgentContextStore,
  type AgentContext,
} from '~/agents/agent-context-store';

describe('agent-context-store', () => {
  let store: AgentContextStore;

  beforeEach(() => {
    store = createAgentContextStore();
  });

  describe('save and load', () => {
    it('saves and retrieves agent context', async () => {
      const context: AgentContext = {
        agentName: 'chat',
        lastOutputSummary: 'User was discussing migration fears',
        userPreferences: { prefersDiagrams: true },
        toolState: {},
        accumulatedKnowledge: { topicHistory: ['migration', 'django'] },
        version: 1,
        updatedAt: Date.now(),
      };

      await store.save(context);
      const loaded = await store.load('chat');

      expect(loaded).toBeDefined();
      expect(loaded!.lastOutputSummary).toBe(
        'User was discussing migration fears'
      );
      expect(loaded!.userPreferences).toEqual({ prefersDiagrams: true });
    });

    it('returns null for agents with no saved context', async () => {
      const loaded = await store.load('nonexistent');
      expect(loaded).toBeNull();
    });

    it('overwrites previous context on save', async () => {
      await store.save({
        agentName: 'chat',
        lastOutputSummary: 'first summary',
        userPreferences: {},
        toolState: {},
        accumulatedKnowledge: {},
        version: 1,
        updatedAt: Date.now(),
      });

      await store.save({
        agentName: 'chat',
        lastOutputSummary: 'second summary',
        userPreferences: {},
        toolState: {},
        accumulatedKnowledge: {},
        version: 2,
        updatedAt: Date.now(),
      });

      const loaded = await store.load('chat');
      expect(loaded!.lastOutputSummary).toBe('second summary');
      expect(loaded!.version).toBe(2);
    });
  });

  describe('versioning', () => {
    it('increments version on each save', async () => {
      await store.save({
        agentName: 'memory',
        lastOutputSummary: 'v1',
        userPreferences: {},
        toolState: {},
        accumulatedKnowledge: {},
        version: 1,
        updatedAt: Date.now(),
      });

      await store.save({
        agentName: 'memory',
        lastOutputSummary: 'v2',
        userPreferences: {},
        toolState: {},
        accumulatedKnowledge: {},
        version: 2,
        updatedAt: Date.now(),
      });

      const versions = await store.getVersionHistory('memory');
      expect(versions).toHaveLength(2);
      expect(versions[0].version).toBe(1);
      expect(versions[1].version).toBe(2);
    });

    it('rolls back to a previous version', async () => {
      await store.save({
        agentName: 'chat',
        lastOutputSummary: 'good context',
        userPreferences: {},
        toolState: {},
        accumulatedKnowledge: {},
        version: 1,
        updatedAt: Date.now(),
      });

      await store.save({
        agentName: 'chat',
        lastOutputSummary: 'drifted context',
        userPreferences: {},
        toolState: {},
        accumulatedKnowledge: {},
        version: 2,
        updatedAt: Date.now(),
      });

      await store.rollback('chat', 1);
      const loaded = await store.load('chat');
      expect(loaded!.lastOutputSummary).toBe('good context');
    });
  });

  describe('context budget', () => {
    it('reports context size in estimated tokens', async () => {
      await store.save({
        agentName: 'memory',
        lastOutputSummary: 'A'.repeat(1000),
        userPreferences: {},
        toolState: {},
        accumulatedKnowledge: { data: 'B'.repeat(2000) },
        version: 1,
        updatedAt: Date.now(),
      });

      const size = await store.estimateTokens('memory');
      expect(size).toBeGreaterThan(0);
    });

    it('flags when context exceeds budget', async () => {
      const maxTokens = 100;
      await store.save({
        agentName: 'memory',
        lastOutputSummary: 'A'.repeat(5000),
        userPreferences: {},
        toolState: {},
        accumulatedKnowledge: { data: 'B'.repeat(10000) },
        version: 1,
        updatedAt: Date.now(),
      });

      expect(await store.exceedsBudget('memory', maxTokens)).toBe(true);
    });
  });

  describe('clear', () => {
    it('clears context for a specific agent', async () => {
      await store.save({
        agentName: 'chat',
        lastOutputSummary: 'something',
        userPreferences: {},
        toolState: {},
        accumulatedKnowledge: {},
        version: 1,
        updatedAt: Date.now(),
      });

      await store.clear('chat');
      const loaded = await store.load('chat');
      expect(loaded).toBeNull();
    });

    it('clearAll removes all agent contexts', async () => {
      await store.save({
        agentName: 'chat',
        lastOutputSummary: 'a',
        userPreferences: {},
        toolState: {},
        accumulatedKnowledge: {},
        version: 1,
        updatedAt: Date.now(),
      });
      await store.save({
        agentName: 'memory',
        lastOutputSummary: 'b',
        userPreferences: {},
        toolState: {},
        accumulatedKnowledge: {},
        version: 1,
        updatedAt: Date.now(),
      });

      await store.clearAll();

      expect(await store.load('chat')).toBeNull();
      expect(await store.load('memory')).toBeNull();
    });
  });
});
