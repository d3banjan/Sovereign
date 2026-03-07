export interface RadialItem {
  id: string;
  strength: number;
}

export interface RadialPosition {
  id: string;
  x: number;
  y: number;
}

export function computeRadialPositions(
  center: { x: number; y: number },
  items: RadialItem[],
  radius: number
): RadialPosition[] {
  if (items.length === 0) return [];
  if (items.length === 1) {
    return [{
      id: items[0].id,
      x: center.x + radius,
      y: center.y,
    }];
  }

  // Sort by strength descending (strongest closest)
  const sorted = [...items].sort((a, b) => b.strength - a.strength);

  return sorted.map((item, i) => {
    const angle = (i / sorted.length) * Math.PI * 2 - Math.PI / 2;
    // Stronger items are slightly closer
    const adjustedRadius = radius * (0.7 + 0.3 * (1 - item.strength));
    return {
      id: item.id,
      x: center.x + Math.cos(angle) * adjustedRadius,
      y: center.y + Math.sin(angle) * adjustedRadius,
    };
  });
}
