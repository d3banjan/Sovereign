import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock dependencies before imports
vi.mock('~/services/claude', () => ({
  callClaude: vi.fn(),
}));

vi.mock('~/agents/agent-registry', () => ({
  createAgentRegistry: vi.fn(),
}));

import { createJudge, type Judge, type TaskManifest, type AgentTask } from '~/orchestrator/judge';
import { callClaude } from '~/services/claude';
import { createAgentRegistry } from '~/agents/agent-registry';
import type { AgentRegistry, AgentManifest } from '~/agents/agent-registry';

const mockCallClaude = vi.mocked(callClaude);
const mockCreateAgentRegistry = vi.mocked(createAgentRegistry);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeManifest(overrides: Partial<AgentManifest> = {}): AgentManifest {
  return {
    name: 'test-agent',
    description: 'A test agent',
    triggers: ['test'],
    model: 'haiku',
    costTier: 'low',
    alwaysWarm: false,
    ...overrides,
  };
}

function makeMockRegistry(manifests: AgentManifest[] = []): AgentRegistry {
  const store = new Map<string, AgentManifest>();
  for (const m of manifests) store.set(m.name, m);

  return {
    register: vi.fn((m: AgentManifest) => store.set(m.name, m)),
    unregister: vi.fn((name: string) => store.delete(name)),
    has: vi.fn((name: string) => store.has(name)),
    get: vi.fn((name: string) => store.get(name)),
    listAll: vi.fn(() => [...store.values()]),
    getAlwaysWarm: vi.fn(() => [...store.values()].filter((m) => m.alwaysWarm)),
    findByTriggers: vi.fn((triggers: string[]) => {
      const scored = [...store.values()]
        .map((m) => ({
          manifest: m,
          score: m.triggers.filter((t) => triggers.includes(t)).length,
        }))
        .filter((s) => s.score > 0)
        .sort((a, b) => b.score - a.score);
      return scored.map((s) => s.manifest);
    }),
    filterByCostTier: vi.fn((maxTier: string) => {
      const tierOrder = ['low', 'medium', 'high'];
      const maxIdx = tierOrder.indexOf(maxTier);
      return [...store.values()].filter(
        (m) => tierOrder.indexOf(m.costTier) <= maxIdx
      );
    }),
  } as unknown as AgentRegistry;
}

/** Build a standard LLM response for the judge that returns a valid TaskManifest JSON. */
function makeJudgeResponse(tasks: Partial<AgentTask>[]): string {
  const manifest: TaskManifest = {
    tasks: tasks.map((t, i) => ({
      agentName: t.agentName ?? 'chat',
      input: t.input ?? 'default input',
      context: t.context ?? {},
      priority: t.priority ?? i,
    })),
  };
  return JSON.stringify(manifest);
}

// ---------------------------------------------------------------------------
// Default registry used in most tests — covers the core agent set
// ---------------------------------------------------------------------------

