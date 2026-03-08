import { createSignal } from 'solid-js';
import { createForceEngine, type ForceEngine, type PhysicsConfig, type PhysicsNode } from './force-engine';
import { canvasState, moveNode } from '~/stores/canvas-store';
import type { EmotionState, SpatialNode, NodeConnection } from '~/types';

export interface PhysicsBridgeOptions {
  config?: Partial<PhysicsConfig>;
  emotion?: EmotionState;
}

export interface PhysicsBridge {
  /** Start the physics simulation loop. */
  start(): void;
  /** Stop the physics simulation loop. */
  stop(): void;
  /** Add a node to the physics simulation at the given position. */
  addNode(id: string, x: number, y: number): void;
  /** Remove a node from the physics simulation. */
  removeNode(id: string): void;
  /** Add an edge between two nodes. */
  addEdge(fromId: string, toId: string): void;
  /** Remove an edge between two nodes. */
  removeEdge(fromId: string, toId: string): void;
  /** Pin a node so forces don't move it (e.g., while user is dragging). */
  pinNode(id: string): void;
  /** Unpin a node so forces move it again. */
  unpinNode(id: string): void;
  /** Update the emotion state used for damping. */
  setEmotion(emotion: EmotionState): void;
  /** Update physics config. */
  setConfig(config: Partial<PhysicsConfig>): void;
  /** Whether the simulation is currently running. */
  isRunning(): boolean;
  /** Access the underlying ForceEngine for advanced use. */
  engine: ForceEngine;
}

/**
 * Creates a bridge between the canvas store and the physics force engine.
 *
 * The bridge syncs nodes/connections from the canvas store into the physics
 * engine, runs a requestAnimationFrame loop, and writes positions back to the
 * canvas store. The loop automatically sleeps when the simulation is stable
 * and wakes when the topology changes.
 */
