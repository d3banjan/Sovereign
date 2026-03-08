export type CostTier = 'low' | 'medium' | 'high';

export interface AgentManifest {
  name: string;
  description: string;
  triggers: string[];
  model: string;
  costTier: CostTier;
  alwaysWarm: boolean;
}

export interface AgentRegistry {
  register(manifest: AgentManifest): void;
  unregister(name: string): void;
  has(name: string): boolean;
  get(name: string): AgentManifest | undefined;
  listAll(): AgentManifest[];
  findByTriggers(triggers: string[]): AgentManifest[];
  filterByCostTier(maxTier: CostTier): AgentManifest[];
  getAlwaysWarm(): AgentManifest[];
}

const TIER_ORDER: Record<CostTier, number> = {
  low: 0,
  medium: 1,
  high: 2,
};

export function createAgentRegistry(): AgentRegistry {
  const agents = new Map<string, AgentManifest>();

  return {
    register(manifest: AgentManifest): void {
      if (agents.has(manifest.name)) {
        throw new Error(`Agent "${manifest.name}" already registered`);
      }
      agents.set(manifest.name, { ...manifest });
    },

    unregister(name: string): void {
      agents.delete(name);
    },

    has(name: string): boolean {
      return agents.has(name);
    },

    get(name: string): AgentManifest | undefined {
      const m = agents.get(name);
      return m ? { ...m } : undefined;
    },

    listAll(): AgentManifest[] {
      return [...agents.values()].map((m) => ({ ...m }));
    },

    findByTriggers(triggers: string[]): AgentManifest[] {
      const triggerSet = new Set(triggers);
      const scored: { manifest: AgentManifest; score: number }[] = [];

      for (const manifest of agents.values()) {
        const score = manifest.triggers.filter((t) => triggerSet.has(t)).length;
        if (score > 0) {
          scored.push({ manifest: { ...manifest }, score });
        }
      }

      return scored
        .sort((a, b) => b.score - a.score)
        .map((s) => s.manifest);
    },

    filterByCostTier(maxTier: CostTier): AgentManifest[] {
      const maxLevel = TIER_ORDER[maxTier];
      return [...agents.values()]
        .filter((m) => TIER_ORDER[m.costTier] <= maxLevel)
        .map((m) => ({ ...m }));
    },

    getAlwaysWarm(): AgentManifest[] {
      return [...agents.values()]
        .filter((m) => m.alwaysWarm)
        .map((m) => ({ ...m }));
    },
  };
}
