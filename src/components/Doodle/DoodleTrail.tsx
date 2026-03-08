import { onMount, onCleanup, createEffect } from 'solid-js';
import { DoodleEngine } from './DoodleEngine';
import { canvasState } from '../../stores/canvas-store';

let engineInstance: DoodleEngine | null = null;

export function notifyDoodleKeystroke(speed: number) {
  engineInstance?.onKeystroke(speed);
}

export default function DoodleTrail() {
  let canvasRef: HTMLCanvasElement | undefined;

  onMount(() => {
    if (!canvasRef) return;
    engineInstance = new DoodleEngine(canvasRef);
    engineInstance.start();

    const ro = new ResizeObserver(() => engineInstance?.resize());
    ro.observe(canvasRef);

    createEffect(() => {
      if (!engineInstance) return;
      const { nodes, connections, viewport } = canvasState;

      const semanticLines = connections.map(conn => {
        const fromNode = nodes.find(n => n.id === conn.fromId);
        const toNode = nodes.find(n => n.id === conn.toId);
        if (!fromNode || !toNode) return null;

        // Convert world coords to screen coords
        const canvasWidth = canvasRef?.getBoundingClientRect().width || window.innerWidth;
        const canvasHeight = canvasRef?.getBoundingClientRect().height || window.innerHeight;

        const fromX = (fromNode.x + viewport.offsetX) * viewport.zoom + canvasWidth / 2;
        const fromY = (fromNode.y + viewport.offsetY) * viewport.zoom + canvasHeight / 2;
        const toX = (toNode.x + viewport.offsetX) * viewport.zoom + canvasWidth / 2;
        const toY = (toNode.y + viewport.offsetY) * viewport.zoom + canvasHeight / 2;

        return {
          from: { x: fromX, y: fromY },
          to: { x: toX, y: toY },
          strength: conn.strength,
        };
      }).filter((l): l is NonNullable<typeof l> => l !== null);

      engineInstance.setSemanticField(semanticLines);
    });

    onCleanup(() => {
      engineInstance?.stop();
      engineInstance = null;
      ro.disconnect();
    });
  });

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: 'fixed',
        inset: '0',
        width: '100%',
        height: '100%',
        'pointer-events': 'none',
        'z-index': '1',
        opacity: '0.6',
      }}
    />
  );
}