export function createPhysicsBridge(options?: PhysicsBridgeOptions): PhysicsBridge {
  const engine = createForceEngine();

  if (options?.config) {
    engine.setConfig(options.config);
  }
  if (options?.emotion) {
    engine.setEmotionState(options.emotion);
  }

  let rafId = 0;
  let running = false;
  // Track which node IDs the engine knows about so we can diff.
  const knownNodeIds = new Set<string>();
  // Track edges similarly.
  const knownEdges = new Set<string>();

  function edgeKey(fromId: string, toId: string): string {
    return `${fromId}:${toId}`;
  }

  /**
   * Sync the current canvas store state into the engine.
   * This is called every frame so the engine stays in sync with any external
   * mutations (e.g., new nodes added via brain-dump).
   */
  function syncFromStore(): void {
    const storeNodes: SpatialNode[] = canvasState.nodes;
    const storeConnections: NodeConnection[] = canvasState.connections;

    // Detect added nodes
    const currentIds = new Set<string>();
    for (const node of storeNodes) {
      currentIds.add(node.id);
      if (!knownNodeIds.has(node.id)) {
        engine.addNode({
          id: node.id,
          x: node.x,
          y: node.y,
          vx: 0,
          vy: 0,
          width: node.width,
          height: node.height,
          pinned: false,
        });
        knownNodeIds.add(node.id);
      }
    }

    // Detect removed nodes — rebuild if any were removed
    let nodesRemoved = false;
    for (const id of knownNodeIds) {
      if (!currentIds.has(id)) {
        nodesRemoved = true;
        knownNodeIds.delete(id);
      }
    }

    if (nodesRemoved) {
      // The ForceEngine doesn't have removeNode, so rebuild the full node list
      // preserving velocities and pinned state from the engine's current state.
      const engineNodes = engine.getNodes();
      const engineMap = new Map<string, PhysicsNode>();
      for (const en of engineNodes) {
        engineMap.set(en.id, en);
      }

      const rebuilt: PhysicsNode[] = [];
      for (const node of storeNodes) {
        const existing = engineMap.get(node.id);
        if (existing) {
          rebuilt.push(existing);
        } else {
          rebuilt.push({
            id: node.id,
            x: node.x,
            y: node.y,
            vx: 0,
            vy: 0,
            width: node.width,
            height: node.height,
            pinned: false,
          });
        }
      }
      engine.setNodes(rebuilt);
    }

    // Sync edges
    const currentEdgeKeys = new Set<string>();
    for (const conn of storeConnections) {
      const key = edgeKey(conn.fromId, conn.toId);
      currentEdgeKeys.add(key);
      if (!knownEdges.has(key)) {
        engine.addEdge({
          fromId: conn.fromId,
          toId: conn.toId,
          strength: conn.strength,
        });
        knownEdges.add(key);
      }
    }

    // Remove edges that no longer exist
    for (const key of knownEdges) {
      if (!currentEdgeKeys.has(key)) {
        const [fromId, toId] = key.split(':');
        engine.removeEdge(fromId, toId);
        knownEdges.delete(key);
      }
    }
  }

  /**
   * Write engine positions back to the canvas store.
   */
  function syncToStore(): void {
    const engineNodes = engine.getNodes();
    for (const en of engineNodes) {
      if (en.pinned) continue;
      // Only update if position actually changed (avoid unnecessary reactivity)
      const storeNode = canvasState.nodes.find((n) => n.id === en.id);
      if (storeNode && (Math.abs(storeNode.x - en.x) > 0.01 || Math.abs(storeNode.y - en.y) > 0.01)) {
        moveNode(en.id, en.x, en.y);
      }
    }
  }

  /** How many stable frames have elapsed in a row. */
  let stableFrames = 0;
  /** After this many consecutive stable frames we stop the rAF loop. */
  const SLEEP_AFTER_FRAMES = 30;

  function loop(): void {
    if (!running) return;

    syncFromStore();
    engine.tick();

    if (engine.isStable()) {
      stableFrames++;
      if (stableFrames >= SLEEP_AFTER_FRAMES) {
        // Simulation is settled — stop looping to save CPU.
        // It will be restarted when topology changes (add/remove node/edge).
        syncToStore(); // one final sync
        rafId = 0;
        return;
      }
    } else {
      stableFrames = 0;
    }

    syncToStore();
    rafId = requestAnimationFrame(loop);
  }

  function ensureLoopRunning(): void {
    if (running && rafId === 0) {
      stableFrames = 0;
      rafId = requestAnimationFrame(loop);
    }
  }

  return {
    start() {
      if (running) return;
      running = true;
      stableFrames = 0;

      // Bootstrap: load current store state fully
      const storeNodes = canvasState.nodes;
      const physNodes: PhysicsNode[] = storeNodes.map((n) => ({
        id: n.id,
        x: n.x,
        y: n.y,
        vx: 0,
        vy: 0,
        width: n.width,
        height: n.height,
        pinned: false,
      }));
      engine.setNodes(physNodes);
      knownNodeIds.clear();
      for (const n of storeNodes) knownNodeIds.add(n.id);

      const storeConns = canvasState.connections;
      engine.setEdges(
        storeConns.map((c) => ({
          fromId: c.fromId,
          toId: c.toId,
          strength: c.strength,
        }))
      );
      knownEdges.clear();
      for (const c of storeConns) knownEdges.add(edgeKey(c.fromId, c.toId));

      rafId = requestAnimationFrame(loop);
    },

    stop() {
      running = false;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    },

    addNode(id: string, x: number, y: number) {
      // The node should already be in the store — this just ensures the
      // engine picks it up immediately and wakes the loop.
      if (!knownNodeIds.has(id)) {
        const storeNode = canvasState.nodes.find((n) => n.id === id);
        engine.addNode({
          id,
          x,
          y,
          vx: 0,
          vy: 0,
          width: storeNode?.width ?? 200,
          height: storeNode?.height ?? 100,
          pinned: false,
        });
        knownNodeIds.add(id);
      }
      ensureLoopRunning();
    },

    removeNode(id: string) {
      if (knownNodeIds.has(id)) {
        knownNodeIds.delete(id);
        // Rebuild node list without this node
        const engineNodes = engine.getNodes().filter((n) => n.id !== id);
        engine.setNodes(engineNodes);
      }
      ensureLoopRunning();
    },

    addEdge(fromId: string, toId: string) {
      const key = edgeKey(fromId, toId);
      if (!knownEdges.has(key)) {
        const conn = canvasState.connections.find(
          (c) => c.fromId === fromId && c.toId === toId
        );
        engine.addEdge({
          fromId,
          toId,
          strength: conn?.strength ?? 1,
        });
        knownEdges.add(key);
      }
      ensureLoopRunning();
    },

    removeEdge(fromId: string, toId: string) {
      const key = edgeKey(fromId, toId);
      if (knownEdges.has(key)) {
        engine.removeEdge(fromId, toId);
        knownEdges.delete(key);
      }
      ensureLoopRunning();
    },

    pinNode(id: string) {
      const nodes = engine.getNodes();
      const target = nodes.find((n) => n.id === id);
      if (target) {
        target.pinned = true;
        engine.setNodes(nodes);
      }
    },

    unpinNode(id: string) {
      const nodes = engine.getNodes();
      const target = nodes.find((n) => n.id === id);
      if (target) {
        target.pinned = false;
        engine.setNodes(nodes);
        ensureLoopRunning();
      }
    },

    setEmotion(emotion: EmotionState) {
      engine.setEmotionState(emotion);
      ensureLoopRunning();
    },

    setConfig(config: Partial<PhysicsConfig>) {
      engine.setConfig(config);
      ensureLoopRunning();
    },

    isRunning() {
      return running;
    },

    engine,
  };
}
