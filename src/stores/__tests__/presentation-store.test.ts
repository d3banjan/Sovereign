import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  createPresentationStore,
  type PresentationStore,
  type LayoutMode,
  type PresentationState,
} from '~/stores/presentation-store';

describe('presentation-store', () => {
  let store: PresentationStore;

  beforeEach(() => {
    vi.useFakeTimers();
    store = createPresentationStore();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('default state', () => {
    it('starts in canvas-primary mode', () => {
      const state = store.getState();
      expect(state.mode).toBe('canvas-primary');
    });

    it('has chatPanelWidth at 40', () => {
      const state = store.getState();
      expect(state.chatPanelWidth).toBe(40);
    });

    it('has no user override initially', () => {
      const state = store.getState();
      expect(state.userOverride).toBe(false);
    });

    it('has no last agent suggestion', () => {
      const state = store.getState();
      expect(state.lastAgentSuggestion).toBeNull();
    });

    it('has a default transition duration', () => {
      const state = store.getState();
      expect(state.transitionDurationMs).toBeGreaterThan(0);
    });

    it('has canvasMinimapVisible false in canvas-primary', () => {
      const state = store.getState();
      expect(state.canvasMinimapVisible).toBe(false);
    });
  });

  describe('agent-driven transitions', () => {
    it('transitions to a new mode when set by agent', () => {
      store.setMode('split', 'agent');
      expect(store.getState().mode).toBe('split');
    });

    it('records lastAgentSuggestion', () => {
      store.setMode('chat-primary', 'agent');
      expect(store.getState().lastAgentSuggestion).toBe('chat-primary');
    });

    it('does not set userOverride when agent changes mode', () => {
      store.setMode('split', 'agent');
      expect(store.getState().userOverride).toBe(false);
    });

    it('agent can transition through multiple modes', () => {
      store.setMode('split', 'agent');
      expect(store.getState().mode).toBe('split');

      store.setMode('chat-primary', 'agent');
      expect(store.getState().mode).toBe('chat-primary');
      expect(store.getState().lastAgentSuggestion).toBe('chat-primary');
    });
  });

  describe('user overrides', () => {
    it('sets userOverride to true when user changes mode', () => {
      store.setMode('split', 'user');
      expect(store.getState().userOverride).toBe(true);
      expect(store.getState().mode).toBe('split');
    });

    it('blocks agent mode changes while user override is active', () => {
      store.setMode('split', 'user');
      expect(store.getState().mode).toBe('split');

      store.setMode('chat-primary', 'agent');
      // Agent suggestion is recorded but not applied
      expect(store.getState().mode).toBe('split');
      expect(store.getState().lastAgentSuggestion).toBe('chat-primary');
    });

    it('records agent suggestions even when override is active', () => {
      store.setMode('split', 'user');
      store.setMode('chat-primary', 'agent');
      store.setMode('canvas-primary', 'agent');

      expect(store.getState().lastAgentSuggestion).toBe('canvas-primary');
      // Mode unchanged from user's choice
      expect(store.getState().mode).toBe('split');
    });

    it('allows user to change mode while override is active', () => {
      store.setMode('split', 'user');
      store.setMode('chat-primary', 'user');
      expect(store.getState().mode).toBe('chat-primary');
      expect(store.getState().userOverride).toBe(true);
    });
  });

  describe('user override decay', () => {
    it('resets userOverride after 5 minutes of no user interaction', () => {
      store.setMode('split', 'user');
      expect(store.getState().userOverride).toBe(true);

      // Advance 5 minutes
      vi.advanceTimersByTime(5 * 60 * 1000);

      expect(store.getState().userOverride).toBe(false);
    });

    it('agent can change mode after override decays', () => {
      store.setMode('split', 'user');

      // Agent tries while override active — blocked
      store.setMode('chat-primary', 'agent');
      expect(store.getState().mode).toBe('split');

      // Override decays
      vi.advanceTimersByTime(5 * 60 * 1000);
      expect(store.getState().userOverride).toBe(false);

      // Now agent can change mode
      store.setMode('chat-primary', 'agent');
      expect(store.getState().mode).toBe('chat-primary');
    });

    it('user interaction resets the decay timer', () => {
      store.setMode('split', 'user');

      // Advance 4 minutes
      vi.advanceTimersByTime(4 * 60 * 1000);
      expect(store.getState().userOverride).toBe(true);

      // User interacts again — resets the timer
      store.setMode('chat-primary', 'user');

      // Advance another 4 minutes — not yet 5 from last interaction
      vi.advanceTimersByTime(4 * 60 * 1000);
      expect(store.getState().userOverride).toBe(true);

      // Advance 1 more minute — now 5 from last interaction
      vi.advanceTimersByTime(1 * 60 * 1000);
      expect(store.getState().userOverride).toBe(false);
    });

    it('supports a custom decay timeout', () => {
      store = createPresentationStore({ overrideDecayMs: 10_000 });
      store.setMode('split', 'user');

      vi.advanceTimersByTime(9_999);
      expect(store.getState().userOverride).toBe(true);

      vi.advanceTimersByTime(1);
      expect(store.getState().userOverride).toBe(false);
    });
  });

  describe('chat panel width', () => {
    it('sets chat panel width in split mode', () => {
      store.setMode('split', 'user');
      store.setChatPanelWidth(60);
      expect(store.getState().chatPanelWidth).toBe(60);
    });

    it('clamps width to minimum of 20', () => {
      store.setMode('split', 'user');
      store.setChatPanelWidth(10);
      expect(store.getState().chatPanelWidth).toBe(20);
    });

    it('clamps width to maximum of 80', () => {
      store.setMode('split', 'user');
      store.setChatPanelWidth(95);
      expect(store.getState().chatPanelWidth).toBe(80);
    });

    it('stores the value in non-split modes but does not visually apply', () => {
      // Start in canvas-primary
      store.setChatPanelWidth(55);
      expect(store.getState().chatPanelWidth).toBe(55);
      // The value is stored; visual application is the renderer's responsibility
    });

    it('clamps even in non-split modes', () => {
      store.setChatPanelWidth(5);
      expect(store.getState().chatPanelWidth).toBe(20);

      store.setChatPanelWidth(99);
      expect(store.getState().chatPanelWidth).toBe(80);
    });

    it('accepts boundary values exactly', () => {
      store.setMode('split', 'user');

      store.setChatPanelWidth(20);
      expect(store.getState().chatPanelWidth).toBe(20);

      store.setChatPanelWidth(80);
      expect(store.getState().chatPanelWidth).toBe(80);
    });
  });

  describe('transition duration modulated by emotion', () => {
    it('sets 1200ms for exhausted', () => {
      store.setEmotionState('exhausted');
      expect(store.getState().transitionDurationMs).toBe(1200);
    });

    it('sets 600ms for anxious (fast, predictable)', () => {
      store.setEmotionState('anxious');
      expect(store.getState().transitionDurationMs).toBe(600);
    });

    it('sets 300ms for hyperfocused (snappy)', () => {
      store.setEmotionState('hyperfocused');
      expect(store.getState().transitionDurationMs).toBe(300);
    });

    it('sets 800ms for neutral', () => {
      store.setEmotionState('neutral');
      expect(store.getState().transitionDurationMs).toBe(800);
    });
  });

  describe('minimap visibility', () => {
    it('is false in canvas-primary mode (full canvas visible)', () => {
      store.setMode('canvas-primary', 'user');
      expect(store.getState().canvasMinimapVisible).toBe(false);
    });

    it('is true in chat-primary mode', () => {
      store.setMode('chat-primary', 'user');
      expect(store.getState().canvasMinimapVisible).toBe(true);
    });

    it('is false in split mode (full canvas visible)', () => {
      store.setMode('split', 'user');
      expect(store.getState().canvasMinimapVisible).toBe(false);
    });

    it('is false in immersive-canvas mode (no chrome)', () => {
      store.setMode('immersive-canvas', 'user');
      expect(store.getState().canvasMinimapVisible).toBe(false);
    });

    it('updates minimap when transitioning between modes', () => {
      store.setMode('chat-primary', 'user');
      expect(store.getState().canvasMinimapVisible).toBe(true);

      store.setMode('canvas-primary', 'user');
      expect(store.getState().canvasMinimapVisible).toBe(false);

      store.setMode('chat-primary', 'user');
      expect(store.getState().canvasMinimapVisible).toBe(true);
    });
  });

  describe('mode-specific constraints', () => {
    it('agent cannot directly set immersive-canvas mode', () => {
      store.setMode('immersive-canvas', 'agent');
      // Agent can only suggest, not apply immersive-canvas
      expect(store.getState().mode).not.toBe('immersive-canvas');
      expect(store.getState().lastAgentSuggestion).toBe('immersive-canvas');
    });

    it('user can set immersive-canvas mode directly', () => {
      store.setMode('immersive-canvas', 'user');
      expect(store.getState().mode).toBe('immersive-canvas');
    });

    it('agent suggestion for immersive-canvas is recorded for user confirmation', () => {
      store.setMode('immersive-canvas', 'agent');
      expect(store.getState().lastAgentSuggestion).toBe('immersive-canvas');
      // Mode stays unchanged
      expect(store.getState().mode).toBe('canvas-primary');
    });

    it('agent can suggest immersive-canvas and user can then confirm', () => {
      store.setMode('immersive-canvas', 'agent');
      expect(store.getState().mode).toBe('canvas-primary');
      expect(store.getState().lastAgentSuggestion).toBe('immersive-canvas');

      // User confirms the suggestion
      store.setMode('immersive-canvas', 'user');
      expect(store.getState().mode).toBe('immersive-canvas');
    });

    it('agent can transition to other modes from immersive-canvas after user leaves it', () => {
      store.setMode('immersive-canvas', 'user');
      expect(store.getState().mode).toBe('immersive-canvas');

      // User override decays
      vi.advanceTimersByTime(5 * 60 * 1000);

      store.setMode('split', 'agent');
      expect(store.getState().mode).toBe('split');
    });
  });
});
