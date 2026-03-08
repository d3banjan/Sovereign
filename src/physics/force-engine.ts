import type { EmotionState } from '~/types';

export interface PhysicsNode {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  pinned: boolean;
}

export interface PhysicsEdge {
  fromId: string;
  toId: string;
  strength: number;
}

export interface PhysicsConfig {
  dampingRatio: number;
  dampingCoeff: number;
  repulsionK: number;
  attractionK: number;
  restLength: number;
  centeringForce: number;
  stabilityThreshold: number;
}

const DEFAULT_CONFIG: PhysicsConfig = {
  dampingRatio: 0.9,
  dampingCoeff: 0.3,
  repulsionK: 0.000005,
  attractionK: 0.005,
  restLength: 150,
  centeringForce: 0.0005,
  stabilityThreshold: 0.1,
};

const EMOTION_DAMPING: Record<EmotionState, number> = {
  neutral: 0.9,
  exhausted: 1.2,
  anxious: 1.0,
  hyperfocused: 0.7,
};

export interface ForceEngine {
  setNodes(nodes: PhysicsNode[]): void;
  getNodes(): PhysicsNode[];
  addNode(node: PhysicsNode): void;
  setEdges(edges: PhysicsEdge[]): void;
  addEdge(edge: PhysicsEdge): void;
  removeEdge(fromId: string, toId: string): void;
  updateEdgeStrength(fromId: string, toId: string, strength: number): void;
  setConfig(config: Partial<PhysicsConfig>): void;
  getEffectiveConfig(): PhysicsConfig;
  setEmotionState(emotion: EmotionState): void;
  setViewportCenter(x: number, y: number): void;
  tick(): void;
  isStable(): boolean;
}

export function createForceEngine(): ForceEngine {
  let nodes: PhysicsNode[] = [];
  let edges: PhysicsEdge[] = [];
  let userConfig: Partial<PhysicsConfig> = {};
  let emotionState: EmotionState = 'neutral';
  let viewportCenterX = 0;
  let viewportCenterY = 0;
  let viewportCenterSet = false;
  let stable = false;

  function getEffectiveConfig(): PhysicsConfig {
    return {
      ...DEFAULT_CONFIG,
      ...userConfig,
      dampingRatio: userConfig.dampingRatio ?? EMOTION_DAMPING[emotionState],
    };
  }

  function nodeArea(n: PhysicsNode): number {
    return n.width * n.height;
  }

  function tick(): void {
    const config = getEffectiveConfig();
    const forces = new Map<string, { fx: number; fy: number }>();

    for (const n of nodes) {
      forces.set(n.id, { fx: 0, fy: 0 });
    }

    // Repulsion: Coulomb-like between all pairs
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i];
        const b = nodes[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 1) {
          dist = 1;
          dx = 1;
          dy = 0;
        }

        const areaProduct = nodeArea(a) * nodeArea(b);
        const force = config.repulsionK * areaProduct / (dist * dist);

        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;

        const fa = forces.get(a.id)!;
        const fb = forces.get(b.id)!;
        fa.fx -= fx;
        fa.fy -= fy;
        fb.fx += fx;
        fb.fy += fy;
      }
    }

    // Attraction: spring force along edges
    const nodeMap = new Map<string, PhysicsNode>();
    for (const n of nodes) {
      nodeMap.set(n.id, n);
    }

    for (const edge of edges) {
      const a = nodeMap.get(edge.fromId);
      const b = nodeMap.get(edge.toId);
      if (!a || !b) continue;

      let dx = b.x - a.x;
      let dy = b.y - a.y;
      let dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < 1) {
        dist = 1;
        dx = 1;
        dy = 0;
      }

      const displacement = dist - config.restLength;
      const force = config.attractionK * edge.strength * displacement;

      const fx = (dx / dist) * force;
      const fy = (dy / dist) * force;

      const fa = forces.get(a.id)!;
      const fb = forces.get(b.id)!;
      fa.fx += fx;
      fa.fy += fy;
      fb.fx -= fx;
      fb.fy -= fy;
    }

    // Centering force (only when viewport center has been explicitly set)
    if (viewportCenterSet) {
      for (const n of nodes) {
        const dx = viewportCenterX - n.x;
        const dy = viewportCenterY - n.y;
        const f = forces.get(n.id)!;
        f.fx += dx * config.centeringForce;
        f.fy += dy * config.centeringForce;
      }
    }

    // Apply forces and damping
    const damping = 1 - config.dampingRatio * config.dampingCoeff;

    for (const n of nodes) {
      if (n.pinned) {
        n.vx = 0;
        n.vy = 0;
        continue;
      }

      const f = forces.get(n.id)!;
      n.vx += f.fx;
      n.vy += f.fy;

      n.vx *= damping;
      n.vy *= damping;

      n.x += n.vx;
      n.y += n.vy;
    }

    // Check stability
    stable = nodes.every(
      (n) =>
        Math.abs(n.vx) < config.stabilityThreshold &&
        Math.abs(n.vy) < config.stabilityThreshold
    );
  }

  return {
    setNodes(newNodes: PhysicsNode[]) {
      nodes = newNodes.map((n) => ({ ...n }));
      stable = false;
    },

    getNodes() {
      return nodes.map((n) => ({ ...n }));
    },

    addNode(node: PhysicsNode) {
      nodes.push({ ...node });
      stable = false;
    },

    setEdges(newEdges: PhysicsEdge[]) {
      edges = newEdges.map((e) => ({ ...e }));
      stable = false;
    },

    addEdge(edge: PhysicsEdge) {
      edges.push({ ...edge });
      stable = false;
    },

    removeEdge(fromId: string, toId: string) {
      edges = edges.filter((e) => !(e.fromId === fromId && e.toId === toId));
      stable = false;
    },

    updateEdgeStrength(fromId: string, toId: string, strength: number) {
      const edge = edges.find((e) => e.fromId === fromId && e.toId === toId);
      if (!edge) {
        throw new Error(`Edge ${fromId} -> ${toId} not found`);
      }
      edge.strength = strength;
      stable = false;
    },

    setConfig(config: Partial<PhysicsConfig>) {
      userConfig = { ...userConfig, ...config };
    },

    getEffectiveConfig,

    setEmotionState(emotion: EmotionState) {
      emotionState = emotion;
    },

    setViewportCenter(x: number, y: number) {
      viewportCenterX = x;
      viewportCenterY = y;
      viewportCenterSet = true;
    },

    tick,

    isStable() {
      return stable;
    },
  };
}
