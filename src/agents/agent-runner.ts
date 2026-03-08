import { callClaude } from '~/services/claude';
import type { CanvasEvent } from '~/orchestrator/event-protocol';

export interface AgentModule {
  name: string;
  systemPrompt: string;
  model: string;
  temperature: number;
  maxTokens: number;
  outputSchema: Record<string, unknown>;
  parseResponse: (raw: string) => CanvasEvent[];
}

export interface AgentTask {
  agentName: string;
  input: string;
  context: Record<string, unknown>;
  apiKey: string;
}

interface LoadedAgent {
  module: AgentModule;
  lastUsed: number;
}

export interface AgentRunner {
  loadAgent(module: AgentModule): void;
  isLoaded(name: string): boolean;
  loadedCount(): number;
  setTTL(ms: number): void;
  evictStale(): void;
  dispatch(task: AgentTask): Promise<CanvasEvent[]>;
}

export function createAgentRunner(): AgentRunner {
  const agents = new Map<string, LoadedAgent>();
  let ttlMs = 5 * 60 * 1000; // default 5 minutes

  return {
    loadAgent(module: AgentModule): void {
      agents.set(module.name, {
        module,
        lastUsed: Date.now(),
      });
    },

    isLoaded(name: string): boolean {
      return agents.has(name);
    },

    loadedCount(): number {
      return agents.size;
    },

    setTTL(ms: number): void {
      ttlMs = ms;
    },

    evictStale(): void {
      const now = Date.now();
      for (const [name, agent] of agents) {
        if (now - agent.lastUsed > ttlMs) {
          agents.delete(name);
        }
      }
    },

    async dispatch(task: AgentTask): Promise<CanvasEvent[]> {
      const loaded = agents.get(task.agentName);
      if (!loaded) {
        throw new Error(`Agent "${task.agentName}" not loaded`);
      }

      // Reset TTL
      loaded.lastUsed = Date.now();

      // Build user prompt with context
      const contextParts: string[] = [];
      for (const [key, value] of Object.entries(task.context)) {
        if (typeof value === 'string') {
          contextParts.push(`${key}: ${value}`);
        } else {
          contextParts.push(`${key}: ${JSON.stringify(value)}`);
        }
      }

      const userPrompt = contextParts.length > 0
        ? `Context:\n${contextParts.join('\n')}\n\nUser input: ${task.input}`
        : task.input;

      const raw = await callClaude(
        task.apiKey,
        loaded.module.systemPrompt,
        userPrompt,
        loaded.module.maxTokens,
        loaded.module.model,
      );

      return loaded.module.parseResponse(raw);
    },
  };
}
