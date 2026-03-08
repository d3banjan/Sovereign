import { describe, it, expect, beforeEach } from 'vitest';
import {
  createForceEngine,
  type ForceEngine,
  type PhysicsNode,
  type PhysicsEdge,
  type PhysicsConfig,
} from '~/physics/force-engine';
import type { EmotionState } from '~/types';

function makePhysicsNode(
  id: string,
  x: number,
  y: number,
  overrides?: Partial<PhysicsNode>
): PhysicsNode {
  return {
    id,
    x,
    y,
    vx: 0,
    vy: 0,
    width: 100,
    height: 50,
    pinned: false,
    ...overrides,
  };
}

function makeEdge(
  from: string,
  to: string,
  strength: number = 0.5
): PhysicsEdge {
  return { fromId: from, toId: to, strength };
}

describe('force-engine', () => {
  let engine: ForceEngine;

  beforeEach(() => {
    engine = createForceEngine();
  });

  describe('repulsion', () => {
    it('pushes overlapping nodes apart', () => {
      engine.setNodes([
        makePhysicsNode('a', 0, 0),
        makePhysicsNode('b', 10, 0), // very close, should repel
      ]);

      engine.tick();
      const nodes = engine.getNodes();
      const a = nodes.find((n) => n.id === 'a')!;
      const b = nodes.find((n) => n.id === 'b')!;

      // After one tick, they should be further apart
      expect(b.x - a.x).toBeGreaterThan(10);
    });

    it('does not affect distant nodes significantly', () => {
      engine.setNodes([
        makePhysicsNode('a', 0, 0),
        makePhysicsNode('b', 2000, 2000), // far away
      ]);

      engine.tick();
      const nodes = engine.getNodes();
      const b = nodes.find((n) => n.id === 'b')!;

      // Barely moved
      expect(Math.abs(b.x - 2000)).toBeLessThan(1);
    });

    it('scales repulsion with node size', () => {
      engine.setNodes([
        makePhysicsNode('a', 0, 0, { width: 200, height: 100 }),
        makePhysicsNode('b', 50, 0, { width: 200, height: 100 }),
      ]);

      engine.tick();
      const big = engine.getNodes();

      engine.setNodes([
        makePhysicsNode('a', 0, 0, { width: 50, height: 25 }),
        makePhysicsNode('b', 50, 0, { width: 50, height: 25 }),
      ]);

      engine.tick();
      const small = engine.getNodes();

      const bigSeparation =
        big.find((n) => n.id === 'b')!.x - big.find((n) => n.id === 'a')!.x;
      const smallSeparation =
        small.find((n) => n.id === 'b')!.x -
        small.find((n) => n.id === 'a')!.x;

      expect(bigSeparation).toBeGreaterThan(smallSeparation);
    });
  });

  describe('attraction (spring force)', () => {
    it('pulls connected nodes closer', () => {
      engine.setNodes([
        makePhysicsNode('a', 0, 0),
        makePhysicsNode('b', 500, 0),
      ]);
      engine.setEdges([makeEdge('a', 'b', 0.8)]);

      const initialDist = 500;
      // Run several ticks to see attraction take effect
      for (let i = 0; i < 10; i++) engine.tick();

      const nodes = engine.getNodes();
      const a = nodes.find((n) => n.id === 'a')!;
      const b = nodes.find((n) => n.id === 'b')!;
      const newDist = Math.abs(b.x - a.x);

      expect(newDist).toBeLessThan(initialDist);
    });

    it('stronger connections pull tighter', () => {
      // Weak connection
      engine.setNodes([
        makePhysicsNode('a', 0, 0),
        makePhysicsNode('b', 400, 0),
      ]);
      engine.setEdges([makeEdge('a', 'b', 0.2)]);
      for (let i = 0; i < 20; i++) engine.tick();
      const weakNodes = engine.getNodes();
      const weakDist = Math.abs(
        weakNodes.find((n) => n.id === 'b')!.x -
          weakNodes.find((n) => n.id === 'a')!.x
      );

      // Strong connection
      engine.setNodes([
        makePhysicsNode('a', 0, 0),
        makePhysicsNode('b', 400, 0),
      ]);
      engine.setEdges([makeEdge('a', 'b', 1.0)]);
      for (let i = 0; i < 20; i++) engine.tick();
      const strongNodes = engine.getNodes();
      const strongDist = Math.abs(
        strongNodes.find((n) => n.id === 'b')!.x -
          strongNodes.find((n) => n.id === 'a')!.x
      );

      expect(strongDist).toBeLessThan(weakDist);
    });

    it('does not create attraction between unconnected nodes', () => {
      engine.setNodes([
        makePhysicsNode('a', 0, 0),
        makePhysicsNode('b', 300, 0),
        makePhysicsNode('c', 600, 0),
      ]);
      // Only a-b connected, c is free
      engine.setEdges([makeEdge('a', 'b', 0.5)]);

      for (let i = 0; i < 20; i++) engine.tick();
      const nodes = engine.getNodes();
      const c = nodes.find((n) => n.id === 'c')!;

      // c should have drifted away from a and b (repulsion only)
      expect(c.x).toBeGreaterThanOrEqual(600);
    });
  });

  describe('damping', () => {
    it('nodes come to rest (velocities approach zero)', () => {
      engine.setNodes([
        makePhysicsNode('a', 0, 0, { vx: 100, vy: 0 }),
        makePhysicsNode('b', 500, 0),
      ]);

      // Run enough ticks for damping to take effect
      for (let i = 0; i < 100; i++) engine.tick();

      const nodes = engine.getNodes();
      const a = nodes.find((n) => n.id === 'a')!;
      expect(Math.abs(a.vx)).toBeLessThan(0.5);
      expect(Math.abs(a.vy)).toBeLessThan(0.5);
    });

    it('critical damping (zeta~1) settles without oscillation', () => {
      engine.setConfig({ dampingRatio: 1.0 });
      engine.setNodes([
        makePhysicsNode('a', 0, 0),
        makePhysicsNode('b', 50, 0),
      ]);
      engine.setEdges([makeEdge('a', 'b', 0.5)]);

      // Track b's position over time — should not cross equilibrium repeatedly
      const positions: number[] = [];
      for (let i = 0; i < 50; i++) {
        engine.tick();
        const b = engine.getNodes().find((n) => n.id === 'b')!;
        positions.push(b.x);
      }

      // Count direction changes (oscillations)
      let directionChanges = 0;
      for (let i = 2; i < positions.length; i++) {
        const prev = positions[i - 1] - positions[i - 2];
        const curr = positions[i] - positions[i - 1];
        if (prev * curr < 0) directionChanges++;
      }

      // Critical damping should have at most 1 direction change (no sustained oscillation)
      expect(directionChanges).toBeLessThanOrEqual(1);
    });
  });

  describe('centering force', () => {
    it('pulls isolated nodes toward viewport center', () => {
      engine.setViewportCenter(400, 300);
      engine.setNodes([makePhysicsNode('a', 2000, 2000)]);

      for (let i = 0; i < 50; i++) engine.tick();

      const a = engine.getNodes().find((n) => n.id === 'a')!;
      // Should have moved toward center
      expect(a.x).toBeLessThan(2000);
      expect(a.y).toBeLessThan(2000);
    });
  });

  describe('user pinning', () => {
    it('pinned nodes do not move', () => {
      engine.setNodes([
        makePhysicsNode('a', 100, 100, { pinned: true }),
        makePhysicsNode('b', 110, 100), // very close, would normally repel
      ]);

      for (let i = 0; i < 10; i++) engine.tick();

      const a = engine.getNodes().find((n) => n.id === 'a')!;
      expect(a.x).toBe(100);
      expect(a.y).toBe(100);
    });

    it('pinned nodes still exert forces on others', () => {
      engine.setNodes([
        makePhysicsNode('a', 100, 100, { pinned: true }),
        makePhysicsNode('b', 110, 100),
      ]);

      engine.tick();
      const b = engine.getNodes().find((n) => n.id === 'b')!;
      // b should be pushed away from a
      expect(b.x).toBeGreaterThan(110);
    });
  });

  describe('emotion-modulated physics', () => {
    it('exhausted state increases damping', () => {
      engine.setEmotionState('exhausted');
      const config = engine.getEffectiveConfig();
      expect(config.dampingRatio).toBeGreaterThan(1.0);
    });

    it('anxious state uses strict critical damping', () => {
      engine.setEmotionState('anxious');
      const config = engine.getEffectiveConfig();
      expect(config.dampingRatio).toBeCloseTo(1.0, 1);
    });

    it('hyperfocused state is slightly underdamped', () => {
      engine.setEmotionState('hyperfocused');
      const config = engine.getEffectiveConfig();
      expect(config.dampingRatio).toBeLessThan(1.0);
      expect(config.dampingRatio).toBeGreaterThan(0.5);
    });

    it('neutral state is near-critical', () => {
      engine.setEmotionState('neutral');
      const config = engine.getEffectiveConfig();
      expect(config.dampingRatio).toBeCloseTo(0.9, 1);
    });
  });

  describe('sleep/wake lifecycle', () => {
    it('reports stable when all velocities below threshold', () => {
      engine.setNodes([makePhysicsNode('a', 0, 0), makePhysicsNode('b', 500, 0)]);

      // Run until stable
      for (let i = 0; i < 200; i++) engine.tick();

      expect(engine.isStable()).toBe(true);
    });

    it('reports unstable after node mutation', () => {
      engine.setNodes([makePhysicsNode('a', 0, 0), makePhysicsNode('b', 500, 0)]);
      for (let i = 0; i < 200; i++) engine.tick();
      expect(engine.isStable()).toBe(true);

      // Add a new node nearby — should wake up
      engine.addNode(makePhysicsNode('c', 10, 10));
      expect(engine.isStable()).toBe(false);
    });

    it('reports unstable after edge mutation', () => {
      engine.setNodes([makePhysicsNode('a', 0, 0), makePhysicsNode('b', 500, 0)]);
      for (let i = 0; i < 200; i++) engine.tick();
      expect(engine.isStable()).toBe(true);

      engine.addEdge(makeEdge('a', 'b', 0.8));
      expect(engine.isStable()).toBe(false);
    });
  });

  describe('edge mutations', () => {
    it('updateEdgeStrength changes spring constant', () => {
      engine.setNodes([
        makePhysicsNode('a', 0, 0),
        makePhysicsNode('b', 400, 0),
      ]);
      engine.setEdges([makeEdge('a', 'b', 0.3)]);
      for (let i = 0; i < 20; i++) engine.tick();
      const weakDist = Math.abs(
        engine.getNodes().find((n) => n.id === 'b')!.x -
          engine.getNodes().find((n) => n.id === 'a')!.x
      );

      // Strengthen the edge
      engine.updateEdgeStrength('a', 'b', 0.95);
      for (let i = 0; i < 50; i++) engine.tick();
      const strongDist = Math.abs(
        engine.getNodes().find((n) => n.id === 'b')!.x -
          engine.getNodes().find((n) => n.id === 'a')!.x
      );

      expect(strongDist).toBeLessThan(weakDist);
    });

    it('removeEdge eliminates attraction', () => {
      engine.setNodes([
        makePhysicsNode('a', 0, 0),
        makePhysicsNode('b', 200, 0),
      ]);
      engine.setEdges([makeEdge('a', 'b', 0.8)]);

      engine.removeEdge('a', 'b');

      // With only repulsion, b should move away
      for (let i = 0; i < 20; i++) engine.tick();
      const b = engine.getNodes().find((n) => n.id === 'b')!;
      expect(b.x).toBeGreaterThan(200);
    });
  });
});
