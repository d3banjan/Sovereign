export interface AgentContext {
  agentName: string;
  lastOutputSummary: string;
  userPreferences: Record<string, unknown>;
  toolState: Record<string, unknown>;
  accumulatedKnowledge: Record<string, unknown>;
  version: number;
  updatedAt: number;
}

export interface AgentContextStore {
  save(context: AgentContext): Promise<void>;
  load(agentName: string): Promise<AgentContext | null>;
  getVersionHistory(agentName: string): Promise<AgentContext[]>;
  rollback(agentName: string, version: number): Promise<void>;
  estimateTokens(agentName: string): Promise<number>;
  exceedsBudget(agentName: string, maxTokens: number): Promise<boolean>;
  clear(agentName: string): Promise<void>;
  clearAll(): Promise<void>;
}

export function createAgentContextStore(): AgentContextStore {
  // In-memory storage: agentName → version history (ordered by version)
  const history = new Map<string, AgentContext[]>();

  function clone(ctx: AgentContext): AgentContext {
    return JSON.parse(JSON.stringify(ctx));
  }

  return {
    async save(context: AgentContext): Promise<void> {
      const versions = history.get(context.agentName) ?? [];
      versions.push(clone(context));
      history.set(context.agentName, versions);
    },

    async load(agentName: string): Promise<AgentContext | null> {
      const versions = history.get(agentName);
      if (!versions || versions.length === 0) return null;
      return clone(versions[versions.length - 1]);
    },

    async getVersionHistory(agentName: string): Promise<AgentContext[]> {
      const versions = history.get(agentName);
      if (!versions) return [];
      return versions.map(clone);
    },

    async rollback(agentName: string, version: number): Promise<void> {
      const versions = history.get(agentName);
      if (!versions) throw new Error(`No context found for agent "${agentName}"`);

      const target = versions.find((v) => v.version === version);
      if (!target) throw new Error(`Version ${version} not found for agent "${agentName}"`);

      // Add the rolled-back version as the new current
      versions.push(clone(target));
    },

    async estimateTokens(agentName: string): Promise<number> {
      const versions = history.get(agentName);
      if (!versions || versions.length === 0) return 0;

      const current = versions[versions.length - 1];
      const serialized = JSON.stringify(current);
      // ~4 chars per token
      return Math.ceil(serialized.length / 4);
    },

    async exceedsBudget(agentName: string, maxTokens: number): Promise<boolean> {
      const tokens = await this.estimateTokens(agentName);
      return tokens > maxTokens;
    },

    async clear(agentName: string): Promise<void> {
      history.delete(agentName);
    },

    async clearAll(): Promise<void> {
      history.clear();
    },
  };
}
