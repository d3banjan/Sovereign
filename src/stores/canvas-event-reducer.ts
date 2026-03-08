import type { CanvasEvent } from '~/orchestrator/event-protocol';

// ── State types ─────────────────────────────────────────────────────

export interface ReducerNode {
  id: string;
  text: string;
  x: number;
  y: number;
  nodeType: string;
  opacity: number;
  sourceTimestamp?: number;
  vaultPath?: string;
}

export interface ReducerEdge {
  id: string;
  fromNodeId: string;
  toNodeId: string;
  strength: number;
  edgeType?: string;
  label?: string;
}

export interface LayoutOverride {
  fromLayout: string;
  toLayout: string;
  durationMs: number;
}

export interface CanvasReducerState {
  nodes: ReducerNode[];
  edges: ReducerEdge[];
  layoutOverride: LayoutOverride | undefined;
}

// ── Interface ───────────────────────────────────────────────────────

export interface CanvasEventReducer {
  apply(event: CanvasEvent): void;
  applyBatch(events: CanvasEvent[]): void;
  getState(): CanvasReducerState;
}

// ── Implementation ──────────────────────────────────────────────────

function cloneState(state: CanvasReducerState): CanvasReducerState {
  return {
    nodes: state.nodes.map((n) => ({ ...n })),
    edges: state.edges.map((e) => ({ ...e })),
    layoutOverride: state.layoutOverride ? { ...state.layoutOverride } : undefined,
  };
}

function applyEvent(state: CanvasReducerState, event: CanvasEvent): void {
  switch (event.type) {
    case 'AddNode': {
      const p = event.payload as {
        nodeId: string;
        text: string;
        x: number;
        y: number;
        nodeType: string;
      };
      // Idempotent: skip if node already exists
      if (state.nodes.some((n) => n.id === p.nodeId)) return;
      state.nodes.push({
        id: p.nodeId,
        text: p.text,
        x: p.x,
        y: p.y,
        nodeType: p.nodeType,
        opacity: 0,
      });
      break;
    }

    case 'RemoveNode': {
      const p = event.payload as { nodeId: string };
      const idx = state.nodes.findIndex((n) => n.id === p.nodeId);
      if (idx === -1) return; // no-op
      state.nodes.splice(idx, 1);
      state.edges = state.edges.filter(
        (e) => e.fromNodeId !== p.nodeId && e.toNodeId !== p.nodeId,
      );
      break;
    }

    case 'AddEdge': {
      const p = event.payload as {
        edgeId: string;
        fromNodeId: string;
        toNodeId: string;
        strength: number;
        edgeType?: string;
        label?: string;
      };
      // Idempotent
      if (state.edges.some((e) => e.id === p.edgeId)) return;
      // Validate nodes exist
      if (!state.nodes.some((n) => n.id === p.fromNodeId)) {
        throw new Error(`AddEdge: fromNodeId '${p.fromNodeId}' not found`);
      }
      if (!state.nodes.some((n) => n.id === p.toNodeId)) {
        throw new Error(`AddEdge: toNodeId '${p.toNodeId}' not found`);
      }
      state.edges.push({
        id: p.edgeId,
        fromNodeId: p.fromNodeId,
        toNodeId: p.toNodeId,
        strength: p.strength,
        edgeType: p.edgeType,
        label: p.label,
      });
      break;
    }

    case 'SurfaceMemory': {
      const p = event.payload as {
        nodeId: string;
        text: string;
        relevance: number;
        fadeInMs: number;
        sourceTimestamp: number;
        vaultPath: string;
      };
      // Deduplicate by sourceTimestamp
      if (state.nodes.some((n) => n.sourceTimestamp === p.sourceTimestamp)) return;
      state.nodes.push({
        id: p.nodeId,
        text: p.text,
        x: 0,
        y: 0,
        nodeType: 'memory',
        opacity: 0.6,
        sourceTimestamp: p.sourceTimestamp,
        vaultPath: p.vaultPath,
      });
      break;
    }

    case 'ReplaceConnection': {
      const p = event.payload as {
        replacesEventId: string;
        oldEdgeId: string;
        newEdge: {
          edgeId: string;
          fromNodeId: string;
          toNodeId: string;
          strength: number;
          edgeType?: string;
        };
      };
      // Remove old edge if it exists (no error if missing)
      state.edges = state.edges.filter((e) => e.id !== p.oldEdgeId);
      // Add new edge (idempotent)
      if (!state.edges.some((e) => e.id === p.newEdge.edgeId)) {
        state.edges.push({
          id: p.newEdge.edgeId,
          fromNodeId: p.newEdge.fromNodeId,
          toNodeId: p.newEdge.toNodeId,
          strength: p.newEdge.strength,
          edgeType: p.newEdge.edgeType,
        });
      }
      break;
    }

    case 'ReviseNode': {
      const p = event.payload as {
        nodeId: string;
        replacesEventId: string;
        newText: string;
        newNodeType?: string;
      };
      const node = state.nodes.find((n) => n.id === p.nodeId);
      if (!node) {
        throw new Error(`ReviseNode: nodeId '${p.nodeId}' not found`);
      }
      node.text = p.newText;
      if (p.newNodeType) {
        node.nodeType = p.newNodeType;
      }
      break;
    }

    case 'ConnectionStrengthened': {
      const p = event.payload as {
        edgeId: string;
        fromNodeId: string;
        toNodeId: string;
        oldStrength: number;
        newStrength: number;
      };
      const edge = state.edges.find((e) => e.id === p.edgeId);
      if (edge) {
        edge.strength = p.newStrength;
      } else {
        // Create edge if it doesn't exist
        state.edges.push({
          id: p.edgeId,
          fromNodeId: p.fromNodeId,
          toNodeId: p.toNodeId,
          strength: p.newStrength,
        });
      }
      break;
    }

    case 'MorphLayout': {
      const p = event.payload as {
        fromLayout: string;
        toLayout: string;
        durationMs: number;
      };
      state.layoutOverride = {
        fromLayout: p.fromLayout,
        toLayout: p.toLayout,
        durationMs: p.durationMs,
      };
      break;
    }

    default:
      // Unknown event types are ignored
      break;
  }
}

// ── Factory ─────────────────────────────────────────────────────────

export function createCanvasEventReducer(): CanvasEventReducer {
  let state: CanvasReducerState = {
    nodes: [],
    edges: [],
    layoutOverride: undefined,
  };

  return {
    apply(event: CanvasEvent): void {
      applyEvent(state, event);
    },

    applyBatch(events: CanvasEvent[]): void {
      const snapshot = cloneState(state);
      try {
        for (const event of events) {
          applyEvent(state, event);
        }
      } catch (err) {
        // Rollback to snapshot
        state = snapshot;
        throw err;
      }
    },

    getState(): CanvasReducerState {
      return cloneState(state);
    },
  };
}
