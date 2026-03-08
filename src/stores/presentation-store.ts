import type { EmotionState } from '../types';

export type LayoutMode = 'canvas-primary' | 'split' | 'chat-primary' | 'immersive-canvas';

export interface PresentationState {
  mode: LayoutMode;
  chatPanelWidth: number;
  canvasMinimapVisible: boolean;
  transitionDurationMs: number;
  userOverride: boolean;
  lastAgentSuggestion: LayoutMode | null;
}

export interface PresentationStore {
  getState(): PresentationState;
  setMode(mode: LayoutMode, source: 'agent' | 'user'): void;
  setChatPanelWidth(percent: number): void;
  setEmotionState(emotion: EmotionState): void;
}

export interface PresentationStoreOptions {
  overrideDecayMs?: number;
}

const EMOTION_TRANSITION_MS: Record<EmotionState, number> = {
  exhausted: 1200,
  anxious: 600,
  hyperfocused: 300,
  neutral: 800,
};

const DEFAULT_OVERRIDE_DECAY_MS = 5 * 60 * 1000;

function minimapVisibleForMode(mode: LayoutMode): boolean {
  return mode === 'chat-primary';
}

export function createPresentationStore(options?: PresentationStoreOptions): PresentationStore {
  const decayMs = options?.overrideDecayMs ?? DEFAULT_OVERRIDE_DECAY_MS;

  let state: PresentationState = {
    mode: 'canvas-primary',
    chatPanelWidth: 40,
    canvasMinimapVisible: false,
    transitionDurationMs: 800,
    userOverride: false,
    lastAgentSuggestion: null,
  };

  let decayTimer: ReturnType<typeof setTimeout> | null = null;

  function clearDecayTimer(): void {
    if (decayTimer !== null) {
      clearTimeout(decayTimer);
      decayTimer = null;
    }
  }

  function startDecayTimer(): void {
    clearDecayTimer();
    decayTimer = setTimeout(() => {
      state = { ...state, userOverride: false };
      decayTimer = null;
    }, decayMs);
  }

  return {
    getState(): PresentationState {
      return state;
    },

    setMode(mode: LayoutMode, source: 'agent' | 'user'): void {
      if (source === 'agent') {
        state = { ...state, lastAgentSuggestion: mode };

        // Agent cannot set immersive-canvas, and cannot override user
        if (mode === 'immersive-canvas' || state.userOverride) {
          return;
        }

        state = {
          ...state,
          mode,
          canvasMinimapVisible: minimapVisibleForMode(mode),
        };
      } else {
        // User source
        clearDecayTimer();
        state = {
          ...state,
          mode,
          userOverride: true,
          canvasMinimapVisible: minimapVisibleForMode(mode),
        };
        startDecayTimer();
      }
    },

    setChatPanelWidth(percent: number): void {
      const clamped = Math.min(80, Math.max(20, percent));
      state = { ...state, chatPanelWidth: clamped };
    },

    setEmotionState(emotion: EmotionState): void {
      state = { ...state, transitionDurationMs: EMOTION_TRANSITION_MS[emotion] };
    },
  };
}
