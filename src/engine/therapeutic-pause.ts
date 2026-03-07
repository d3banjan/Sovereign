import type { EmotionState } from '../types';

export function therapeuticDelay(emotion: EmotionState): number {
  switch (emotion) {
    case 'exhausted': return 2500;
    case 'anxious': return 2000;
    case 'neutral': return 1500;
    case 'hyperfocused': return 800;
  }
}

export function therapeuticMessage(emotion: EmotionState): string {
  switch (emotion) {
    case 'exhausted': return 'Resting with that thought...';
    case 'anxious': return 'Grounding...';
    case 'neutral': return 'Settling...';
    case 'hyperfocused': return 'Mapping...';
  }
}
