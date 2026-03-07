import { createSignal, createEffect } from 'solid-js';
import type { EmotionState } from '../types';
import { applyEmotionTheme } from '../design/theme-engine';

const [currentEmotion, setCurrentEmotionRaw] = createSignal<EmotionState>('neutral');
const [emotionConfidence, setEmotionConfidence] = createSignal(0.5);
const [emotionHistory, setEmotionHistory] = createSignal<
  Array<{ state: EmotionState; timestamp: number; confidence: number }>
>([]);

let debounceTimer: ReturnType<typeof setTimeout> | null = null;
const DEBOUNCE_MS = 5000;

export function setEmotion(state: EmotionState, confidence: number = 0.5): void {
  if (state === currentEmotion()) return;

  if (debounceTimer) clearTimeout(debounceTimer);

  debounceTimer = setTimeout(() => {
    setCurrentEmotionRaw(state);
    setEmotionConfidence(confidence);
    setEmotionHistory((prev) => [
      ...prev,
      { state, timestamp: Date.now(), confidence },
    ]);
  }, DEBOUNCE_MS);
}

export function setEmotionImmediate(state: EmotionState): void {
  setCurrentEmotionRaw(state);
  setEmotionConfidence(1);
}

// Reactive effect: whenever emotion changes, update theme
createEffect(() => {
  applyEmotionTheme(currentEmotion());
});

export {
  currentEmotion,
  emotionConfidence,
  emotionHistory,
};
