import { createEffect, on, createRoot } from 'solid-js';
import { canvasState } from '../stores/canvas-store';
import { currentEmotion, emotionConfidence } from '../stores/emotion-store';
import { NodeRepository, ConnectionRepository, ViewportRepository, EmotionHistoryRepository } from './repositories';

let saveTimer: ReturnType<typeof setTimeout> | null = null;
const DEBOUNCE_MS = 500;

function debouncedSave(fn: () => Promise<void>) {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => fn().catch((e) => {
    console.error('[sanctuary] auto-save failed:', e);
  }), DEBOUNCE_MS);
}

export function initAutoSave(): void {
  createRoot(() => {
  // Save node positions when they change
  createEffect(
    on(
      () => canvasState.nodes.map((n) => `${n.id}:${n.x}:${n.y}`).join(','),
      () => {
        debouncedSave(async () => {
          for (const node of canvasState.nodes) {
            await NodeRepository.updatePosition(node.id, node.x, node.y);
          }
        });
      },
      { defer: true }
    )
  );

  // Save viewport
  createEffect(
    on(
      () => `${canvasState.viewport.offsetX}:${canvasState.viewport.offsetY}:${canvasState.viewport.zoom}`,
      () => {
        debouncedSave(async () => {
          await ViewportRepository.save(canvasState.viewport);
        });
      },
      { defer: true }
    )
  );

  // Save emotion changes
  createEffect(
    on(currentEmotion, (emotion) => {
      EmotionHistoryRepository.save(emotion, emotionConfidence()).catch((e) => {
        console.error('[sanctuary] emotion save failed:', e);
      });
    }, { defer: true })
  );
  }); // end createRoot
}
