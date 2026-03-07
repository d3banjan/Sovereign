import { onMount, onCleanup } from 'solid-js';
import { DoodleEngine } from './DoodleEngine';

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
