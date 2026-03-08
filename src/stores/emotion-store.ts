import { createSignal, createRoot } from 'solid-js';
import type { EmotionState } from '../types';
import { applyEmotionTheme } from '../design/theme-engine';

const { currentEmotion, setCurrentEmotionRaw, emotionConfidence, setEmotionConfidence, emotionHistory, setEmotionHistory } = createRoot(() => {
  const [currentEmotion, setCurrentEmotionRaw] = createSignal<EmotionState>('neutral');
  const [emotionConfidence, setEmotionConfidence] = createSignal(0.5);
  const [emotionHistory, setEmotionHistory] = createSignal<
    Array<{ state: EmotionState; timestamp: number; confidence: number }>
  >([]);
  return { currentEmotion, setCurrentEmotionRaw, emotionConfidence, setEmotionConfidence, emotionHistory, setEmotionHistory };
});

let debounceTimer: ReturnType<typeof setTimeout> | null = null;
const DEBOUNCE_MS = 5000;

function applyEmotion(state: EmotionState, confidence: number): void {
  setCurrentEmotionRaw(state);
  setEmotionConfidence(confidence);
  setEmotionHistory((prev) => [
    ...prev,
    { state, timestamp: Date.now(), confidence },
  ]);
  applyEmotionTheme(state);
}

export function setEmotion(state: EmotionState, confidence: number = 0.5): void {
  if (state === currentEmotion()) return;

  if (debounceTimer) clearTimeout(debounceTimer);

  debounceTimer = setTimeout(() => {
    applyEmotion(state, confidence);
  }, DEBOUNCE_MS);
}

export function setEmotionImmediate(state: EmotionState): void {
  applyEmotion(state, 1);
}

export {
  currentEmotion,
  emotionConfidence,
  emotionHistory,
};
