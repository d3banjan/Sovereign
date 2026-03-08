import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  createAgentRunner,
  type AgentRunner,
  type AgentModule,
  type AgentTask,
} from '~/agents/agent-runner';
import type { CanvasEvent } from '~/orchestrator/event-protocol';

// Mock the LLM call layer
vi.mock('~/services/claude', () => ({
  callClaude: vi.fn(),
}));

import { callClaude } from '~/services/claude';
const mockCallClaude = vi.mocked(callClaude);

function makeChatAgent(): AgentModule {
  return {
    name: 'chat',
    systemPrompt:
      'You are a warm, validating chat agent. Respond with JSON: {text, tone}.',
    model: 'claude-haiku-4-5-20251001',
    temperature: 0.7,
    maxTokens: 500,
    outputSchema: {
      type: 'chat',
      fields: ['text', 'tone'],
    },
    parseResponse: (raw: string): CanvasEvent[] => {
      const parsed = JSON.parse(raw);
      return [
        {
          id: crypto.randomUUID(),
          type: 'ChatMessage' as const,
          sourceAgent: 'chat',
          timestamp: Date.now(),
          payload: {
            text: parsed.text,
            tone: parsed.tone,
          },
        } as unknown as CanvasEvent,
      ];
    },
  };
}

describe('agent-runner', () => {
  let runner: AgentRunner;

  beforeEach(() => {
    vi.clearAllMocks();
    runner = createAgentRunner();
  });

  describe('loading agents', () => {
    it('loads an agent module', () => {
      runner.loadAgent(makeChatAgent());
      expect(runner.isLoaded('chat')).toBe(true);
    });

    it('tracks loaded agent count', () => {
      runner.loadAgent(makeChatAgent());
      runner.loadAgent({ ...makeChatAgent(), name: 'diagrammer' });
      expect(runner.loadedCount()).toBe(2);
    });

    it('evicts agent after TTL', async () => {
      runner.loadAgent(makeChatAgent());
      runner.setTTL(50); // 50ms for test

      await new Promise((r) => setTimeout(r, 100));
      runner.evictStale();

      expect(runner.isLoaded('chat')).toBe(false);
    });

    it('resets TTL on dispatch', async () => {
      mockCallClaude.mockResolvedValue('{"text": "ok", "tone": "neutral"}');

      runner.loadAgent(makeChatAgent());
      runner.setTTL(200);

      // Dispatch refreshes the timer
      await runner.dispatch({
        agentName: 'chat',
        input: 'hello',
        context: {},
        apiKey: 'test-key',
      });

      // Wait less than TTL
      await new Promise((r) => setTimeout(r, 50));
      runner.evictStale();

      expect(runner.isLoaded('chat')).toBe(true);
    });
  });

  describe('dispatching tasks', () => {
    it('dispatches a task and returns events', async () => {
      mockCallClaude.mockResolvedValue(
        '{"text": "That sounds tough.", "tone": "validating"}'
      );

      runner.loadAgent(makeChatAgent());

      const events = await runner.dispatch({
        agentName: 'chat',
        input: 'I feel overwhelmed',
        context: { emotion: 'anxious' },
        apiKey: 'test-key',
      });

      expect(events).toHaveLength(1);
      expect((events[0] as any).type).toBe('ChatMessage');
    });

    it('throws if agent is not loaded', async () => {
      await expect(
        runner.dispatch({
          agentName: 'nonexistent',
          input: 'hello',
          context: {},
          apiKey: 'test-key',
        })
      ).rejects.toThrow(/not loaded/);
    });

    it('passes agent system prompt and model to LLM call', async () => {
      mockCallClaude.mockResolvedValue('{"text": "hi", "tone": "neutral"}');

      runner.loadAgent(makeChatAgent());
      await runner.dispatch({
        agentName: 'chat',
        input: 'test',
        context: {},
        apiKey: 'my-key',
      });

      expect(mockCallClaude).toHaveBeenCalledWith(
        'my-key',
        expect.stringContaining('warm, validating'),
        expect.any(String),
        500,
        'claude-haiku-4-5-20251001'
      );
    });

    it('includes agent context in the prompt when available', async () => {
      mockCallClaude.mockResolvedValue('{"text": "hi", "tone": "neutral"}');

      runner.loadAgent(makeChatAgent());
      await runner.dispatch({
        agentName: 'chat',
        input: 'test',
        context: {
          previousContext:
            'User was discussing migration fears last session.',
        },
        apiKey: 'test-key',
      });

      const userPrompt = mockCallClaude.mock.calls[0][2];
      expect(userPrompt).toContain('migration fears');
    });
  });

  describe('error handling', () => {
    it('surfaces LLM errors (never swallows)', async () => {
      mockCallClaude.mockRejectedValue(new Error('API rate limited'));

      runner.loadAgent(makeChatAgent());

      await expect(
        runner.dispatch({
          agentName: 'chat',
          input: 'test',
          context: {},
          apiKey: 'test-key',
        })
      ).rejects.toThrow('API rate limited');
    });

    it('surfaces parse errors when LLM returns invalid output', async () => {
      mockCallClaude.mockResolvedValue('not valid json at all');

      runner.loadAgent(makeChatAgent());

      await expect(
        runner.dispatch({
          agentName: 'chat',
          input: 'test',
          context: {},
          apiKey: 'test-key',
        })
      ).rejects.toThrow();
    });
  });

  describe('concurrent dispatch', () => {
    it('runs multiple agents in parallel', async () => {
      mockCallClaude.mockResolvedValue('{"text": "hi", "tone": "neutral"}');

      runner.loadAgent(makeChatAgent());
      runner.loadAgent({
        ...makeChatAgent(),
        name: 'diagrammer',
        systemPrompt: 'You are a diagrammer.',
      });

      const results = await Promise.all([
        runner.dispatch({
          agentName: 'chat',
          input: 'hello',
          context: {},
          apiKey: 'key',
        }),
        runner.dispatch({
          agentName: 'diagrammer',
          input: 'hello',
          context: {},
          apiKey: 'key',
        }),
      ]);

      expect(results).toHaveLength(2);
      expect(results[0]).toHaveLength(1);
      expect(results[1]).toHaveLength(1);
    });
  });
});
