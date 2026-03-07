import { For, Show, createMemo } from 'solid-js';
import { computeRadialPositions } from './radial-layout';
import { canvasState } from '../../stores/canvas-store';
import type { SpatialNode, NodeConnection } from '../../types';

interface RadialMenuProps {
  anchorNode: SpatialNode;
  connections: NodeConnection[];
  allNodes: SpatialNode[];
  pastMemories?: Array<{ id: string; text: string }>;
  onNavigate: (id: string) => void;
  onClose: () => void;
}

export default function RadialMenu(props: RadialMenuProps) {
  // Compute anchor screen position from world coords + viewport
  const anchorScreen = createMemo(() => {
    const vp = canvasState.viewport;
    const el = document.querySelector('canvas');
    const cssW = el?.getBoundingClientRect().width ?? window.innerWidth;
    const cssH = el?.getBoundingClientRect().height ?? window.innerHeight;
    return {
      x: (props.anchorNode.x + vp.offsetX) * vp.zoom + cssW / 2,
      y: (props.anchorNode.y + vp.offsetY) * vp.zoom + cssH / 2,
    };
  });

  const connectedItems = createMemo(() => {
    const seen = new Set<string>();
    const items: Array<{ id: string; text: string; strength: number; isPast: boolean }> = [];

    // Add connected nodes (deduplicated — keep highest strength)
    for (const conn of props.connections) {
      const otherId = conn.fromId === props.anchorNode.id ? conn.toId : conn.fromId;
      if (otherId === props.anchorNode.id || seen.has(otherId)) continue;
      seen.add(otherId);
      const otherNode = props.allNodes.find(n => n.id === otherId);
      if (otherNode) {
        items.push({
          id: otherNode.id,
          text: otherNode.text.slice(0, 40) + (otherNode.text.length > 40 ? '...' : ''),
          strength: conn.strength,
          isPast: false,
        });
      }
    }

    // Add past memories
    if (props.pastMemories) {
      for (const mem of props.pastMemories) {
        if (seen.has(mem.id)) continue;
        seen.add(mem.id);
        items.push({
          id: mem.id,
          text: mem.text.slice(0, 40) + (mem.text.length > 40 ? '...' : ''),
          strength: 0.5,
          isPast: true,
        });
      }
    }

    return items;
  });

  const positions = createMemo(() => {
    return computeRadialPositions(
      { x: 0, y: 0 }, // Center of the container
      connectedItems().map(item => ({ id: item.id, strength: item.strength })),
      120
    );
  });

  return (
    <Show when={connectedItems().length > 0}>
      <div
        style={{
          position: 'fixed',
          inset: '0',
          'z-index': '150',
          'pointer-events': 'none',
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) props.onClose();
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: `${anchorScreen().x}px`,
            top: `${anchorScreen().y}px`,
          }}
        >
          {/* Center label */}
          <div
            style={{
              position: 'absolute',
              left: '50%',
              top: '50%',
              transform: 'translate(-50%, -50%)',
              'font-size': 'var(--font-size-xs)',
              color: 'var(--color-text-muted)',
              'white-space': 'nowrap',
              'letter-spacing': 'var(--letter-spacing-wide)',
              'pointer-events': 'none',
            }}
          >
            {props.anchorNode.text.slice(0, 30)}
          </div>

          {/* Orbital bubbles */}
          <For each={connectedItems()}>
            {(item, i) => {
              const pos = () => positions()[i()];
              return (
                <Show when={pos()}>
                  <button
                    onClick={() => props.onNavigate(item.id)}
                    style={{
                      position: 'absolute',
                      left: `calc(50% + ${pos()!.x}px)`,
                      top: `calc(50% + ${pos()!.y}px)`,
                      transform: 'translate(-50%, -50%)',
                      'max-width': '140px',
                      padding: 'var(--space-xs) var(--space-sm)',
                      'border-radius': 'var(--radius-md)',
                      'background-color': item.isPast ? 'var(--color-bg-secondary)' : 'var(--color-bg-surface)',
                      border: `1px solid ${item.isPast ? 'var(--color-accent-dim)' : 'var(--color-bg-surface)'}`,
                      color: 'var(--color-text-secondary)',
                      'font-size': 'var(--font-size-xs)',
                      'line-height': '1.3',
                      cursor: 'pointer',
                      'pointer-events': 'auto',
                      opacity: String(0.5 + item.strength * 0.5),
                      transition: 'all 200ms',
                      animation: `fade-in 300ms ${i() * 50}ms var(--transition-easing) forwards`,
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.opacity = '1';
                      e.currentTarget.style.borderColor = 'var(--color-accent)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.opacity = String(0.5 + item.strength * 0.5);
                      e.currentTarget.style.borderColor = item.isPast ? 'var(--color-accent-dim)' : 'var(--color-bg-surface)';
                    }}
                  >
                    {item.text}
                    <Show when={item.isPast}>
                      <span style={{ 'font-size': '9px', color: 'var(--color-text-muted)', display: 'block' }}>
                        past thought
                      </span>
                    </Show>
                  </button>
                </Show>
              );
            }}
          </For>
        </div>
      </div>
    </Show>
  );
}
