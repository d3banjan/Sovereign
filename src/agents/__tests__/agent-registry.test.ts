import { describe, it, expect, beforeEach } from 'vitest';
import {
  createAgentRegistry,
  type AgentRegistry,
  type AgentManifest,
} from '~/agents/agent-registry';

function makeManifest(overrides: Partial<AgentManifest> = {}): AgentManifest {
  return {
    name: 'test-agent',
    description: 'A test agent',
    triggers: ['test', 'example'],
    model: 'haiku',
    costTier: 'low',
    alwaysWarm: false,
    ...overrides,
  };
}

describe('agent-registry', () => {
  let registry: AgentRegistry;

  beforeEach(() => {
    registry = createAgentRegistry();
  });

  describe('registration', () => {
    it('registers an agent manifest', () => {
      registry.register(makeManifest({ name: 'chat' }));
      expect(registry.has('chat')).toBe(true);
    });

    it('lists all registered agents', () => {
      registry.register(makeManifest({ name: 'chat' }));
      registry.register(makeManifest({ name: 'diagrammer' }));
      registry.register(makeManifest({ name: 'memory' }));

      const all = registry.listAll();
      expect(all).toHaveLength(3);
      expect(all.map((a) => a.name)).toContain('chat');
      expect(all.map((a) => a.name)).toContain('diagrammer');
      expect(all.map((a) => a.name)).toContain('memory');
    });

    it('rejects duplicate names', () => {
      registry.register(makeManifest({ name: 'chat' }));
      expect(() => registry.register(makeManifest({ name: 'chat' }))).toThrow(
        /already registered/
      );
    });

    it('unregisters an agent', () => {
      registry.register(makeManifest({ name: 'chat' }));
      registry.unregister('chat');
      expect(registry.has('chat')).toBe(false);
    });
  });

  describe('trigger matching', () => {
    it('matches agents by trigger keywords', () => {
      registry.register(
        makeManifest({
          name: 'diagrammer.causal',
          triggers: ['causation', 'root-cause', 'why', 'because'],
        })
      );
      registry.register(
        makeManifest({
          name: 'diagrammer.timeline',
          triggers: ['when', 'timeline', 'sequence', 'first', 'then'],
        })
      );

      const matches = registry.findByTriggers(['why', 'causation']);
      expect(matches.map((m) => m.name)).toContain('diagrammer.causal');
      expect(matches.map((m) => m.name)).not.toContain('diagrammer.timeline');
    });

    it('ranks agents by number of matching triggers', () => {
      registry.register(
        makeManifest({
          name: 'agent-a',
          triggers: ['research', 'explain', 'how'],
        })
      );
      registry.register(
        makeManifest({
          name: 'agent-b',
          triggers: ['research', 'deep', 'compare'],
        })
      );

      const matches = registry.findByTriggers(['research', 'explain']);
      // agent-a matches 2 triggers, agent-b matches 1
      expect(matches[0].name).toBe('agent-a');
    });

    it('returns empty array when no triggers match', () => {
      registry.register(
        makeManifest({ name: 'chat', triggers: ['validate', 'feelings'] })
      );

      const matches = registry.findByTriggers(['quantum', 'physics']);
      expect(matches).toHaveLength(0);
    });
  });

  describe('cost tier filtering', () => {
    it('filters by cost tier', () => {
      registry.register(
        makeManifest({ name: 'cheap', costTier: 'low', model: 'haiku' })
      );
      registry.register(
        makeManifest({ name: 'medium', costTier: 'medium', model: 'sonnet' })
      );
      registry.register(
        makeManifest({ name: 'expensive', costTier: 'high', model: 'opus' })
      );

      const affordable = registry.filterByCostTier('medium');
      expect(affordable.map((a) => a.name)).toContain('cheap');
      expect(affordable.map((a) => a.name)).toContain('medium');
      expect(affordable.map((a) => a.name)).not.toContain('expensive');
    });
  });

  describe('always-warm agents', () => {
    it('identifies agents that should always be loaded', () => {
      registry.register(
        makeManifest({ name: 'chat', alwaysWarm: true })
      );
      registry.register(
        makeManifest({ name: 'emotion', alwaysWarm: true })
      );
      registry.register(
        makeManifest({ name: 'research.deep', alwaysWarm: false })
      );

      const warm = registry.getAlwaysWarm();
      expect(warm.map((a) => a.name)).toContain('chat');
      expect(warm.map((a) => a.name)).toContain('emotion');
      expect(warm.map((a) => a.name)).not.toContain('research.deep');
    });
  });

  describe('manifest retrieval', () => {
    it('gets manifest by name', () => {
      registry.register(
        makeManifest({
          name: 'diagrammer',
          model: 'sonnet',
          costTier: 'medium',
        })
      );

      const manifest = registry.get('diagrammer');
      expect(manifest).toBeDefined();
      expect(manifest!.model).toBe('sonnet');
    });

    it('returns undefined for unknown agent', () => {
      expect(registry.get('nonexistent')).toBeUndefined();
    });
  });
});