function defaultManifests(): AgentManifest[] {
  return [
    makeManifest({
      name: 'chat',
      triggers: ['validate', 'feelings', 'emotion', 'talk', 'help'],
      costTier: 'low',
      alwaysWarm: true,
    }),
    makeManifest({
      name: 'diagrammer',
      triggers: ['causation', 'chain', 'because', 'why', 'relationship', 'map'],
      costTier: 'medium',
    }),
    makeManifest({
      name: 'memory',
      triggers: ['remember', 'past', 'search', 'recall', 'history', 'migration', 'fear'],
      costTier: 'low',
    }),
    makeManifest({
      name: 'emotion',
      triggers: ['scared', 'anxious', 'overwhelmed', 'tired', 'excited', 'fear', 'procrastinating'],
      costTier: 'low',
      alwaysWarm: true,
    }),
    makeManifest({
      name: 'layout',
      triggers: ['journal', 'explore', 'research', 'overwhelmed', 'show'],
      costTier: 'low',
    }),
  ];
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('judge', () => {
  let judge: Judge;
  let registry: AgentRegistry;

  beforeEach(() => {
    vi.clearAllMocks();
    registry = makeMockRegistry(defaultManifests());
    mockCreateAgentRegistry.mockReturnValue(registry);
    judge = createJudge({ registry });
  });

  // -----------------------------------------------------------------------
  // 1. Task decomposition
  // -----------------------------------------------------------------------
  describe('task decomposition', () => {
    it('decomposes a complex emotional input into tasks for multiple agents', async () => {
      const input =
        'I keep procrastinating on the migration project. I think I\'m scared of breaking something.';

      mockCallClaude.mockResolvedValueOnce(
        makeJudgeResponse([
          { agentName: 'chat', input: 'Validate the user\'s fear around procrastination.', priority: 0 },
          { agentName: 'diagrammer', input: 'Create a causal chain: procrastination -> fear -> breaking things.', priority: 1 },
          { agentName: 'memory', input: 'Search for entries related to migration and fear.', context: { searchTerms: ['migration', 'fear', 'procrastinating'] }, priority: 2 },
          { agentName: 'emotion', input: 'Classify emotional state from input.', priority: 3 },
          { agentName: 'layout', input: 'Switch to journaling split view.', context: { intent: 'journaling', mode: 'split' }, priority: 4 },
        ])
      );

      const manifest = await judge.evaluate({
        userInput: input,
        emotionSignals: { wpm: 4, backspaceRatio: 0.15 },
        canvasContext: { nodeCount: 3, recentTopics: ['work', 'deadlines'] },
      });

      expect(manifest.tasks).toHaveLength(5);

      const agentNames = manifest.tasks.map((t) => t.agentName);
      expect(agentNames).toContain('chat');
      expect(agentNames).toContain('diagrammer');
      expect(agentNames).toContain('memory');
      expect(agentNames).toContain('emotion');
      expect(agentNames).toContain('layout');
    });

    it('assigns priorities so chat (emotional validation) comes first', async () => {
      mockCallClaude.mockResolvedValueOnce(
        makeJudgeResponse([
          { agentName: 'chat', input: 'Validate emotion.', priority: 0 },
          { agentName: 'emotion', input: 'Classify.', priority: 1 },
          { agentName: 'memory', input: 'Search.', priority: 2 },
        ])
      );

      const manifest = await judge.evaluate({
        userInput: 'I feel stuck and scared.',
        emotionSignals: { wpm: 3, backspaceRatio: 0.2 },
        canvasContext: { nodeCount: 0, recentTopics: [] },
      });

      const chatTask = manifest.tasks.find((t) => t.agentName === 'chat');
      const otherTasks = manifest.tasks.filter((t) => t.agentName !== 'chat');

      expect(chatTask).toBeDefined();
      for (const task of otherTasks) {
        expect(chatTask!.priority).toBeLessThanOrEqual(task.priority);
      }
    });
  });

  // -----------------------------------------------------------------------
  // 2. Context control
  // -----------------------------------------------------------------------
  describe('context control', () => {
    it('memory agent task does NOT include full chat history', async () => {
      const chatHistory = [
        { role: 'user', content: 'Long conversation message one...' },
        { role: 'assistant', content: 'Long conversation response one...' },
        { role: 'user', content: 'Long conversation message two about migration...' },
      ];

      mockCallClaude.mockResolvedValueOnce(
        makeJudgeResponse([
          {
            agentName: 'chat',
            input: 'Continue conversation about migration fears.',
            context: { chatHistory },
            priority: 0,
          },
          {
            agentName: 'memory',
            input: 'Find entries about migration and fear.',
            context: { summary: 'User is anxious about a migration project.', searchTerms: ['migration', 'fear'] },
            priority: 1,
          },
          {
            agentName: 'diagrammer',
            input: 'Map: procrastination <- fear of breaking <- migration project.',
            context: { directive: 'causal-chain', nodes: ['procrastination', 'fear', 'migration'] },
            priority: 2,
          },
        ])
      );

      const manifest = await judge.evaluate({
        userInput: 'I keep procrastinating on the migration project.',
        emotionSignals: { wpm: 4, backspaceRatio: 0.1 },
        canvasContext: { nodeCount: 5, recentTopics: ['migration'] },
        chatHistory,
      });

      const memoryTask = manifest.tasks.find((t) => t.agentName === 'memory');
      expect(memoryTask).toBeDefined();
      // Memory agent should get summary + search terms, NOT full chat history
      expect(memoryTask!.context).not.toHaveProperty('chatHistory');
      expect(memoryTask!.context).toHaveProperty('searchTerms');
      expect(memoryTask!.context).toHaveProperty('summary');

      // Diagrammer should get structured directive, not raw conversation
      const diagrammerTask = manifest.tasks.find((t) => t.agentName === 'diagrammer');
      expect(diagrammerTask).toBeDefined();
      expect(diagrammerTask!.context).not.toHaveProperty('chatHistory');
      expect(diagrammerTask!.context).toHaveProperty('directive');

      // Only chat agent gets conversational context
      const chatTask = manifest.tasks.find((t) => t.agentName === 'chat');
      expect(chatTask).toBeDefined();
      expect(chatTask!.context).toHaveProperty('chatHistory');
    });
  });

  // -----------------------------------------------------------------------
  // 3. Agent selection from registry
  // -----------------------------------------------------------------------
  describe('agent selection from registry', () => {
    it('queries registry with triggers extracted from input', async () => {
      mockCallClaude.mockResolvedValueOnce(
        makeJudgeResponse([
          { agentName: 'chat', input: 'respond', priority: 0 },
        ])
      );

      await judge.evaluate({
        userInput: 'Why does this keep happening?',
        emotionSignals: { wpm: 5, backspaceRatio: 0.05 },
        canvasContext: { nodeCount: 2, recentTopics: [] },
      });

      // The judge should have queried the registry to find matching agents
      expect(registry.findByTriggers).toHaveBeenCalled();
    });

    it('falls back to default diagrammer when no specialized diagrammer matches', async () => {
      // Registry with only a specialized diagrammer that won't match
      const specializedRegistry = makeMockRegistry([
        makeManifest({
          name: 'chat',
          triggers: ['talk', 'help'],
          costTier: 'low',
          alwaysWarm: true,
        }),
        makeManifest({
          name: 'diagrammer.timeline',
          triggers: ['when', 'timeline', 'sequence'],
          costTier: 'medium',
        }),
        makeManifest({
          name: 'diagrammer',
          triggers: ['diagram', 'map', 'visualize'],
          costTier: 'medium',
        }),
      ]);

      const specializedJudge = createJudge({ registry: specializedRegistry });

      // Input about causation — won't match diagrammer.timeline triggers
      mockCallClaude.mockResolvedValueOnce(
        makeJudgeResponse([
          { agentName: 'chat', input: 'respond', priority: 0 },
          { agentName: 'diagrammer', input: 'Create a causal diagram.', priority: 1 },
        ])
      );

      const manifest = await specializedJudge.evaluate({
        userInput: 'Why did the server crash? I think it was because of the deploy.',
        emotionSignals: { wpm: 6, backspaceRatio: 0.08 },
        canvasContext: { nodeCount: 1, recentTopics: ['deploy'] },
      });

      // Should dispatch to the default diagrammer, not the timeline specialist
      const diagrammerTask = manifest.tasks.find((t) =>
        t.agentName.startsWith('diagrammer')
      );
      expect(diagrammerTask).toBeDefined();
      expect(diagrammerTask!.agentName).toBe('diagrammer');
    });
  });

  // -----------------------------------------------------------------------
  // 4. Cost-aware routing
  // -----------------------------------------------------------------------
  describe('cost-aware routing', () => {
    it('prefers lower cost_tier agents when budget is constrained', async () => {
      const costRegistry = makeMockRegistry([
        makeManifest({ name: 'chat', costTier: 'low', triggers: ['talk'], alwaysWarm: true }),
        makeManifest({ name: 'diagrammer.basic', costTier: 'low', triggers: ['diagram', 'map'] }),
        makeManifest({ name: 'diagrammer.advanced', costTier: 'high', triggers: ['diagram', 'map', 'deep'] }),
      ]);

      const budgetJudge = createJudge({ registry: costRegistry });

      mockCallClaude.mockResolvedValueOnce(
        makeJudgeResponse([
          { agentName: 'chat', input: 'respond', priority: 0 },
          { agentName: 'diagrammer.basic', input: 'Create a simple diagram.', priority: 1 },
        ])
      );

      const manifest = await budgetJudge.evaluate({
        userInput: 'Map out my project structure.',
        emotionSignals: { wpm: 5, backspaceRatio: 0.05 },
        canvasContext: { nodeCount: 0, recentTopics: [] },
        budget: 'low',
      });

      // The judge should consult filterByCostTier when budget is constrained
      expect(costRegistry.filterByCostTier).toHaveBeenCalledWith('low');

      // Tasks should only include low-cost agents
      for (const task of manifest.tasks) {
        const agentManifest = costRegistry.get(task.agentName);
        if (agentManifest) {
          expect(['low']).toContain(agentManifest.costTier);
        }
      }
    });

    it('uses best available agents when budget is unlimited', async () => {
      const costRegistry = makeMockRegistry([
        makeManifest({ name: 'chat', costTier: 'low', triggers: ['talk'], alwaysWarm: true }),
        makeManifest({ name: 'diagrammer.advanced', costTier: 'high', triggers: ['diagram', 'map', 'deep'] }),
      ]);

      const unlimitedJudge = createJudge({ registry: costRegistry });

      mockCallClaude.mockResolvedValueOnce(
        makeJudgeResponse([
          { agentName: 'chat', input: 'respond', priority: 0 },
          { agentName: 'diagrammer.advanced', input: 'Create an advanced diagram.', priority: 1 },
        ])
      );

      const manifest = await unlimitedJudge.evaluate({
        userInput: 'Map out my project in detail.',
        emotionSignals: { wpm: 5, backspaceRatio: 0.05 },
        canvasContext: { nodeCount: 0, recentTopics: [] },
        budget: 'unlimited',
      });

      // Should NOT have filtered by cost tier
      expect(costRegistry.filterByCostTier).not.toHaveBeenCalled();

      // Should include the expensive agent
      const advancedTask = manifest.tasks.find(
        (t) => t.agentName === 'diagrammer.advanced'
      );
      expect(advancedTask).toBeDefined();
    });
  });

  // -----------------------------------------------------------------------
  // 5. Layout inference
  // -----------------------------------------------------------------------
  describe('layout inference', () => {
    it('"I feel overwhelmed" -> journaling -> split mode', async () => {
      mockCallClaude.mockResolvedValueOnce(
        makeJudgeResponse([
          { agentName: 'chat', input: 'Validate overwhelm.', priority: 0 },
          { agentName: 'emotion', input: 'Classify: overwhelmed.', priority: 1 },
          {
            agentName: 'layout',
            input: 'Switch to journaling layout.',
            context: { intent: 'journaling', mode: 'split' },
            priority: 2,
          },
        ])
      );

      const manifest = await judge.evaluate({
        userInput: 'I feel overwhelmed.',
        emotionSignals: { wpm: 2, backspaceRatio: 0.3 },
        canvasContext: { nodeCount: 10, recentTopics: [] },
      });

      const layoutTask = manifest.tasks.find((t) => t.agentName === 'layout');
      expect(layoutTask).toBeDefined();
      expect(layoutTask!.context.intent).toBe('journaling');
      expect(layoutTask!.context.mode).toBe('split');
    });

    it('"How does TCP work?" -> research -> chat-primary', async () => {
      mockCallClaude.mockResolvedValueOnce(
        makeJudgeResponse([
          { agentName: 'chat', input: 'Explain TCP.', priority: 0 },
          {
            agentName: 'layout',
            input: 'Switch to research layout.',
            context: { intent: 'research', mode: 'chat-primary' },
            priority: 1,
          },
        ])
      );

      const manifest = await judge.evaluate({
        userInput: 'How does TCP work?',
        emotionSignals: { wpm: 7, backspaceRatio: 0.02 },
        canvasContext: { nodeCount: 0, recentTopics: [] },
      });

      const layoutTask = manifest.tasks.find((t) => t.agentName === 'layout');
      expect(layoutTask).toBeDefined();
      expect(layoutTask!.context.intent).toBe('research');
      expect(layoutTask!.context.mode).toBe('chat-primary');
    });

    it('"Show me my thoughts from last week" -> exploring -> canvas-primary', async () => {
      mockCallClaude.mockResolvedValueOnce(
        makeJudgeResponse([
          { agentName: 'memory', input: 'Retrieve thoughts from last week.', priority: 0 },
          {
            agentName: 'layout',
            input: 'Switch to exploration layout.',
            context: { intent: 'exploring', mode: 'canvas-primary' },
            priority: 1,
          },
        ])
      );

      const manifest = await judge.evaluate({
        userInput: 'Show me my thoughts from last week.',
        emotionSignals: { wpm: 6, backspaceRatio: 0.03 },
        canvasContext: { nodeCount: 20, recentTopics: ['reflection'] },
      });

      const layoutTask = manifest.tasks.find((t) => t.agentName === 'layout');
      expect(layoutTask).toBeDefined();
      expect(layoutTask!.context.intent).toBe('exploring');
      expect(layoutTask!.context.mode).toBe('canvas-primary');
    });
  });

  // -----------------------------------------------------------------------
  // 6. Minimal output
  // -----------------------------------------------------------------------
  describe('minimal output for trivial inputs', () => {
    it('"hi" dispatches only to chat agent', async () => {
      mockCallClaude.mockResolvedValueOnce(
        makeJudgeResponse([
          { agentName: 'chat', input: 'Greet the user.', priority: 0 },
        ])
      );

      const manifest = await judge.evaluate({
        userInput: 'hi',
        emotionSignals: { wpm: 10, backspaceRatio: 0 },
        canvasContext: { nodeCount: 0, recentTopics: [] },
      });

      expect(manifest.tasks).toHaveLength(1);
      expect(manifest.tasks[0].agentName).toBe('chat');
    });

    it('"thanks" dispatches only to chat agent', async () => {
      mockCallClaude.mockResolvedValueOnce(
        makeJudgeResponse([
          { agentName: 'chat', input: 'Acknowledge thanks.', priority: 0 },
        ])
      );

      const manifest = await judge.evaluate({
        userInput: 'thanks',
        emotionSignals: { wpm: 8, backspaceRatio: 0 },
        canvasContext: { nodeCount: 5, recentTopics: ['work'] },
      });

      expect(manifest.tasks).toHaveLength(1);
      expect(manifest.tasks[0].agentName).toBe('chat');
    });

    it('does not dispatch diagrammer or memory for short trivial inputs', async () => {
      mockCallClaude.mockResolvedValueOnce(
        makeJudgeResponse([
          { agentName: 'chat', input: 'Respond to greeting.', priority: 0 },
        ])
      );

      const manifest = await judge.evaluate({
        userInput: 'hey there',
        emotionSignals: { wpm: 9, backspaceRatio: 0 },
        canvasContext: { nodeCount: 0, recentTopics: [] },
      });

      const agentNames = manifest.tasks.map((t) => t.agentName);
      expect(agentNames).not.toContain('diagrammer');
      expect(agentNames).not.toContain('memory');
    });
  });

  // -----------------------------------------------------------------------
  // 7. Error handling
  // -----------------------------------------------------------------------
  describe('error handling', () => {
    it('throws when the LLM call fails (never swallows errors)', async () => {
      mockCallClaude.mockRejectedValueOnce(new Error('API rate limit exceeded'));

      await expect(
        judge.evaluate({
          userInput: 'I feel terrible today.',
          emotionSignals: { wpm: 3, backspaceRatio: 0.2 },
          canvasContext: { nodeCount: 0, recentTopics: [] },
        })
      ).rejects.toThrow('API rate limit exceeded');
    });

    it('throws on network failure', async () => {
      mockCallClaude.mockRejectedValueOnce(new Error('Network error'));

      await expect(
        judge.evaluate({
          userInput: 'test',
          emotionSignals: { wpm: 5, backspaceRatio: 0 },
          canvasContext: { nodeCount: 0, recentTopics: [] },
        })
      ).rejects.toThrow('Network error');
    });

    it('falls back to chat-only manifest when response is unparseable JSON', async () => {
      mockCallClaude.mockResolvedValueOnce(
        'I think you should talk to someone about this.'
      );

      const manifest = await judge.evaluate({
        userInput: 'I feel lost.',
        emotionSignals: { wpm: 2, backspaceRatio: 0.25 },
        canvasContext: { nodeCount: 0, recentTopics: [] },
      });

      // Should fall back to default: chat agent only
      expect(manifest.tasks).toHaveLength(1);
      expect(manifest.tasks[0].agentName).toBe('chat');
    });

    it('falls back to chat-only manifest when response has invalid structure', async () => {
      mockCallClaude.mockResolvedValueOnce(
        JSON.stringify({ wrongKey: 'not a valid manifest' })
      );

      const manifest = await judge.evaluate({
        userInput: 'Something random.',
        emotionSignals: { wpm: 5, backspaceRatio: 0.05 },
        canvasContext: { nodeCount: 0, recentTopics: [] },
      });

      expect(manifest.tasks).toHaveLength(1);
      expect(manifest.tasks[0].agentName).toBe('chat');
    });

    it('falls back to chat-only when LLM returns markdown-wrapped JSON that is still invalid', async () => {
      mockCallClaude.mockResolvedValueOnce(
        '```json\n{ broken json ]\n```'
      );

      const manifest = await judge.evaluate({
        userInput: 'Help me.',
        emotionSignals: { wpm: 4, backspaceRatio: 0.1 },
        canvasContext: { nodeCount: 0, recentTopics: [] },
      });

      expect(manifest.tasks).toHaveLength(1);
      expect(manifest.tasks[0].agentName).toBe('chat');
    });
  });

  // -----------------------------------------------------------------------
  // Structural invariants
  // -----------------------------------------------------------------------
  describe('structural invariants', () => {
    it('every AgentTask has required fields', async () => {
      mockCallClaude.mockResolvedValueOnce(
        makeJudgeResponse([
          { agentName: 'chat', input: 'respond', context: { tone: 'warm' }, priority: 0 },
          { agentName: 'emotion', input: 'classify', context: {}, priority: 1 },
        ])
      );

      const manifest = await judge.evaluate({
        userInput: 'I had a good day.',
        emotionSignals: { wpm: 6, backspaceRatio: 0.03 },
        canvasContext: { nodeCount: 2, recentTopics: [] },
      });

      for (const task of manifest.tasks) {
        expect(task).toHaveProperty('agentName');
        expect(task).toHaveProperty('input');
        expect(task).toHaveProperty('context');
        expect(task).toHaveProperty('priority');
        expect(typeof task.agentName).toBe('string');
        expect(typeof task.input).toBe('string');
        expect(typeof task.context).toBe('object');
        expect(typeof task.priority).toBe('number');
      }
    });

    it('passes emotional signals and canvas context to the LLM prompt', async () => {
      mockCallClaude.mockResolvedValueOnce(
        makeJudgeResponse([
          { agentName: 'chat', input: 'respond', priority: 0 },
        ])
      );

      await judge.evaluate({
        userInput: 'I need to focus.',
        emotionSignals: { wpm: 8.5, backspaceRatio: 0.02 },
        canvasContext: { nodeCount: 12, recentTopics: ['productivity', 'focus'] },
      });

      // The judge should pass context to the LLM
      expect(mockCallClaude).toHaveBeenCalledTimes(1);
      const promptArg = mockCallClaude.mock.calls[0][2];
      // The prompt should include the user input and contextual signals
      expect(promptArg).toContain('I need to focus');
    });
  });
});
