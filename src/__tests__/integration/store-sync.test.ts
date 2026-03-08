/**
 * Integration tests: Store synchronization for presentation and user preferences.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  createPresentationStore,
  type PresentationStore,
} from '~/stores/presentation-store';
import {
  createUserPreferences,
  type UserPreferences,
} from '~/stores/user-preferences';

describe('Presentation store', () => {
  let store: PresentationStore;

  beforeEach(() => {
    store = createPresentationStore();
  });

  it('applies layout mode changes from user', () => {
    expect(store.getState().mode).toBe('canvas-primary');

    store.setMode('split', 'user');
    expect(store.getState().mode).toBe('split');
    expect(store.getState().userOverride).toBe(true);
  });

  it('applies layout mode changes from agent', () => {
    store.setMode('chat-primary', 'agent');

    const state = store.getState();
    expect(state.mode).toBe('chat-primary');
    expect(state.lastAgentSuggestion).toBe('chat-primary');
    expect(state.canvasMinimapVisible).toBe(true);
  });

  it('agent cannot override user mode', () => {
    store.setMode('split', 'user');
    store.setMode('chat-primary', 'agent');

    // User override is active, so agent suggestion is recorded but mode stays
    const state = store.getState();
    expect(state.mode).toBe('split');
    expect(state.lastAgentSuggestion).toBe('chat-primary');
    expect(state.userOverride).toBe(true);
  });

  it('agent cannot set immersive-canvas mode', () => {
    store.setMode('immersive-canvas', 'agent');

    // immersive-canvas is user-only
    expect(store.getState().mode).toBe('canvas-primary');
    expect(store.getState().lastAgentSuggestion).toBe('immersive-canvas');
  });

  it('adjusts transition duration based on emotion state', () => {
    store.setEmotionState('anxious');
    expect(store.getState().transitionDurationMs).toBe(600);

    store.setEmotionState('hyperfocused');
    expect(store.getState().transitionDurationMs).toBe(300);

    store.setEmotionState('exhausted');
    expect(store.getState().transitionDurationMs).toBe(1200);
  });
});

describe('User preferences', () => {
  let prefs: UserPreferences;

  beforeEach(() => {
    prefs = createUserPreferences();
    prefs.setFromSurvey({ thinkingStyle: 'visual', name: 'Tester' });
  });

  it('records and retrieves signals', () => {
    const baseline = prefs.get();

    // Record several expand-diagram signals
    prefs.recordSignal({ type: 'expanded-diagram' });
    prefs.recordSignal({ type: 'expanded-diagram' });
    prefs.recordSignal({ type: 'expanded-diagram' });

    const updated = prefs.get();
    // diagramExpandRate should increase from the signals
    expect(updated.diagramExpandRate).toBeGreaterThan(baseline.diagramExpandRate);

    // Recommendation should reflect visual preference
    const rec = prefs.getRecommendation({ questionType: 'general' });
    expect(rec.diagram).toBe('mindmap');
    expect(rec.layout).toBe('diagram-forward');
  });

  it('applies temporal decay', () => {
    // Manually inject an old signal via toJSON/fromJSON
    const data = prefs.toJSON();
    const signals = data.signals as Array<{
      signalType: string;
      timestamp: number;
      value: number;
      target: string;
      direction: number;
    }>;

    // Add an old signal (30 days ago — well past the 7-day half-life)
    signals.push({
      signalType: 'expanded-diagram',
      timestamp: Date.now() - 30 * 24 * 60 * 60 * 1000,
      value: 0.05,
      target: 'diagram',
      direction: 1,
    });
    data.signals = signals;
    prefs.fromJSON(data);

    const withOldSignal = prefs.get();

    // Now add a fresh signal
    const freshPrefs = createUserPreferences();
    freshPrefs.setFromSurvey({ thinkingStyle: 'visual', name: 'Fresh' });
    freshPrefs.recordSignal({ type: 'expanded-diagram' });
    const withFreshSignal = freshPrefs.get();

    // The old signal (30 days, ~4.3 half-lives) should contribute almost nothing.
    // The fresh signal should have a bigger delta from baseline.
    const baselineRate = 0.7; // visual baseline diagramExpandRate
    const oldDelta = withOldSignal.diagramExpandRate - baselineRate;
    const freshDelta = withFreshSignal.diagramExpandRate - baselineRate;

    expect(freshDelta).toBeGreaterThan(oldDelta);
    // The old signal should have decayed to near-zero contribution
    expect(oldDelta).toBeLessThan(0.005);
  });

  it('resets to defaults while keeping identity', () => {
    prefs.recordSignal({ type: 'expanded-chat' });
    prefs.recordSignal({ type: 'expanded-chat' });
    prefs.setPreference('preferredChatTone', 'formal');

    prefs.resetToDefaults();
    const after = prefs.get();

    expect(after.userName).toBe('Tester');
    expect(after.thinkingStyle).toBe('visual');
    // After reset, tone should be back to visual baseline
    expect(after.preferredChatTone).toBe('concise');
  });

  it('serializes and deserializes via JSON roundtrip', () => {
    prefs.recordSignal({ type: 'expanded-diagram' });
    prefs.setPreference('preferredChatTone', 'warm');

    const json = prefs.toJSON();
    const restored = createUserPreferences();
    restored.fromJSON(json);

    expect(restored.get().userName).toBe('Tester');
    expect(restored.get().preferredChatTone).toBe('warm');
  });
});
