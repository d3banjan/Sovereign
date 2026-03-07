import { describe, it, expect } from 'vitest';
import { computeRadialPositions } from '~/components/Canvas/radial-layout';

describe('computeRadialPositions', () => {
  const center = { x: 0, y: 0 };

  it('returns empty array for no items', () => {
    expect(computeRadialPositions(center, [], 100)).toEqual([]);
  });

  it('places single item to the right', () => {
    const result = computeRadialPositions(center, [{ id: 'a', strength: 1 }], 100);
    expect(result).toHaveLength(1);
    expect(result[0].x).toBe(100);
    expect(result[0].y).toBe(0);
  });

  it('distributes items evenly around center', () => {
    const items = [
      { id: 'a', strength: 0.5 },
      { id: 'b', strength: 0.5 },
      { id: 'c', strength: 0.5 },
      { id: 'd', strength: 0.5 },
    ];
    const result = computeRadialPositions(center, items, 100);
    expect(result).toHaveLength(4);

    // All should be roughly the same distance from center
    for (const pos of result) {
      const dist = Math.sqrt(pos.x ** 2 + pos.y ** 2);
      expect(dist).toBeGreaterThan(50);
      expect(dist).toBeLessThanOrEqual(100);
    }
  });

  it('sorts by strength descending', () => {
    const items = [
      { id: 'weak', strength: 0.2 },
      { id: 'strong', strength: 0.9 },
      { id: 'mid', strength: 0.5 },
    ];
    const result = computeRadialPositions(center, items, 100);
    expect(result[0].id).toBe('strong');
  });

  it('respects center offset', () => {
    const offset = { x: 200, y: 300 };
    const result = computeRadialPositions(offset, [{ id: 'a', strength: 1 }], 100);
    expect(result[0].x).toBe(300); // 200 + 100
    expect(result[0].y).toBe(300);
  });

  it('stronger items are closer to center', () => {
    const items = [
      { id: 'weak', strength: 0.1 },
      { id: 'strong', strength: 1.0 },
    ];
    const result = computeRadialPositions(center, items, 100);
    const strongPos = result.find(r => r.id === 'strong')!;
    const weakPos = result.find(r => r.id === 'weak')!;
    const strongDist = Math.sqrt(strongPos.x ** 2 + strongPos.y ** 2);
    const weakDist = Math.sqrt(weakPos.x ** 2 + weakPos.y ** 2);
    expect(strongDist).toBeLessThan(weakDist);
  });
});
